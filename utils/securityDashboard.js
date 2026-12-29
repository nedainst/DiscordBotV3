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
const config = require('../config.json');

/**
 * Membuat Dashboard Pengaturan Keamanan & Log Server untuk Admin
 */
function buildSecurityDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);

  const logChanText = serverConfig.logChannel ? `<#${serverConfig.logChannel}>` : '`Belum ditentukan`';
  const trapChanText = serverConfig.trapChannel ? `<#${serverConfig.trapChannel}>` : '`Belum ditentukan`';

  const embed = new EmbedBuilder()
    .setColor(config.colors.primary)
    .setTitle('🛡️ Panel Kontrol Keamanan & Log Server')
    .setDescription(
      `Pusat kendali sistem keamanan otomatis dan pencatatan audit log untuk **${guild.name}**.\n` +
      `Gunakan menu pilihan dan tombol interaktif di bawah untuk mengaktifkan proteksi atau mengubah pengaturan log.`
    )
    .addFields(
      {
        name: '📋 Saluran Log Server (Atur via `/setup-logs`)',
        value:
          `• **Moderasi:** ${serverConfig.logModChannel ? `<#${serverConfig.logModChannel}>` : (serverConfig.logChannel ? `<#${serverConfig.logChannel}>` : '`Belum`')}\n` +
          `• **Pesan:** ${serverConfig.logMsgChannel ? `<#${serverConfig.logMsgChannel}>` : (serverConfig.logChannel ? `<#${serverConfig.logChannel}>` : '`Belum`')}\n` +
          `• **Masuk:** ${serverConfig.logJoinChannel ? `<#${serverConfig.logJoinChannel}>` : (serverConfig.logChannel ? `<#${serverConfig.logChannel}>` : '`Belum`')}\n` +
          `• **Keluar:** ${serverConfig.logLeaveChannel ? `<#${serverConfig.logLeaveChannel}>` : (serverConfig.logChannel ? `<#${serverConfig.logChannel}>` : '`Belum`')}\n` +
          `• **Umum:** ${logChanText}`,
        inline: true,
      },
      {
        name: 'Spam Trap (Honeypot)',
        value:
          `**Status:** ${serverConfig.trapChannelEnabled ? `Aktif (${getTrapActionMeta(serverConfig.trapAction).label})` : 'Nonaktif'}\n` +
          `**Channel:** ${trapChanText}\n` +
          `**Tertangkap:** \`${serverConfig.trapStats?.caughtCount || 0}\``,
        inline: true,
      },
      {
        name: '🛡️ Proteksi Keamanan Otomatis',
        value:
          `• **Anti-Phishing & Scam Link:** ${serverConfig.antiPhishing ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Anti-Link Invite:** ${serverConfig.antiInvite ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Anti-Spam & Duplicate:** ${serverConfig.antiSpam ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Anti-Badwords (Filter Kata):** ${serverConfig.antiBadwords ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Anti-Raid (Akun <${serverConfig.antiRaidMinAccountAgeDays || 3} Hari & Spike):** ${serverConfig.antiRaid ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Anti-Mass Mention (>5 User/Role):** ${serverConfig.antiMassMention ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Strike Escalation (Auto-Warn → Timeout → Kick):** ${serverConfig.autoModStrikeEscalation !== false ? '🟢 Aktif' : '🔴 Nonaktif'}`,
        inline: false,
      },
      {
        name: '📑 Filter Kategori Log Audit',
        value:
          `• **Log Pesan (Hapus/Edit):** ${serverConfig.logCategories?.messages !== false ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Log Member (Join/Leave):** ${serverConfig.logCategories?.members !== false ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Log Voice (Join/Pindah):** ${serverConfig.logCategories?.voice ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Log Saluran & Peran:** ${serverConfig.logCategories?.server !== false ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
          `• **Log Moderasi & Keamanan:** 🟢 Aktif (Permanen)`,
        inline: false,
      }
    )
    .setFooter({ text: 'Klik tombol untuk mengaktifkan/menonaktifkan fitur secara instan.' })
    .setTimestamp();

  // Baris 1: Dropdown Pilih Channel Log
  const logSelect = new ChannelSelectMenuBuilder()
    .setCustomId('sec_cfg_select_log_channel')
    .setPlaceholder('📋 Pilih channel untuk pencatatan log audit server...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);

  const rowChannel = new ActionRowBuilder().addComponents(logSelect);

  // Baris 2: Tombol Proteksi Keamanan Otomatis
  const rowSecBtns = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sec_btn_toggle_invite')
      .setLabel(`Anti-Invite: ${serverConfig.antiInvite ? 'ON' : 'OFF'}`)
      .setStyle(serverConfig.antiInvite ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('🔗'),
    new ButtonBuilder()
      .setCustomId('sec_btn_toggle_spam')
      .setLabel(`Anti-Spam: ${serverConfig.antiSpam ? 'ON' : 'OFF'}`)
      .setStyle(serverConfig.antiSpam ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('🚫'),
    new ButtonBuilder()
      .setCustomId('sec_btn_toggle_raid')
      .setLabel(`Anti-Raid: ${serverConfig.antiRaid ? 'ON' : 'OFF'}`)
      .setStyle(serverConfig.antiRaid ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('🚨'),
    new ButtonBuilder()
      .setCustomId('sec_btn_toggle_mention')
      .setLabel(`Anti-Mention: ${serverConfig.antiMassMention ? 'ON' : 'OFF'}`)
      .setStyle(serverConfig.antiMassMention ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('📢'),
    new ButtonBuilder()
      .setCustomId('sec_btn_toggle_phishing')
      .setLabel(`Anti-Phishing: ${serverConfig.antiPhishing ? 'ON' : 'OFF'}`)
      .setStyle(serverConfig.antiPhishing ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('🎣')
  );

  // Baris 3: Tombol Filter Kategori Log
  const isMsgOn = serverConfig.logCategories?.messages !== false;
  const isMemOn = serverConfig.logCategories?.members !== false;
  const isVoiceOn = Boolean(serverConfig.logCategories?.voice);
  const isServerOn = serverConfig.logCategories?.server !== false;

  const rowLogBtns = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sec_btn_toggle_log_msg')
      .setLabel(`Pesan: ${isMsgOn ? 'ON' : 'OFF'}`)
      .setStyle(isMsgOn ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('💬'),
    new ButtonBuilder()
      .setCustomId('sec_btn_toggle_log_member')
      .setLabel(`Member: ${isMemOn ? 'ON' : 'OFF'}`)
      .setStyle(isMemOn ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('👥'),
    new ButtonBuilder()
      .setCustomId('sec_btn_toggle_log_voice')
      .setLabel(`Voice: ${isVoiceOn ? 'ON' : 'OFF'}`)
      .setStyle(isVoiceOn ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🔊'),
    new ButtonBuilder()
      .setCustomId('sec_btn_toggle_log_server')
      .setLabel(`Server: ${isServerOn ? 'ON' : 'OFF'}`)
      .setStyle(isServerOn ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('⚙️')
  );

  // Baris 4: Trap Channel, Pengujian, & Refresh
  const rowActionBtns = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sec_btn_trap_menu')
      .setLabel('Atur Trap Auto-Kick')
      .setStyle(serverConfig.trapChannelEnabled ? ButtonStyle.Danger : ButtonStyle.Primary)
      .setEmoji('🪤'),
    new ButtonBuilder()
      .setCustomId('sec_btn_toggle_badwords')
      .setLabel(`Badwords: ${serverConfig.antiBadwords ? 'ON' : 'OFF'}`)
      .setStyle(serverConfig.antiBadwords ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('🤬'),
    new ButtonBuilder()
      .setCustomId('sec_btn_test_log')
      .setLabel('Kirim Tes Log')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🧪')
      .setDisabled(!serverConfig.logChannel),
    new ButtonBuilder()
      .setCustomId('sec_btn_refresh')
      .setLabel('Refresh Status')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄')
  );

  return { embed, components: [rowChannel, rowSecBtns, rowLogBtns, rowActionBtns] };
}

/**
 * Membuat Dialog Peringatan & Pengaturan Khusus Trap Channel (Auto-Kick)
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
  buildSecurityDashboard,
  buildTrapChannelDashboard,
};
