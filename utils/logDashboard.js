const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ChannelSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const { CATEGORY_META } = require('./logManager.js');
const config = require('../config.json');

/**
 * Daftar Kategori Log yang Tersedia untuk Konfigurasi
 */
const LOG_CATEGORIES_LIST = [
  { id: 'general', label: 'Saluran Log Umum (Master Fallback)', emoji: '📋', desc: 'Pusat cadangan semua aktivitas log' },
  { id: 'mod', label: 'Log Moderasi & Keamanan (Mod Actions)', emoji: '⚖️', desc: 'Ban, Kick, Timeout, Warn, Purge' },
  { id: 'msg', label: 'Log Pesan (Hapus, Edit & Purge)', emoji: '💬', desc: 'Deteksi pesan dihapus, diedit, dan purge' },
  { id: 'join', label: 'Log Masuk (Member Join)', emoji: '📥', desc: 'Member bergabung, usia akun, anti-raid' },
  { id: 'leave', label: 'Log Keluar & Kick/Ban (Member Leave)', emoji: '📤', desc: 'Member keluar, durasi join, sisa member' },
  { id: 'verify', label: 'Log Verifikasi (Member Verify)', emoji: '🛡️', desc: 'Selesai captcha/1-klik & role didapat' },
  { id: 'voice', label: 'Log Voice Chat (Aktivitas Suara)', emoji: '🔊', desc: 'Join, leave, pindah channel, server mute' },
  { id: 'server', label: 'Log Saluran & Peran (Server Management)', emoji: '⚙️', desc: 'Buat/hapus/edit channel dan role' },
];

/**
 * Membuat Panel Kontrol & Setup Saluran Log Server Terpadu (Pro Edition)
 * @param {string} guildId ID Server
 * @param {object} guild Object Guild Discord
 * @param {string} activeCategory Kategori yang sedang dipilih ('general', 'mod', 'msg', 'join', 'leave', 'verify', 'voice', 'server')
 */
