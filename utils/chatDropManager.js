const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const STATS_FILE = path.join(DATA_DIR, 'chatDropStats.json');

// Per-channel activity tracker: channelId -> { count, speakers: Set<string> }
const channelActivity = new Map();
const channelLastDropAt = new Map();
const activeDrops = new Map();

let statsStore = {};
let saveTimer = null;

function loadStats() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STATS_FILE)) {
      statsStore = JSON.parse(fs.readFileSync(STATS_FILE, 'utf-8') || '{}');
    }
  } catch (err) {
    console.warn('[CHATDROP STATS LOAD WARN]', err.message);
    statsStore = {};
  }
}

function scheduleSaveStats() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) await fs.promises.mkdir(DATA_DIR, { recursive: true });
      await fs.promises.writeFile(STATS_FILE, JSON.stringify(statsStore, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[CHATDROP STATS SAVE WARN]', err.message);
    }
  }, 500);
}

function flushChatDropStatsSync() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STATS_FILE, JSON.stringify(statsStore, null, 2), 'utf-8');
  } catch (_) {}
}

loadStats();

const DROP_TIERS = [
  { key: 'COMMON', label: 'Peti Kayu', badge: 'COMMON', color: '#10B981', weight: 48, minCoins: 80, maxCoins: 160, xp: 35 },
  { key: 'RARE', label: 'Peti Perak', badge: 'RARE', color: '#3B82F6', weight: 28, minCoins: 200, maxCoins: 360, xp: 70 },
  { key: 'EPIC', label: 'Peti Berlian', badge: 'EPIC', color: '#8B5CF6', weight: 15, minCoins: 420, maxCoins: 680, xp: 115 },
  { key: 'LEGENDARY', label: 'Peti Emas', badge: 'LEGENDARY', color: '#F59E0B', weight: 7, minCoins: 750, maxCoins: 1150, xp: 185 },
  { key: 'MYTHIC', label: 'Peti Kosmik', badge: 'MYTHIC', color: '#EC4899', weight: 2, minCoins: 1500, maxCoins: 2500, xp: 300 },
];

const KEY_CHOICES = [
  { key: 'gold', label: 'Kunci Emas' },
  { key: 'silver', label: 'Kunci Perak' },
  { key: 'obsidian', label: 'Kunci Obsidian' },
];

function buildSlotsBar(filled, total) {
  const safeFilled = Math.max(0, Math.min(total, filled));
  return '▓'.repeat(safeFilled) + '░'.repeat(total - safeFilled);
}

function rollDropTier(multiplier = 1) {
  const mult = Math.max(1, Number(multiplier) || 1);
  const totalWeight = DROP_TIERS.reduce((sum, t) => sum + t.weight, 0);
  let roll = crypto.randomInt(0, totalWeight);
  let chosen = DROP_TIERS[0];

  for (const tier of DROP_TIERS) {
    if (roll < tier.weight) {
      chosen = tier;
      break;
    }
    roll -= tier.weight;
  }

  const baseCoins = crypto.randomInt(chosen.minCoins, chosen.maxCoins + 1);
  return {
    ...chosen,
    minCoins: Math.round(chosen.minCoins * mult),
    maxCoins: Math.round(chosen.maxCoins * mult),
    coins: Math.round(baseCoins * mult),
    xp: Math.round(chosen.xp * mult),
    multiplier: mult,
  };
}

/**
 * 4 Mode Event Drop:
 * - 'fastest': Rebutan 1 pemenang tercepat (+ speed bonus <3d)
 * - 'party': Peti berjamaah untuk hingga 5 member tercepat
 * - 'key': Peti terkunci (pilih kunci yang sesuai petunjuk)
 * - 'cipher': Peti berkode hitung cepat (pilih jawaban benar dari 3 tombol, anti auto-clicker)
 */
function rollDropMode(modeSetting = 'all') {
  if (modeSetting === 'fastest') return 'fastest';
  if (modeSetting === 'party') return 'party';
  if (modeSetting === 'challenge') {
    return crypto.randomInt(0, 2) === 0 ? 'key' : 'cipher';
  }
  const r = crypto.randomInt(0, 100);
  if (r < 40) return 'fastest';
  if (r < 68) return 'party';
  if (r < 85) return 'key';
  return 'cipher';
}

