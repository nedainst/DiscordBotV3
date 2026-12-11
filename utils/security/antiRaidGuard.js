const { EmbedBuilder } = require('discord.js');
const VerifyIntelligence = require('../verifyIntelligence.js');
const BotEmbed = require('../embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');

// Sliding window join tracker per guild: guildId -> Array<{ userId: string, ts: number }>
const joinTracker = new Map();
// Active raid alert state per guild: guildId -> { triggeredAt: number, lastAlertAt: number }
const activeRaidState = new Map();

const RAID_MODE_DURATION_MS = 2 * 60 * 1000; // 2 menit mode siaga raid
const RAID_ALERT_COOLDOWN_MS = 60 * 1000; // Cooldown log alert 1 menit agar tidak spam

// Cleanup berkala setiap 5 menit untuk mencegah memory leak
setInterval(() => {
  const now = Date.now();
  for (const [guildId, entries] of joinTracker.entries()) {
    const recent = entries.filter((e) => now - e.ts < 60000);
    if (recent.length === 0) {
      joinTracker.delete(guildId);
    } else {
      joinTracker.set(guildId, recent);
    }
  }
  for (const [guildId, state] of activeRaidState.entries()) {
    if (now - state.triggeredAt > RAID_MODE_DURATION_MS) {
      activeRaidState.delete(guildId);
    }
  }
}, 5 * 60 * 1000).unref();

/**
 * Mencatat member join ke sliding window dan mengecek apakah terjadi lonjakan raid (join spike)
 */
function recordJoinAndDetectSpike(guildId, userId, threshold = 8, windowSec = 15) {
  const now = Date.now();
  const windowMs = Math.max(5, windowSec) * 1000;

  const existing = joinTracker.get(guildId) || [];
  const recent = existing.filter((e) => now - e.ts < windowMs);
  recent.push({ userId, ts: now });
  joinTracker.set(guildId, recent);

  const isSpike = recent.length >= threshold;
  let isRaidMode = false;
  let shouldAlert = false;

  const currentState = activeRaidState.get(guildId);
  if (isSpike) {
    isRaidMode = true;
    if (!currentState || now - currentState.lastAlertAt >= RAID_ALERT_COOLDOWN_MS) {
      shouldAlert = true;
      activeRaidState.set(guildId, { triggeredAt: now, lastAlertAt: now });
    } else {
      activeRaidState.set(guildId, { ...currentState, triggeredAt: now });
    }
  } else if (currentState && now - currentState.triggeredAt <= RAID_MODE_DURATION_MS) {
    isRaidMode = true;
  }

  return {
    recentCount: recent.length,
    isSpike,
    isRaidMode,
    shouldAlert,
  };
}

/**
 * Mengambil channel log keamanan/join yang tersedia di guild
 */
function resolveSecurityLogChannel(guild, serverConfig) {
  const logChanId = serverConfig.logModChannel || serverConfig.logJoinChannel || serverConfig.logChannel;
  if (!logChanId) return null;
  return guild.channels.cache.get(logChanId) || null;
}

/**
 * Evaluasi keamanan Anti-Raid & Trust Score saat member baru bergabung
 * @param {import('discord.js').GuildMember} member
 * @returns {Promise<{ handled: boolean, action: string|null, kicked: boolean, trust: object|null }>}
 */