function buildLogSetupDashboard(guildId, guild, activeCategory = 'general') {
  const serverConfig = getServerConfig(guildId);
  const logCategories = serverConfig.logCategories || {};
  const ignoredChannels = Array.isArray(serverConfig.logIgnoredChannels) ? serverConfig.logIgnoredChannels : [];

  // Validasi activeCategory
  const currentCategory = CATEGORY_META[activeCategory] ? activeCategory : 'general';
  const currentMeta = CATEGORY_META[currentCategory];

  // Helper resolusi teks channel & status badge
  function getChannelStatus(key) {
    const channelId = serverConfig[key];
    const generalId = serverConfig.logChannel;

    if (channelId) {
      return {
        status: '🟢 Khusus',
        text: `<#${channelId}>`,
        hasTarget: true,
      };
    }
    if (key !== 'logChannel' && generalId) {
      return {
        status: '🟡 Ikut Log Umum',
        text: `<#${generalId}> *(Fallback)*`,
        hasTarget: true,
      };
    }
    return {
      status: '🔴 Nonaktif',
      text: '`Belum ditentukan`',
      hasTarget: false,
    };
  }

  const joinStatus = getChannelStatus('logJoinChannel');
  const leaveStatus = getChannelStatus('logLeaveChannel');
  const verifyStatus = getChannelStatus('logVerifyChannel');
  const modStatus = getChannelStatus('logModChannel');
  const msgStatus = getChannelStatus('logMsgChannel');
  const voiceStatus = getChannelStatus('logVoiceChannel');
  const serverStatus = getChannelStatus('logServerChannel');
  const genStatus = getChannelStatus('logChannel');

  // Status Aktif Kategori yang Sedang Dipilih
  const currentStatusObj = getChannelStatus(currentMeta.key);

  const embed = new EmbedBuilder()
    .setColor(currentMeta.color || config.colors?.primary || '#5865F2')
    .setTitle('📋 Pusat Kontrol Activity Log 2.0 (Pro Edition)')
    .setDescription(
      `Pusat kendali audit aktivitas komprehensif untuk server **${guild.name}**.\n` +
      `Dilengkapi **Transkrip Purge (.txt)**, **Durasi & Stream Voice**, **Role Terakhir Member Keluar**, **Anti-Loop**, dan **Auto-Setup 1-Klik**.\n\n` +
      `> 🎯 **Kategori Terpilih:** **${currentMeta.emoji} ${currentMeta.name}**\n` +
      `> 📌 **Tujuan Saat Ini:** ${currentStatusObj.text} (${currentStatusObj.status})\n` +
      `> 🔕 **Saluran Diabaikan:** ${ignoredChannels.length > 0 ? ignoredChannels.slice(0, 6).map((id) => `<#${id}>`).join(', ') + (ignoredChannels.length > 6 ? ` (+${ignoredChannels.length - 6})` : '') : '`Tidak ada`'}`
    )
    .addFields(
      {
        name: '⚖️ Moderasi & Keamanan',
        value: `**Status:** ${modStatus.status}\n**Saluran:** ${modStatus.text}`,
        inline: true,
      },
      {
        name: '💬 Aktivitas Pesan',
        value: `**Status:** ${msgStatus.status}\n**Saluran:** ${msgStatus.text}`,
        inline: true,
      },
      {
        name: '🔊 Aktivitas Voice',
        value: `**Status:** ${voiceStatus.status}\n**Saluran:** ${voiceStatus.text}`,
        inline: true,
      },
      {
        name: '📥 Member Masuk',
        value: `**Status:** ${joinStatus.status}\n**Saluran:** ${joinStatus.text}`,
        inline: true,
      },
      {
        name: '📤 Member Keluar / Kick / Ban',
        value: `**Status:** ${leaveStatus.status}\n**Saluran:** ${leaveStatus.text}`,
        inline: true,
      },
      {
        name: '🛡️ Member Verifikasi',
        value: `**Status:** ${verifyStatus.status}\n**Saluran:** ${verifyStatus.text}`,
        inline: true,
      },
      {
        name: '⚙️ Saluran & Peran',
        value: `**Status:** ${serverStatus.status}\n**Saluran:** ${serverStatus.text}`,
        inline: true,
      },
      {
        name: '📋 Log Umum (Master Fallback)',
        value: `**Status:** ${genStatus.status}\n**Saluran:** ${genStatus.text}`,
        inline: true,
      },
      {
        name: '📑 Filter Saklar Kategori Audit Log',
        value:
          `• 💬 **Pesan:** ${logCategories.messages !== false ? '🟢 ON' : '🔴 OFF'}  |  ` +
          `👥 **Member:** ${logCategories.members !== false ? '🟢 ON' : '🔴 OFF'}  |  ` +
          `🔊 **Voice:** ${logCategories.voice ? '🟢 ON' : '🔴 OFF'}  |  ` +
          `⚙️ **Server:** ${logCategories.server !== false ? '🟢 ON' : '🔴 OFF'}\n` +
          `• ⚖️ **Moderasi & Keamanan:** 🟢 Permanen ON`,
        inline: false,
      }
    )
    .setFooter({ text: 'Langkah: 1) Pilih kategori di Dropdown 1 ➔ 2) Pilih saluran di Dropdown 2 ➔ 3) Tes kirim' })
    .setTimestamp();

  // ==========================================
  // BARIS KOMPONEN KONTROL (Maksimal 4 Baris)
  // ==========================================

  // Baris 1: Dropdown Pilihan Kategori Log
  const rowCategorySelect = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('log_sel_category')
      .setPlaceholder(`🎯 Mengatur: ${currentMeta.emoji} ${currentMeta.name}...`)
      .addOptions(
        LOG_CATEGORIES_LIST.map((item) => ({
          label: item.label,
          value: item.id,
          description: item.desc,
          emoji: item.emoji,
          default: item.id === currentCategory,
        }))
      )
  );

  // Baris 2: Dropdown Pemilihan Saluran Discord untuk Kategori Terpilih
  const rowChannelSelect = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId(`log_sel_channel|${currentCategory}`)
      .setPlaceholder(`📌 Pilih Saluran Discord untuk: ${currentMeta.name}...`)
      .setChannelTypes(ChannelType.GuildText)
      .setMaxValues(1)
  );

  // Baris 3: Tombol Saklar Toggle Kategori ON/OFF
  const isMsgOn = logCategories.messages !== false;
  const isMemOn = logCategories.members !== false;
  const isVoiceOn = Boolean(logCategories.voice);
  const isServerOn = logCategories.server !== false;

  const rowToggles = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('log_btn_toggle_cat|messages')
      .setLabel(`Pesan: ${isMsgOn ? 'ON' : 'OFF'}`)
      .setStyle(isMsgOn ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('💬'),
    new ButtonBuilder()
      .setCustomId('log_btn_toggle_cat|members')
      .setLabel(`Member: ${isMemOn ? 'ON' : 'OFF'}`)
      .setStyle(isMemOn ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('👥'),
    new ButtonBuilder()
      .setCustomId('log_btn_toggle_cat|voice')
      .setLabel(`Voice: ${isVoiceOn ? 'ON' : 'OFF'}`)
      .setStyle(isVoiceOn ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('🔊'),
    new ButtonBuilder()
      .setCustomId('log_btn_toggle_cat|server')
      .setLabel(`Server: ${isServerOn ? 'ON' : 'OFF'}`)
      .setStyle(isServerOn ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('⚙️')
  );

  // Baris 4: Tombol Aksi (Tes Log Terpilih, Reset ke Fallback, Refresh)
  const canTestCurrent = Boolean(currentStatusObj.hasTarget);
  const isDedicated = Boolean(serverConfig[currentMeta.key]);
  const canResetToGeneral = currentCategory !== 'general' && isDedicated;

  const rowActions = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('log_btn_autosetup')
      .setLabel('Auto-Buat Log')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('⚡'),
    new ButtonBuilder()
      .setCustomId('log_btn_ignore')
      .setLabel(`Abaikan (${ignoredChannels.length})`)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔕'),
    new ButtonBuilder()
      .setCustomId(`log_btn_test_active|${currentCategory}`)
      .setLabel(`Tes ${currentMeta.emoji}`)
      .setStyle(ButtonStyle.Success)
      .setEmoji('🧪')
      .setDisabled(!canTestCurrent),
    new ButtonBuilder()
      .setCustomId(`log_btn_reset_active|${currentCategory}`)
      .setLabel('Ikut Umum')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('↩️')
      .setDisabled(!canResetToGeneral),
    new ButtonBuilder()
      .setCustomId('log_btn_refresh')
      .setLabel('Segarkan')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄')
  );

  return {
    embed,
    components: [rowCategorySelect, rowChannelSelect, rowToggles, rowActions],
  };
}

module.exports = {
  buildLogSetupDashboard,
  LOG_CATEGORIES_LIST,
};