function generateCipherPuzzle() {
  const a = crypto.randomInt(11, 45);
  const b = crypto.randomInt(6, 29);
  const isAdd = crypto.randomInt(0, 2) === 0;
  const answer = isAdd ? a + b : a - b;
  const prompt = isAdd ? `${a} + ${b}` : `${a} − ${b}`;

  const distractors = new Set([answer]);
  while (distractors.size < 3) {
    const offset = crypto.randomInt(1, 9) * (crypto.randomInt(0, 2) === 0 ? 1 : -1);
    const candidate = answer + offset;
    if (candidate > 0) distractors.add(candidate);
  }

  const options = Array.from(distractors).map((val) => ({
    key: String(val),
    label: String(val),
  }));

  for (let i = options.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [options[i], options[j]] = [options[j], options[i]];
  }

  return { prompt, answerKey: String(answer), options };
}

function getGuildDropStats(guildId) {
  const g = statsStore[guildId] || { users: {}, fastestRecord: null, totalDrops: 0 };
  const totalClaims = Object.values(g.users || {}).reduce((s, u) => s + (u.claims || 0), 0);
  return {
    totalClaims,
    totalHunters: Object.keys(g.users || {}).length,
    fastestRecord: g.fastestRecord || null,
  };
}

function recordClaimStat(guildId, userId, coins, reactionMs, tierKey) {
  if (!statsStore[guildId]) {
    statsStore[guildId] = { users: {}, fastestRecord: null };
  }
  const g = statsStore[guildId];
  if (!g.users[userId]) {
    g.users[userId] = { claims: 0, coins: 0, fastestMs: null, highTierCount: 0 };
  }
  const u = g.users[userId];
  u.claims += 1;
  u.coins += coins;
  if (tierKey === 'MYTHIC' || tierKey === 'LEGENDARY') {
    u.highTierCount = (u.highTierCount || u.mythicCount || 0) + 1;
  }
  if (reactionMs > 0 && (u.fastestMs === null || reactionMs < u.fastestMs)) {
    u.fastestMs = reactionMs;
  }

  let isServerFastest = false;
  if (reactionMs > 0 && (!g.fastestRecord || reactionMs < g.fastestRecord.ms)) {
    g.fastestRecord = { userId, ms: reactionMs };
    isServerFastest = true;
  }

  scheduleSaveStats();
  return { userStats: u, isServerFastest };
}

async function grantReward(guildId, userId, dropId, coins, xp, label, member = null, guild = null, channel = null) {
  try {
    const economyManager = require('./economyManager.js');
    economyManager.modifyBalance({
      guildId,
      userId,
      amount: coins,
      type: 'CHAT_DROP',
      description: `Klaim ${label}`,
      idempotencyKey: `chatdrop_${dropId}_${userId}`,
    });
  } catch (_) {}

  try {
    const { awardEcosystemXp } = require('./levelManager.js');
    await awardEcosystemXp({
      guildId,
      userId,
      amount: xp,
      source: 'drops',
      member,
      guild,
      channel,
    }).catch(() => {});
  } catch (_) {}
}

/**
 * Leaderboard Top Pemburu dengan 3 Tab Filter (claims | coins | fastest)
 */