async function handleMemberJoin(member) {
  if (!member?.guild || !member.user || member.user.bot) {
    return { handled: false, action: null, kicked: false, trust: null };
  }

  const guild = member.guild;
  const serverConfig = getServerConfig(guild.id);

  if (!serverConfig.antiRaid) {
    return { handled: false, action: null, kicked: false, trust: null };
  }

  const threshold = serverConfig.antiRaidJoinThreshold || 8;
  const windowSec = serverConfig.antiRaidWindowSec || 15;
  const minAgeDays = serverConfig.antiRaidMinAccountAgeDays !== undefined ? serverConfig.antiRaidMinAccountAgeDays : 3;
  const minTrustScore = serverConfig.antiRaidMinTrustScore !== undefined ? serverConfig.antiRaidMinTrustScore : 30;
  const configuredAction = serverConfig.antiRaidAction || 'timeout';

  // 1. Cek lonjakan join (Raid Wave)
  const spikeInfo = recordJoinAndDetectSpike(guild.id, member.id, threshold, windowSec);
  const logChan = resolveSecurityLogChannel(guild, serverConfig);

  if (spikeInfo.shouldAlert && logChan) {
    const raidEmbed = new EmbedBuilder()
      .setColor('#DC2626')
      .setTitle('🚨 PERINGATAN ANTI-RAID: Lonjakan Member Masuk Terdeteksi!')
      .setDescription(
        `Terdeteksi **${spikeInfo.recentCount} member** bergabung dalam **${windowSec} detik** terakhir (ambang batas: ${threshold}).\n` +
        `Mode Siaga Anti-Raid aktif otomatis selama **2 menit** untuk menyaring akun mencurigakan.`
      )
      .addFields(
        { name: 'Member Pemicu Terbaru', value: `${member.user} (\`${member.user.tag}\`)`, inline: true },
        { name: 'Tindakan Otomatis', value: serverConfig.antiRaidAutoLockdown ? '🔒 Auto Panic Lockdown' : '🛡️ Penyaringan Ketat Akun Baru/Alt', inline: true }
      )
      .setFooter({ text: `${guild.name} • Anti-Raid Shield` })
      .setTimestamp();

    logChan.send({ embeds: [raidEmbed] }).catch(() => {});
  }

  // Picu auto lockdown jika diaktifkan secara eksplisit saat spike
  if (spikeInfo.isSpike && serverConfig.antiRaidAutoLockdown && !serverConfig.antiNukePanicActive) {
    try {
      const antinukeManager = require('../antinukeManager.js');
      if (typeof antinukeManager.triggerEmergencyPanicLockdown === 'function') {
        await antinukeManager.triggerEmergencyPanicLockdown(
          guild,
          guild.client.user,
          `Auto-Trigger Anti-Raid: ${spikeInfo.recentCount} join dalam ${windowSec} detik`
        ).catch(() => {});
      }
    } catch (_) {}
  }

  // 2. Hitung Trust Score & Usia Akun
  const trust = VerifyIntelligence.calculateTrustScore(member);
  const ageMs = Date.now() - member.user.createdTimestamp;
  const ageDays = ageMs / (1000 * 60 * 60 * 24);

  const isTooNew = minAgeDays > 0 && ageDays < minAgeDays;
  const isLowTrust = trust.score < minTrustScore;

  if (!isTooNew && !isLowTrust) {
    return { handled: false, action: null, kicked: false, trust };
  }

  // Tentukan tindakan: saat Raid Mode aktif & akun sangat berisiko -> kick, selain itu ikuti konfigurasi
  const effectiveAction = (spikeInfo.isRaidMode && (ageDays < 1 || trust.score < 25))
    ? 'kick'
    : configuredAction;

  const reasons = [];
  if (isTooNew) reasons.push(`Usia akun **${ageDays.toFixed(1)} hari** (minimal ${minAgeDays} hari)`);
  if (isLowTrust) reasons.push(`Trust Score rendah (**${trust.score}/100** — ${trust.rating})`);
  if (spikeInfo.isRaidMode) reasons.push('Bergabung saat **Mode Siaga Raid** aktif');

  let executedAction = 'alert';
  let kicked = false;

  if (effectiveAction === 'kick' && member.kickable) {
    await member.send({
      embeds: [
        BotEmbed.error(
          'Akses Masuk Ditolak (Anti-Raid Shield)',
          `Anda dikeluarkan secara otomatis dari **${guild.name}** oleh sistem proteksi Anti-Raid.\n\n` +
          `**Alasan:**\n• ${reasons.join('\n• ')}\n\n` +
          `_Silakan bergabung kembali nanti atau hubungi staf server jika ini adalah kekeliruan._`
        ),
      ],
    }).catch(() => {});

    try {
      await member.kick(`[ANTI-RAID] Akun baru/risiko tinggi (Trust Score: ${trust.score}/100, Usia: ${ageDays.toFixed(1)} hari)`);
      executedAction = 'kick';
      kicked = true;
    } catch (err) {
      console.error('[ANTI-RAID KICK ERROR]', err.message);
    }
  } else if (effectiveAction === 'timeout' && member.moderatable) {
    const timeoutMs = 30 * 60 * 1000; // 30 menit karantina awal
    try {
      await member.timeout(
        timeoutMs,
        `[ANTI-RAID] Karantina awal 30 menit (Trust Score: ${trust.score}/100, Usia: ${ageDays.toFixed(1)} hari)`
      );
      executedAction = 'timeout';
    } catch (err) {
      console.error('[ANTI-RAID TIMEOUT ERROR]', err.message);
    }
  }

  // Catat statistik verifikasi/alt blocked
  try {
    VerifyIntelligence.recordStats(guild.id, 'alt_blocked');
  } catch (_) {}

  // Kirim log detail ke channel keamanan
  if (logChan) {
    const actionLabel = executedAction === 'kick'
      ? '👢 Auto-Kick (Dikeluarkan)'
      : executedAction === 'timeout'
        ? '⏳ Karantina Timeout 30 Menit'
        : '👀 Peringatan Staf (Pantau)';

    const embed = new EmbedBuilder()
      .setColor(trust.color || '#EF4444')
      .setTitle('🛡️ Anti-Raid Shield: Akun Mencurigakan Terdeteksi')
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
      .addFields(
        { name: '👤 Pengguna', value: `${member.user} (\`${member.user.tag}\`)\nID: \`${member.id}\``, inline: true },
        { name: '📊 Trust Score', value: `${trust.badge} **${trust.score}/100**\n${trust.rating}`, inline: true },
        { name: '⚡ Tindakan', value: actionLabel, inline: true },
        { name: '🔍 Indikator Risiko', value: reasons.map((r) => `• ${r}`).join('\n'), inline: false },
        { name: '📋 Analisis Skor', value: trust.breakdown.join('\n').substring(0, 1000) || '-', inline: false }
      )
      .setFooter({ text: `${guild.name} • Anti-Raid & Trust Intelligence` })
      .setTimestamp();

    logChan.send({ embeds: [embed] }).catch(() => {});
  }

  return {
    handled: true,
    action: executedAction,
    kicked,
    trust,
  };
}

function isRaidModeActive(guildId) {
  const state = activeRaidState.get(guildId);
  if (!state) return false;
  if (Date.now() - state.triggeredAt > RAID_MODE_DURATION_MS) {
    activeRaidState.delete(guildId);
    return false;
  }
  return true;
}

function resetRaidTracker(guildId) {
  if (guildId) {
    joinTracker.delete(guildId);
    activeRaidState.delete(guildId);
  } else {
    joinTracker.clear();
    activeRaidState.clear();
  }
}

module.exports = {
  handleMemberJoin,
  recordJoinAndDetectSpike,
  isRaidModeActive,
  resetRaidTracker,
};
