const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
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
        name: '🪤 Channel Jebakan Anti-Link (Trap Kick)',
        value: `**Status:** ${serverConfig.trapChannelEnabled ? '🟢 Aktif (Auto-Kick)' : '🔴 Nonaktif'}\n**Channel:** ${trapChanText}`,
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
  const trapChanText = serverConfig.trapChannel ? `<#${serverConfig.trapChannel}>` : '`Belum dipilih`';
  const logChanText = serverConfig.logChannel ? `<#${serverConfig.logChannel}>` : '`Belum diatur`';

  const embed = new EmbedBuilder()
    .setColor(isEnabled ? config.colors.danger : config.colors.warning)
    .setTitle('⚠️ PERINGATAN KEAMANAN: Channel Jebakan Anti-Link (Trap Auto-Kick)')
    .setDescription(
      `Fitur ini berfungsi sebagai **Jebakan Honeypot** untuk membasmi akun bot penyebar link/spam secara seketika.\n\n` +
      `> ⚠️ **PERHATIAN PENTING SEBELUM MENGAKTIFKAN:**\n` +
      `> • Setiap member reguler yang mengirimkan **PESAN ATAU LINK APAPUN** di channel ini akan **LANGSUNG DI-KICK DARI SERVER** secara otomatis!\n` +
      `> • Bot akan otomatis menghapus pesan pelanggar, mengirimkan alasan kick melalui DM, dan mencatatnya ke channel log audit.\n` +
      `> • Administrator dan Moderator tidak akan terkena kick.\n` +
      `> • Pastikan Anda memasang pengumuman atau menamai channel dengan jelas (contoh: \`#dilarang-kirim-apapun\` atau \`#anti-link-trap\`) agar member tidak salah ketik.`
    )
    .addFields(
      {
        name: '📊 Status Fitur',
        value: isEnabled
          ? '🟢 **AKTIF — Trap Auto-Kick Sedang Bekerja!**'
          : '🔴 **NONAKTIF — Belum ada auto-kick**',
        inline: false,
      },
      { name: '📍 Channel Jebakan Terpilih', value: trapChanText, inline: true },
      { name: '📋 Pencatatan Log Audit', value: logChanText, inline: true }
    )
    .setFooter({ text: 'Pilih channel di bawah, lalu klik konfirmasi untuk mengaktifkan.' })
    .setTimestamp();

  // Dropdown Pilih Channel Trap
  const trapSelect = new ChannelSelectMenuBuilder()
    .setCustomId('sec_cfg_select_trap_channel')
    .setPlaceholder('📍 Pilih channel yang dijadikan jebakan trap kick...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);

  const rowSelect = new ActionRowBuilder().addComponents(trapSelect);

  // Tombol Aksi Konfirmasi
  const rowBtns = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sec_btn_confirm_trap')
      .setLabel('Saya Paham, Aktifkan Auto-Kick')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('⚠️')
      .setDisabled(!serverConfig.trapChannel || isEnabled),
    new ButtonBuilder()
      .setCustomId('sec_btn_disable_trap')
      .setLabel('Matikan Auto-Kick')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('⏹️')
      .setDisabled(!isEnabled),
    new ButtonBuilder()
      .setCustomId('sec_btn_send_trap_warning')
      .setLabel('Kirim Peringatan ke Channel')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('📢')
      .setDisabled(!serverConfig.trapChannel),
    new ButtonBuilder()
      .setCustomId('sec_btn_back_to_sec')
      .setLabel('Kembali')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('⬅️')
  );

  return { embed, components: [rowSelect, rowBtns] };
}

module.exports = {
  buildSecurityDashboard,
  buildTrapChannelDashboard,
};