function buildLeaderboardPayload(guildId, guildName, sortBy = 'claims', callerUserId = null) {
  const mode = ['claims', 'coins', 'fastest'].includes(sortBy) ? sortBy : 'claims';
  const g = statsStore[guildId] || { users: {}, fastestRecord: null };
  const allEntries = Object.entries(g.users || {});

  const sorted = allEntries
    .filter(([, s]) => (mode === 'fastest' ? s.fastestMs !== null && s.fastestMs > 0 : true))
    .sort((a, b) => {
      if (mode === 'coins') return (b[1].coins || 0) - (a[1].coins || 0);
      if (mode === 'fastest') return (a[1].fastestMs || 999999) - (b[1].fastestMs || 999999);
      return (b[1].claims || 0) - (a[1].claims || 0) || (b[1].coins || 0) - (a[1].coins || 0);
    })
    .slice(0, 10);

  const modeLabels = {
    claims: 'Terbanyak Klaim',
    coins: 'Total Koin Terbesar',
    fastest: 'Refleks Tercepat',
  };

  const lines =
    sorted.length > 0
      ? sorted.map(([uid, s], idx) => {
          const rankStr = `\`#${String(idx + 1).padStart(2, '0')}\``;
          const fastStr = s.fastestMs ? `${(s.fastestMs / 1000).toFixed(2)}d` : '-';
          if (mode === 'coins') {
            return `${rankStr} <@${uid}> — \`${(s.coins || 0).toLocaleString('id-ID')} koin\` • ${s.claims}x klaim`;
          }
          if (mode === 'fastest') {
            return `${rankStr} <@${uid}> — \`${fastStr}\` • ${s.claims}x klaim`;
          }
          return `${rankStr} <@${uid}> — **${s.claims}x klaim** • \`${(s.coins || 0).toLocaleString('id-ID')} koin\` • \`${fastStr}\``;
        })
      : ['*Belum ada pemburu harta karun yang tercatat di server ini.*'];

  const fastestText = g.fastestRecord
    ? `<@${g.fastestRecord.userId}> (\`${(g.fastestRecord.ms / 1000).toFixed(2)} detik\`)`
    : '`Belum ada`';

  const callerStats = callerUserId && g.users?.[callerUserId] ? g.users[callerUserId] : null;
  const footerText = callerStats
    ? `Statistik Anda: ${callerStats.claims}x klaim • ${(callerStats.coins || 0).toLocaleString('id-ID')} koin • Terbaik ${callerStats.fastestMs ? `${(callerStats.fastestMs / 1000).toFixed(2)}d` : '-'}`
    : `${guildName} • Chat Drop Leaderboard`;

  const embed = new EmbedBuilder()
    .setColor('#2B2D31')
    .setAuthor({ name: `${guildName} • Chat Drop` })
    .setTitle(`Top Pemburu — ${modeLabels[mode]}`)
    .setDescription(lines.join('\n'))
    .addFields({ name: 'Rekor Refleks Tercepat Server', value: fastestText, inline: false })
    .setFooter({ text: footerText });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('chat_drop_lb|claims')
      .setLabel('Terbanyak Klaim')
      .setStyle(mode === 'claims' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('chat_drop_lb|coins')
      .setLabel('Total Koin')
      .setStyle(mode === 'coins' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('chat_drop_lb|fastest')
      .setLabel('Refleks Tercepat')
      .setStyle(mode === 'fastest' ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row] };
}

function buildLeaderboardEmbed(guildId, guildName) {
  return buildLeaderboardPayload(guildId, guildName, 'claims').embeds[0];
}

function buildPartyEmbed(drop) {
  const isFull = drop.claimers.length >= drop.maxWinners;
  const slotBar = buildSlotsBar(drop.claimers.length, drop.maxWinners);
  const claimersText =
    drop.claimers.length > 0
      ? drop.claimers
          .map((c, i) => `\`${i + 1}.\` <@${c.userId}> — \`+${c.coins.toLocaleString('id-ID')} koin\` • \`+${c.xp} XP\``)
          .join('\n')
      : '*Belum ada yang mengambil bagian.*';

  return new EmbedBuilder()
    .setColor(isFull ? '#22C55E' : drop.tier.color)
    .setAuthor({ name: `Chat Drop • PARTY • ${drop.tier.badge}` })
    .setTitle(isFull ? `${drop.tier.label} — Habis Diklaim` : `${drop.tier.label} (Peti Berjamaah)`)
    .setDescription(
      isFull
        ? 'Seluruh slot hadiah telah habis diambil oleh para pemburu tercepat.'
        : `Tersedia untuk **${drop.maxWinners} anggota tercepat** — berakhir <t:${Math.floor(drop.expiresAt / 1000)}:R>.\n` +
          `Slot: \`${slotBar}\` **${drop.claimers.length}/${drop.maxWinners}**`
    )
    .addFields({ name: 'Daftar Penerima', value: claimersText, inline: false })
    .setFooter({ text: 'Maksimal 1 kali klaim per anggota • Terintegrasi ke Dompet & Leveling' });
}

function getChannelDropProgress(channelId, guildId) {
  const cfg = getServerConfig(guildId);
  const act = channelActivity.get(channelId) || { count: 0, speakers: new Set() };
  const lastDrop = channelLastDropAt.get(channelId) || 0;
  const cooldownMs = Math.max(10, Number(cfg.chatDropCooldownSec) || 600) * 1000;
  const remainingCooldownSec = lastDrop > 0 ? Math.max(0, Math.ceil((lastDrop + cooldownMs - Date.now()) / 1000)) : 0;
  const allowed = Array.isArray(cfg.chatDropChannels) ? cfg.chatDropChannels : [];
  const isAllowedChannel =
    channelId !== cfg.trapChannel &&
    channelId !== cfg.suggestionFormChannel &&
    (allowed.length === 0 || allowed.includes(channelId));

  return {
    count: act.count || 0,
    interval: Math.max(5, Number(cfg.chatDropInterval) || 35),
    speakers: act.speakers?.size || 0,
    minUsers: Math.max(1, Number(cfg.chatDropMinUsers) || 1),
    remainingCooldownSec,
    isAllowedChannel,
  };
}

/**
 * Memunculkan peti harta karun di channel tertentu (fastest | party | key | cipher)
 */
async function spawnChatDrop(channel, guildId, durationSec = null, forcedMode = null, options = {}) {
  if (!channel || !guildId) return { error: 'Saluran tujuan tidak ditemukan.' };
  const isManualTest = Boolean(options?.isManualTest);

  const cfg = getServerConfig(guildId);
  const effDuration = Math.max(15, Number(durationSec) || Number(cfg.chatDropDurationSec) || 60);
  const mult = Number(cfg.chatDropMultiplier) || 1;
  const dropId = crypto.randomBytes(6).toString('hex');
  const reward = rollDropTier(mult);
  const mode = forcedMode || rollDropMode(cfg.chatDropMode || 'all');
  const spawnedAt = Date.now();
  const expiresAt = spawnedAt + effDuration * 1000;
  const multTag = mult > 1 ? ` • ${mult}x Event` : '';

  let embed;
  let row;
  let targetKey = null;
  let targetKeyLabel = null;

  if (mode === 'party') {
    const maxWinners = 5;
    const dropDraft = { tier: reward, maxWinners, claimers: [], expiresAt };
    embed = buildPartyEmbed(dropDraft);
    row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`chat_drop_claim|${dropId}`)
        .setLabel(`Ambil Bagian (0/${maxWinners})`)
        .setStyle(ButtonStyle.Success)
    );
  } else if (mode === 'key') {
    const chosenKey = KEY_CHOICES[crypto.randomInt(0, KEY_CHOICES.length)];
    targetKey = chosenKey.key;
    targetKeyLabel = chosenKey.label;

    const shuffled = [...KEY_CHOICES];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    embed = new EmbedBuilder()
      .setColor(reward.color)
      .setAuthor({ name: `Chat Drop • KEY LOCK • ${reward.badge}${multTag}` })
      .setTitle(`${reward.label} Terkunci`)
      .setDescription(
        `Peti terkunci jatuh di saluran ini — berakhir <t:${Math.floor(expiresAt / 1000)}:R>.\n` +
        `Pilih **${chosenKey.label}** di bawah untuk membuka peti sebelum orang lain.`
      )
      .addFields({
        name: 'Estimasi Hadiah',
        value: `\`${reward.minCoins.toLocaleString('id-ID')}–${reward.maxCoins.toLocaleString('id-ID')} koin\`  •  \`+${reward.xp} XP\``,
        inline: false,
      })
      .setFooter({ text: 'Pilih kunci yang tepat — salah pilih akan mematahkan kunci Anda pada peti ini.' });

    row = new ActionRowBuilder().addComponents(
      shuffled.map((k) =>
        new ButtonBuilder()
          .setCustomId(`chat_drop_claim|${dropId}|${k.key}`)
          .setLabel(k.label)
          .setStyle(ButtonStyle.Primary)
      )
    );
  } else if (mode === 'cipher') {
    const puzzle = generateCipherPuzzle();
    targetKey = puzzle.answerKey;
    targetKeyLabel = puzzle.answerKey;

    embed = new EmbedBuilder()
      .setColor(reward.color)
      .setAuthor({ name: `Chat Drop • KODE CEPAT • ${reward.badge}${multTag}` })
      .setTitle(`${reward.label} Berkode`)
      .setDescription(
        `Pecahkan kode singkat berikut sebelum <t:${Math.floor(expiresAt / 1000)}:R> untuk membuka peti:\n\n` +
        `### \`${puzzle.prompt} = ?\``
      )
      .addFields({
        name: 'Estimasi Hadiah',
        value: `\`${reward.minCoins.toLocaleString('id-ID')}–${reward.maxCoins.toLocaleString('id-ID')} koin\`  •  \`+${reward.xp} XP\``,
        inline: false,
      })
      .setFooter({ text: 'Klik angka jawaban yang benar — salah tebak mengunci percobaan Anda di peti ini.' });

    row = new ActionRowBuilder().addComponents(
      puzzle.options.map((opt) =>
        new ButtonBuilder()
          .setCustomId(`chat_drop_claim|${dropId}|${opt.key}`)
          .setLabel(opt.label)
          .setStyle(ButtonStyle.Primary)
      )
    );
  } else {
    embed = new EmbedBuilder()
      .setColor(reward.color)
      .setAuthor({ name: `Chat Drop • FASTEST • ${reward.badge}${multTag}` })
      .setTitle(`${reward.label} Muncul`)
      .setDescription(
        `Peti harta karun jatuh di saluran ini — klaim sebelum <t:${Math.floor(expiresAt / 1000)}:R>.\n` +
        'Bonus refleks **+25 koin** jika berhasil diklaim di bawah **3 detik**.'
      )
      .addFields({
        name: 'Estimasi Hadiah',
        value: `\`${reward.minCoins.toLocaleString('id-ID')}–${reward.maxCoins.toLocaleString('id-ID')} koin\`  •  \`+${reward.xp} XP\``,
        inline: false,
      })
      .setFooter({ text: 'Hanya 1 pemenang tercepat • Hadiah masuk ke Dompet & Leveling' });

    row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`chat_drop_claim|${dropId}`)
        .setLabel('Klaim Peti')
        .setStyle(ButtonStyle.Success)
    );
  }

  let sentMsg = null;
  try {
    sentMsg = await channel.send({ embeds: [embed], components: [row] });
  } catch (err) {
    console.error(`[CHATDROP SEND ERROR] Channel ${channel.id}:`, err.message);
    return { error: err.message };
  }
  if (!sentMsg) return { error: 'Gagal mengirim pesan peti ke saluran.' };

  if (!isManualTest) {
    channelLastDropAt.set(channel.id, spawnedAt);
    channelActivity.set(channel.id, { count: 0, speakers: new Set() });
  }

  const dropData = {
    dropId,
    guildId,
    channelId: channel.id,
    messageId: sentMsg.id,
    mode,
    tier: reward,
    coins: reward.coins,
    xp: reward.xp,
    targetKey,
    targetKeyLabel,
    maxWinners: mode === 'party' ? 5 : 1,
    claimers: [],
    wrongKeyUsers: new Set(),
    spawnedAt,
    expiresAt,
    timer: null,
  };

  const timer = setTimeout(async () => {
    const stillActive = activeDrops.get(dropId);
    if (!stillActive) return;
    activeDrops.delete(dropId);

    const latestCfg = getServerConfig(guildId);
    const expiredEmbed = new EmbedBuilder()
      .setColor('#64748B')
      .setAuthor({ name: `Chat Drop • ${reward.badge}` })
      .setTitle(`${reward.label} — Kedaluwarsa`)
      .setDescription(
        stillActive.claimers.length > 0
          ? `Waktu habis — ${stillActive.claimers.length} anggota berhasil mengambil bagian dari peti ini.`
          : 'Tidak ada yang sempat mengklaim peti ini tepat waktu.'
      );

    const disabledRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`chat_drop_expired|${dropId}`)
        .setLabel('Kedaluwarsa')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(true),
      new ButtonBuilder()
        .setCustomId('chat_drop_lb|claims')
        .setLabel('Top Pemburu')
        .setStyle(ButtonStyle.Secondary)
    );

    await sentMsg.edit({ embeds: [expiredEmbed], components: [disabledRow] }).catch(() => {});

    // Auto-Clean: hapus pesan drop kosong setelah 15 detik agar chat tetap rapi
    if (latestCfg.chatDropAutoClean !== false && stillActive.claimers.length === 0) {
      setTimeout(() => sentMsg.delete().catch(() => {}), 15_000).unref();
    }
  }, effDuration * 1000);
  if (typeof timer.unref === 'function') timer.unref();

  dropData.timer = timer;
  activeDrops.set(dropId, dropData);
  return dropData;
}

