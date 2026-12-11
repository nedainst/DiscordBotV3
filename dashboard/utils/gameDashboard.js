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
 * Membangun Dashboard Pengaturan Game Server
 * @param {string} guildId
 * @param {import('discord.js').Guild} guild
 */
function buildGameDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);

  const gameEnabled = serverConfig.gameEnabled !== false;
  const gameChannels = serverConfig.gameChannels || [];
  const isRestricted = gameChannels.length > 0;

  // Status Badge
  const statusBadge = gameEnabled
    ? '🟢 **Aktif Beroperasi**'
    : '🔴 **Dinonaktifkan oleh Admin**';

  // Mode Akses
  let modeBadge = '🌐 **Bebas di Semua Saluran** (Tidak Dibatasi)';
  if (!gameEnabled) {
    modeBadge = '⚪ **Sistem Game Dimatikan**';
  } else if (isRestricted) {
    modeBadge = `🔒 **Khusus Saluran Tertentu** (\`${gameChannels.length} Saluran Terdaftar\`)`;
  }

  // Daftar Saluran
  let channelListText = '`Bebas (Dapat dimainkan di seluruh saluran teks server)`';
  if (isRestricted) {
    const validChannels = gameChannels
      .filter((id) => guild.channels.cache.has(id))
      .map((id) => `<#${id}>`);

    channelListText = validChannels.length > 0
      ? validChannels.join(', ')
      : '`Saluran yang didaftarkan sudah dihapus atau tidak ditemukan`';
  }

  const embed = new EmbedBuilder()
    .setColor(gameEnabled ? (isRestricted ? '#38BDF8' : '#10B981') : '#EF4444')
    .setTitle(`🎮 Panel Kontrol & Pengaturan Game — ${guild.name}`)
    .setDescription(
      `Kelola izin akses, pembatasan saluran, dan ketersediaan seluruh fitur mini-game untuk anggota server **${guild.name}**.\n\n` +
      `Gunakan menu dropdown di bawah ini untuk menentukan saluran teks khusus tempat game dapat dimainkan.`
    )
    .addFields(
      {
        name: '📊 Status Sistem Game',
        value: statusBadge,
        inline: true,
      },
      {
        name: '📍 Mode Akses Saluran',
        value: modeBadge,
        inline: true,
      },
      {
        name: '🎯 Saluran Khusus Game yang Diizinkan',
        value: channelListText,
        inline: false,
      },
      {
        name: '💡 Panduan Pengaturan',
        value:
          `• **Membatasi Saluran:** Pilih 1 hingga 5 saluran teks pada menu dropdown di bawah.\n` +
          `• **Membebaskan Saluran:** Klik tombol **🌐 Hapus Pembatasan (Bebaskan)** agar game bisa dimainkan di mana saja.\n` +
          `• **Menonaktifkan Game:** Klik tombol **🔴 Matikan Fitur Game** jika ingin menonaktifkan seluruh game sementara.`,
        inline: false,
      }
    )
    .setThumbnail(guild.iconURL({ dynamic: true }))
    .setFooter({ text: `${guild.name} • Game Manager Settings` })
    .setTimestamp();

  // Menu Dropdown Pilih Saluran (Maks 5)
  const channelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('game_cfg_select_channels')
    .setPlaceholder('📍 Pilih saluran khusus game (Bisa pilih hingga 5 saluran)...')
    .setChannelTypes(ChannelType.GuildText)
    .setMinValues(0)
    .setMaxValues(5);

  const validDefaultChannels = gameChannels.filter((id) => guild.channels.cache.has(id));
  if (validDefaultChannels.length > 0) {
    channelSelect.setDefaultChannels(validDefaultChannels);
  }

  const rowChannel = new ActionRowBuilder().addComponents(channelSelect);

  // Baris Tombol Kontrol
  const rowButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('game_cfg_toggle_enabled')
      .setLabel(gameEnabled ? 'Matikan Fitur Game' : 'Nyalakan Fitur Game')
      .setStyle(gameEnabled ? ButtonStyle.Danger : ButtonStyle.Success)
      .setEmoji(gameEnabled ? '🔴' : '🟢'),
    new ButtonBuilder()
      .setCustomId('game_cfg_clear_channels')
      .setLabel('Hapus Pembatasan (Bebaskan)')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🌐')
      .setDisabled(!isRestricted),
    new ButtonBuilder()
      .setCustomId('game_cfg_refresh')
      .setLabel('Segarkan Status')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🔄')
  );

  return {
    embed,
    components: [rowChannel, rowButtons],
  };
}

module.exports = {
  buildGameDashboard,
};
