const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const { getTrapActionMeta } = require('./spamTrapManager.js');
const { getPunishmentMeta } = require('./antinukeManager.js');

function calculateSecurityScore(cfg) {
  const checks = [
    cfg.antiNukeEnabled !== false,
    cfg.antiNukeBlockBots !== false && cfg.antiNukeAntiWebhook !== false,
    Boolean(cfg.antiPhishing),
    Boolean(cfg.antiInvite),
    Boolean(cfg.antiSpam),
    Boolean(cfg.antiMassMention),
    Boolean(cfg.antiRaid),
    Boolean(cfg.trapChannelEnabled && cfg.trapChannel),
    Boolean(cfg.verifyRole && cfg.verifyChannel),
    Boolean(cfg.logSecurityChannel || cfg.logModChannel || cfg.logChannel),
  ];
  const passed = checks.filter(Boolean).length;
  const pct = Math.round((passed / checks.length) * 100);
  const label =
    pct >= 80 ? 'Sangat Kuat' : pct >= 60 ? 'Kuat' : pct >= 40 ? 'Standar' : 'Perlu Ditingkatkan';
  return { passed, total: checks.length, pct, label };
}

/**
 * Panel Keamanan Server Terpadu (Admin Command Center)
 */
function buildSecurityDashboard(guildId, guild, notice = null) {
  const cfg = getServerConfig(guildId);
  const score = calculateSecurityScore(cfg);
  const isPanic = Boolean(cfg.antiNukePanicActive);
  const logChanId = cfg.logSecurityChannel || cfg.logModChannel || cfg.logChannel;
  const logChanText = logChanId ? `<#${logChanId}>` : '`Belum diatur`';
  const trapChanText = cfg.trapChannel ? `<#${cfg.trapChannel}>` : '`Belum dipilih`';

  const autoModActive = [
    cfg.antiPhishing && 'Phishing',
    cfg.antiInvite && 'Invite',
    cfg.antiSpam && 'Spam',
    cfg.antiDuplicateSpam && 'Duplicate',
    cfg.antiMassMention && 'Mention',
    cfg.antiBadwords && 'Badwords',
  ].filter(Boolean);

  const raidActionLabel =
    cfg.antiRaidAction === 'kick' ? 'Kick' : cfg.antiRaidAction === 'alert' ? 'Alert Saja' : 'Timeout';

  const embed = new EmbedBuilder()
    .setColor(isPanic ? '#DC2626' : '#2B2D31')
    .setAuthor({
      name: `${guild.name} • Pusat Keamanan Server`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(isPanic ? 'Panel Keamanan Server — PANIC LOCKDOWN AKTIF' : 'Panel Keamanan Server')
    .setDescription(
      (notice ? `> ${notice}\n\n` : '') +
      `Skor Proteksi: **${score.pct}%** (\`${score.passed}/${score.total}\` lapisan aktif — **${score.label}**)\n` +
      `Status Server: \`${isPanic ? `LOCKDOWN DARURAT (${cfg.antiNukePanicSnapshot?.length || 0} saluran terkunci)` : 'Normal'}\`  •  Log Audit: ${logChanText}`
    )
    .addFields(
      {
        name: '1. Anti-Nuke & Panic Shield',
        value:
          `**Status:** \`${cfg.antiNukeEnabled !== false ? 'Aktif' : 'Nonaktif'}\`  •  **Sanksi:** \`${getPunishmentMeta(cfg.antiNukePunishment).short}\`\n` +
          `**Anti-Bot:** \`${cfg.antiNukeBlockBots !== false ? 'ON' : 'OFF'}\`  •  **Anti-Webhook:** \`${cfg.antiNukeAntiWebhook !== false ? 'ON' : 'OFF'}\`\n` +
          `**Insiden Diblokir:** \`${cfg.antiNukeStats?.blockedCount || 0}\``,
        inline: true,
      },
      {
        name: '2. AutoMod & Filter Pesan',
        value:
          `**Aktif (${autoModActive.length}/6):** ${autoModActive.length > 0 ? autoModActive.map((a) => `\`${a}\``).join(', ') : '`Tidak ada`'}\n` +
          `**Strike Escalation:** \`${cfg.autoModStrikeEscalation !== false ? 'ON' : 'OFF'}\``,
        inline: true,
      },
      {
        name: '3. Anti-Raid Shield',
        value:
          `**Status:** \`${cfg.antiRaid ? 'Aktif' : 'Nonaktif'}\`  •  **Tindakan:** \`${raidActionLabel}\`\n` +
          `**Usia Min:** \`${cfg.antiRaidMinAccountAgeDays || 3} hari\`  •  **Lonjakan:** \`${cfg.antiRaidJoinThreshold || 8}/${cfg.antiRaidWindowSec || 15}s\``,
        inline: true,
      },
      {
        name: '4. Spam Trap (Honeypot)',
        value:
          `**Status:** \`${cfg.trapChannelEnabled ? `Aktif (${getTrapActionMeta(cfg.trapAction).label})` : 'Nonaktif'}\`\n` +
          `**Channel:** ${trapChanText}  •  **Tertangkap:** \`${cfg.trapStats?.caughtCount || 0}\``,
        inline: true,
      }
    )
    .setFooter({ text: 'Pilih modul pertahanan di bawah untuk konfigurasi mendalam atau terapkan preset 1-klik.' });

  const rowLog = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('sec_cfg_select_log_channel')
      .setPlaceholder('Pilih saluran log audit & peringatan keamanan...')
      .setChannelTypes(ChannelType.GuildText)
      .setMaxValues(1)
  );

  const rowModules = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sec_open_antinuke')
      .setLabel('Anti-Nuke')
      .setStyle(cfg.antiNukeEnabled !== false ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_open_automod')
      .setLabel('AutoMod & Filter')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_open_antiraid')
      .setLabel('Anti-Raid')
      .setStyle(cfg.antiRaid ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_btn_trap_menu')
      .setLabel('Spam Trap')
      .setStyle(cfg.trapChannelEnabled ? ButtonStyle.Danger : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_btn_test_log')
      .setLabel('Tes Log')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(!cfg.logChannel)
  );

  const rowQuick = new ActionRowBuilder().addComponents(
    isPanic
      ? new ButtonBuilder()
          .setCustomId('sec_panic_toggle')
          .setLabel('Matikan Panic Mode')
          .setStyle(ButtonStyle.Success)
      : new ButtonBuilder()
          .setCustomId('sec_panic_toggle')
          .setLabel('Panic Lockdown')
          .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('sec_preset|standard')
      .setLabel('Preset Standar')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_preset|strict')
      .setLabel('Preset Ketat')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('sec_deploy_public_panel')
      .setLabel('Kirim Panel Publik')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('sec_btn_refresh')
      .setLabel('Segarkan')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embed, components: [rowLog, rowModules, rowQuick] };
}

/**
 * Sub-Panel In-Place: AutoMod & Filter Pesan
 */
function buildAutoModDashboard(guildId, guild, notice = null) {
  const cfg = getServerConfig(guildId);

  const embed = new EmbedBuilder()
    .setColor('#2B2D31')
    .setAuthor({ name: `${guild.name} • Keamanan Server`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
    .setTitle('AutoMod & Filter Pesan')
    .setDescription(
      (notice ? `> ${notice}\n\n` : '') +
      'Aktifkan atau matikan lapisan penyaringan pesan otomatis. Staf dengan izin Administrator/ManageMessages selalu kebal.'
    )
    .addFields(
      {
        name: 'Proteksi Tautan & Spam',
        value:
          `**Anti-Phishing & Scam:** \`${cfg.antiPhishing ? 'ON' : 'OFF'}\`\n` +
          `**Anti-Invite Discord:** \`${cfg.antiInvite ? 'ON' : 'OFF'}\`\n` +
          `**Anti-Spam Flood:** \`${cfg.antiSpam ? 'ON' : 'OFF'}\`\n` +
          `**Anti-Duplicate Spam:** \`${cfg.antiDuplicateSpam ? 'ON' : 'OFF'}\``,
        inline: true,
      },
      {
        name: 'Konten & Eskalasi',
        value:
          `**Anti-Mass Mention (>5):** \`${cfg.antiMassMention ? 'ON' : 'OFF'}\`\n` +
          `**Anti-Badwords:** \`${cfg.antiBadwords ? 'ON' : 'OFF'}\`\n` +
          `**Strike Escalation:** \`${cfg.autoModStrikeEscalation !== false ? 'ON' : 'OFF'}\` (Warn → Timeout → Kick)`,
        inline: true,
      }
    )
    .setFooter({ text: 'Klik tombol di bawah untuk mengaktifkan atau menonaktifkan filter secara instan.' });

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sec_am_toggle|antiPhishing')
      .setLabel(`Phishing: ${cfg.antiPhishing ? 'ON' : 'OFF'}`)
      .setStyle(cfg.antiPhishing ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_am_toggle|antiInvite')
      .setLabel(`Invite: ${cfg.antiInvite ? 'ON' : 'OFF'}`)
      .setStyle(cfg.antiInvite ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_am_toggle|antiSpam')
      .setLabel(`Spam: ${cfg.antiSpam ? 'ON' : 'OFF'}`)
      .setStyle(cfg.antiSpam ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_am_toggle|antiDuplicateSpam')
      .setLabel(`Duplicate: ${cfg.antiDuplicateSpam ? 'ON' : 'OFF'}`)
      .setStyle(cfg.antiDuplicateSpam ? ButtonStyle.Success : ButtonStyle.Secondary)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sec_am_toggle|antiMassMention')
      .setLabel(`Mass Mention: ${cfg.antiMassMention ? 'ON' : 'OFF'}`)
      .setStyle(cfg.antiMassMention ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_am_toggle|antiBadwords')
      .setLabel(`Badwords: ${cfg.antiBadwords ? 'ON' : 'OFF'}`)
      .setStyle(cfg.antiBadwords ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_am_toggle|autoModStrikeEscalation')
      .setLabel(`Escalation: ${cfg.autoModStrikeEscalation !== false ? 'ON' : 'OFF'}`)
      .setStyle(cfg.autoModStrikeEscalation !== false ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_btn_back_to_sec')
      .setLabel('Kembali')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embed, components: [row1, row2] };
}

/**
 * Sub-Panel In-Place: Anti-Raid Shield
 */
function buildAntiRaidDashboard(guildId, guild, notice = null) {
  const cfg = getServerConfig(guildId);
  const actionMap = {
    timeout: 'Timeout (Karantina)',
    kick: 'Kick Otomatis',
    alert: 'Peringatan Log Saja',
  };
  const actionLabel = actionMap[cfg.antiRaidAction] || actionMap.timeout;

  const embed = new EmbedBuilder()
    .setColor(cfg.antiRaid ? '#2B2D31' : '#64748B')
    .setAuthor({ name: `${guild.name} • Keamanan Server`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
    .setTitle('Anti-Raid Shield')
    .setDescription(
      (notice ? `> ${notice}\n\n` : '') +
      'Mendeteksi lonjakan bergabung mendadak (join spike) dan akun baru mencurigakan secara otomatis saat member masuk server.'
    )
    .addFields(
      {
        name: 'Status & Tindakan',
        value:
          `**Anti-Raid:** \`${cfg.antiRaid ? 'Aktif' : 'Nonaktif'}\`\n` +
          `**Tindakan:** \`${actionLabel}\`\n` +
          `**Auto-Lockdown Saat Spike:** \`${cfg.antiRaidAutoLockdown ? 'ON' : 'OFF'}\``,
        inline: true,
      },
      {
        name: 'Parameter Deteksi',
        value:
          `**Usia Akun Minimal:** \`${cfg.antiRaidMinAccountAgeDays || 3} hari\`\n` +
          `**Batas Lonjakan:** \`${cfg.antiRaidJoinThreshold || 8} akun / ${cfg.antiRaidWindowSec || 15} detik\`\n` +
          `**Skor Kepercayaan Min:** \`${cfg.antiRaidMinTrustScore || 30}%\``,
        inline: true,
      }
    )
    .setFooter({ text: 'Sesuaikan parameter deteksi agar tidak menghalangi member baru yang sah.' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sec_ar_toggle')
      .setLabel(cfg.antiRaid ? 'Matikan Anti-Raid' : 'Aktifkan Anti-Raid')
      .setStyle(cfg.antiRaid ? ButtonStyle.Danger : ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('sec_ar_cycle_action')
      .setLabel(`Aksi: ${cfg.antiRaidAction === 'kick' ? 'Kick' : cfg.antiRaidAction === 'alert' ? 'Alert' : 'Timeout'}`)
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('sec_ar_toggle_lockdown')
      .setLabel(`Auto-Lockdown: ${cfg.antiRaidAutoLockdown ? 'ON' : 'OFF'}`)
      .setStyle(cfg.antiRaidAutoLockdown ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_ar_config_modal')
      .setLabel('Atur Parameter')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_btn_back_to_sec')
      .setLabel('Kembali')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embed, components: [row] };
}

/**
 * Panel Informasi Keamanan Server (Publik — dapat dipasang di #info / #rules)
 */
function buildPublicSecurityPanel(guildId, guild) {
  const cfg = getServerConfig(guildId);
  const score = calculateSecurityScore(cfg);
  const isPanic = Boolean(cfg.antiNukePanicActive);

  const activeProtections = [
    cfg.antiNukeEnabled !== false ? '- **Anti-Nuke & Panic Shield** — Perlindungan struktur server, role, bot ilegal, dan webhook.' : null,
    cfg.antiPhishing || cfg.antiInvite || cfg.antiSpam
      ? '- **AutoMod Real-Time** — Penyaringan otomatis tautan phishing, invite ilegal, dan spam.'
      : null,
    cfg.antiRaid ? '- **Anti-Raid Shield** — Deteksi lonjakan akun baru dan pencegahan serangan raid.' : null,
    cfg.trapChannelEnabled && cfg.trapChannel
      ? '- **Spam Trap (Honeypot)** — Penindakan otomatis akun spammer.'
      : null,
    cfg.verifyRole && cfg.verifyChannel
      ? `- **Verifikasi Member** — Gerbang keamanan sebelum mengakses seluruh saluran (<#${cfg.verifyChannel}>).`
      : null,
  ].filter(Boolean);

  const embed = new EmbedBuilder()
    .setColor(isPanic ? '#DC2626' : '#2B2D31')
    .setAuthor({ name: guild.name, iconURL: guild.iconURL({ dynamic: true }) || undefined })
    .setTitle('Pusat Keamanan & Perlindungan Server')
    .setDescription(
      `Server **${guild.name}** dilindungi sistem keamanan otomatis 24/7 untuk menjaga kenyamanan seluruh anggota.`
    )
    .addFields(
      {
        name: 'Status Perlindungan',
        value:
          `**Kondisi Server:** \`${isPanic ? 'Mode Siaga Lockdown' : 'Aman & Terpantau'}\`\n` +
          `**Tingkat Proteksi:** \`${score.pct}% (${score.label})\``,
        inline: false,
      },
      {
        name: 'Lapisan Keamanan Aktif',
        value: activeProtections.length > 0 ? activeProtections.join('\n') : '- Pemantauan moderasi standar aktif.',
        inline: false,
      },
      {
        name: 'Tips Keamanan Anggota',
        value:
          '- Jangan pernah mengeklik tautan hadiah gratis (Nitro/Steam) yang mencurigakan.\n' +
          '- Staf resmi tidak pernah meminta kata sandi, kode OTP, atau QR login akun Discord Anda.\n' +
          '- Temukan pelanggaran atau akun scam? Gunakan tombol **Laporkan Ancaman** di bawah.',
        inline: false,
      }
    )
    .setFooter({ text: `${guild.name} • Sistem Keamanan Otomatis` });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('report_open_flow')
      .setLabel('Laporkan Ancaman')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('sec_public_status_check')
      .setLabel('Cek Status Keamanan')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embed, components: [row] };
}

/**
 * Dashboard Pengaturan Khusus Spam Trap (Honeypot) 2.0
 */
function buildTrapChannelDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);

  const isEnabled = Boolean(serverConfig.trapChannelEnabled);
  const actionMeta = getTrapActionMeta(serverConfig.trapAction);
  const dmEnabled = serverConfig.trapDmUser !== false;
  const trapChanText = serverConfig.trapChannel ? `<#${serverConfig.trapChannel}>` : '`Belum dipilih`';
  const logChanId = serverConfig.logSecurityChannel || serverConfig.logChannel;
  const logChanText = logChanId ? `<#${logChanId}>` : '`Belum diatur`';
  const whitelistRoles = Array.isArray(serverConfig.trapWhitelistRoles) ? serverConfig.trapWhitelistRoles : [];
  const whitelistText = whitelistRoles.length > 0 ? whitelistRoles.map((r) => `<@&${r}>`).join(', ') : '`Hanya Admin & Mod`';
  const stats = serverConfig.trapStats || { caughtCount: 0, recent: [] };
  const lastCatch = stats.recent?.[0];
  const lastCatchText = lastCatch
    ? `**${lastCatch.tag}** (<t:${Math.floor(lastCatch.at / 1000)}:R>)`
    : '`Belum ada`';

  const embed = new EmbedBuilder()
    .setColor(isEnabled ? '#EF4444' : '#2B2D31')
    .setAuthor({
      name: `${guild.name} • Keamanan Server`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle('Spam Trap (Honeypot)')
    .setDescription(
      'Saluran jebakan otomatis untuk menangkap akun spam, bot, dan penyebar link phising seketika.\n' +
      `Tindakan aktif: **${actionMeta.label}** — *${actionMeta.short}*.`
    )
    .addFields(
      { name: 'Status', value: isEnabled ? '`Aktif`' : '`Nonaktif`', inline: true },
      { name: 'Saluran Jebakan', value: trapChanText, inline: true },
      { name: 'Log Audit', value: logChanText, inline: true },
      { name: 'Tindakan Otomatis', value: `\`${actionMeta.label}\``, inline: true },
      { name: 'Notifikasi DM', value: dmEnabled ? '`Aktif`' : '`Nonaktif`', inline: true },
      { name: 'Total Tertangkap', value: `\`${stats.caughtCount || 0} akun\``, inline: true },
      { name: 'Role Kebal (Whitelist)', value: whitelistText, inline: true },
      { name: 'Deteksi Terakhir', value: lastCatchText, inline: true }
    )
    .setFooter({ text: 'Pilih saluran atau klik Auto-Setup untuk membuat & memasang jebakan otomatis.' });

  const trapSelect = new ChannelSelectMenuBuilder()
    .setCustomId('sec_cfg_select_trap_channel')
    .setPlaceholder('Pilih saluran jebakan (Honeypot)...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);
  if (serverConfig.trapChannel && guild.channels.cache.has(serverConfig.trapChannel)) {
    trapSelect.setDefaultChannels(serverConfig.trapChannel);
  }

  const whitelistSelect = new RoleSelectMenuBuilder()
    .setCustomId('sec_cfg_select_trap_whitelist')
    .setPlaceholder('Pilih role kebal / whitelist (opsional, maks 5)...')
    .setMinValues(0)
    .setMaxValues(5);

  const rowToggles = new ActionRowBuilder().addComponents(
    isEnabled
      ? new ButtonBuilder()
          .setCustomId('sec_btn_disable_trap')
          .setLabel('Matikan Trap')
          .setStyle(ButtonStyle.Secondary)
      : new ButtonBuilder()
          .setCustomId('sec_btn_confirm_trap')
          .setLabel('Aktifkan Trap')
          .setStyle(ButtonStyle.Danger)
          .setDisabled(!serverConfig.trapChannel),
    new ButtonBuilder()
      .setCustomId('sec_btn_trap_cycle_action')
      .setLabel(`Sanksi: ${actionMeta.label}`)
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('sec_btn_trap_toggle_dm')
      .setLabel(`DM: ${dmEnabled ? 'ON' : 'OFF'}`)
      .setStyle(dmEnabled ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_btn_trap_autosetup')
      .setLabel('Auto-Setup 1-Klik')
      .setStyle(ButtonStyle.Success)
  );

  const rowActions = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sec_btn_send_trap_warning')
      .setLabel('Pasang Pesan Peringatan')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(!serverConfig.trapChannel),
    new ButtonBuilder()
      .setCustomId('sec_btn_trap_history')
      .setLabel('Riwayat Tertangkap')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_btn_back_to_sec')
      .setLabel('Kembali')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(trapSelect),
      new ActionRowBuilder().addComponents(whitelistSelect),
      rowToggles,
      rowActions,
    ],
  };
}

module.exports = {
  calculateSecurityScore,
  buildSecurityDashboard,
  buildAutoModDashboard,
  buildAntiRaidDashboard,
  buildPublicSecurityPanel,
  buildTrapChannelDashboard,
};