/**
 * Mencatat aktivitas pesan untuk memicu Chat Drop (dengan anti-solo-farm unique speakers)
 */
async function trackMessageForDrop(message, serverConfig) {
  if (!message?.guild || !message.channel || !serverConfig?.chatDropEnabled) return false;

  const channelId = message.channel.id;
  if (serverConfig.trapChannel === channelId || serverConfig.suggestionFormChannel === channelId) {
    return false;
  }

  const allowedChannels = Array.isArray(serverConfig.chatDropChannels) ? serverConfig.chatDropChannels : [];
  if (allowedChannels.length > 0 && !allowedChannels.includes(channelId)) {
    return false;
  }

  for (const drop of activeDrops.values()) {
    if (drop.channelId === channelId) return false;
  }

  let act = channelActivity.get(channelId);
  if (!act) {
    act = { count: 0, speakers: new Set() };
    channelActivity.set(channelId, act);
  }
  act.count += 1;
  if (message.author?.id) act.speakers.add(message.author.id);

  const interval = Math.max(5, Number(serverConfig.chatDropInterval) || 35);
  const cooldownMs = Math.max(10, Number(serverConfig.chatDropCooldownSec) || 600) * 1000;
  const minUsers = Math.max(1, Number(serverConfig.chatDropMinUsers) || 1);
  const lastDrop = channelLastDropAt.get(channelId) || 0;

  if (act.count >= interval && act.speakers.size >= minUsers && Date.now() - lastDrop >= cooldownMs) {
    const res = await spawnChatDrop(message.channel, message.guild.id);
    return Boolean(res && !res.error);
  }

  return false;
}

/**
 * Menangani klaim peti harta karun (Fastest, Party, Key Lock, Cipher)
 */
async function claimDrop(dropId, interaction, chosenKey = null) {
  const drop = activeDrops.get(dropId);
  if (!drop) {
    return interaction.reply({
      content: 'Peti harta karun ini sudah habis diklaim atau telah kedaluwarsa.',
      flags: MessageFlags.Ephemeral,
    });
  }

  const guildId = interaction.guildId;
  const userId = interaction.user.id;
  const reactionMs = Math.max(100, Date.now() - drop.spawnedAt);

  // Validasi untuk mode Key Lock & Cipher
  if (drop.mode === 'key' || drop.mode === 'cipher') {
    if (drop.wrongKeyUsers.has(userId)) {
      return interaction.reply({
        content: 'Kesempatan Anda untuk membuka peti ini sudah habis. Tunggu peti berikutnya.',
        flags: MessageFlags.Ephemeral,
      });
    }
    if (chosenKey !== drop.targetKey) {
      drop.wrongKeyUsers.add(userId);
      return interaction.reply({
        content:
          drop.mode === 'cipher'
            ? 'Jawaban kode belum tepat. Kesempatan Anda pada peti ini tertutup.'
            : `Kunci tidak cocok — peti ini membutuhkan **${drop.targetKeyLabel}**.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  }

  // Mode Party Chest
  if (drop.mode === 'party') {
    if (drop.claimers.some((c) => c.userId === userId)) {
      return interaction.reply({
        content: 'Anda sudah mengambil bagian dari peti berjamaah ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const shareCoins = Math.max(40, Math.round(drop.coins * (0.45 + crypto.randomInt(0, 26) / 100)));
    const shareXp = Math.max(15, Math.round(drop.xp * 0.6));
    drop.claimers.push({ userId, coins: shareCoins, xp: shareXp, reactionMs });

    const isFull = drop.claimers.length >= drop.maxWinners;
    if (isFull) {
      activeDrops.delete(dropId);
      if (drop.timer) clearTimeout(drop.timer);
    }

    await grantReward(guildId, userId, dropId, shareCoins, shareXp, drop.tier.label, interaction.member, interaction.guild, interaction.channel);
    recordClaimStat(guildId, userId, shareCoins, reactionMs, drop.tier.key);

    const updatedEmbed = buildPartyEmbed(drop);
    const updatedRow = new ActionRowBuilder().addComponents(
      isFull
        ? [
            new ButtonBuilder()
              .setCustomId(`chat_drop_done|${dropId}`)
              .setLabel(`Habis (${drop.maxWinners}/${drop.maxWinners})`)
              .setStyle(ButtonStyle.Secondary)
              .setDisabled(true),
            new ButtonBuilder()
              .setCustomId('chat_drop_lb|claims')
              .setLabel('Top Pemburu')
              .setStyle(ButtonStyle.Secondary),
          ]
        : [
            new ButtonBuilder()
              .setCustomId(`chat_drop_claim|${dropId}`)
              .setLabel(`Ambil Bagian (${drop.claimers.length}/${drop.maxWinners})`)
              .setStyle(ButtonStyle.Success),
          ]
    );

    await interaction.update({ embeds: [updatedEmbed], components: [updatedRow] }).catch(() => {});
    await interaction
      .followUp({
        content: `Berhasil mengambil bagian dari **${drop.tier.label}**: \`+${shareCoins.toLocaleString('id-ID')} koin\` • \`+${shareXp} XP\`.`,
        flags: MessageFlags.Ephemeral,
      })
      .catch(() => {});
    return { success: true, coins: shareCoins, xp: shareXp };
  }

  // Mode Fastest / Key / Cipher (1 pemenang atomik)
  activeDrops.delete(dropId);
  if (drop.timer) clearTimeout(drop.timer);

  const speedBonus = drop.mode === 'fastest' && reactionMs <= 3000 ? 25 : 0;
  const totalCoins = drop.coins + speedBonus;

  await grantReward(guildId, userId, dropId, totalCoins, drop.xp, drop.tier.label, interaction.member, interaction.guild, interaction.channel);
  const { isServerFastest } = recordClaimStat(guildId, userId, totalCoins, reactionMs, drop.tier.key);

  const reactionSec = (reactionMs / 1000).toFixed(2);
  const extras = [];
  if (speedBonus > 0) extras.push(`Bonus Refleks: \`+${speedBonus} koin\``);
  if (isServerFastest) extras.push('**Rekor Refleks Tercepat Server**');

  const claimedEmbed = new EmbedBuilder()
    .setColor('#22C55E')
    .setAuthor({ name: `Chat Drop • ${drop.tier.badge}` })
    .setTitle(`${drop.tier.label} — Diklaim`)
    .setDescription(
      `${interaction.user} berhasil membuka peti dalam **${reactionSec} detik**.\n\n` +
      `**Hadiah:** \`+${totalCoins.toLocaleString('id-ID')} koin\`  •  \`+${drop.xp} XP\`` +
      (extras.length > 0 ? `\n${extras.join('  •  ')}` : '')
    )
    .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
    .setFooter({ text: `Diklaim oleh ${interaction.user.username} • Hadiah masuk ke Dompet & Leveling` });

  const doneRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`chat_drop_claimed|${dropId}`)
      .setLabel(`Diklaim ${interaction.user.username} (${reactionSec}d)`.slice(0, 80))
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(true),
    new ButtonBuilder()
      .setCustomId('chat_drop_lb|claims')
      .setLabel('Top Pemburu')
      .setStyle(ButtonStyle.Secondary)
  );

  await interaction.update({ embeds: [claimedEmbed], components: [doneRow] }).catch(async () => {
    await interaction
      .reply({
        content: `${interaction.user} mengklaim **${drop.tier.label}** (\`+${totalCoins} koin\`, \`+${drop.xp} XP\`) dalam ${reactionSec} detik.`,
      })
      .catch(() => {});
  });

  return { success: true, coins: totalCoins, xp: drop.xp, reactionMs };
}

function getActiveDropCount() {
  return activeDrops.size;
}

module.exports = {
  DROP_TIERS,
  rollDropTier,
  rollDropMode,
  generateCipherPuzzle,
  getGuildDropStats,
  getChannelDropProgress,
  spawnChatDrop,
  trackMessageForDrop,
  claimDrop,
  buildLeaderboardPayload,
  buildLeaderboardEmbed,
  getActiveDropCount,
  flushChatDropStatsSync,
};
