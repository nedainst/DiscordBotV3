const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  StringSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const { MODE_LABELS, THUMB_LABELS } = require('./welcomeDashboard.js');
const config = require('../config.json');

/**
 * Membuat Dashboard Pengaturan Perpisahan (Leave) Interaktif di Discord
 * @param {string} guildId
 * @param {import('discord.js').Guild} guild
 */
function buildLeaveDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);

  const leaveStatus = serverConfig.leaveEnabled ? '🟢 **Aktif**' : '🔴 **Nonaktif**';
  const leaveChanText = serverConfig.leaveChannel
    ? `<#${serverConfig.leaveChannel}>`
    : serverConfig.welcomeChannel
    ? `<#${serverConfig.welcomeChannel}> *(Mengikuti Welcome)*`
    : '`Belum ditentukan`';

  const modeText = MODE_LABELS[serverConfig.leaveMode] || MODE_LABELS.embed;
  const thumbText = THUMB_LABELS[serverConfig.leaveThumbnail] || serverConfig.leaveThumbnail || THUMB_LABELS.member_avatar;

  const mediaText = serverConfig.leaveMediaUrl
    ? (serverConfig.leaveMediaUrl.length > 55
        ? `[Tautan Media/GIF Terpasang](${serverConfig.leaveMediaUrl})`
        : `\`${serverConfig.leaveMediaUrl}\``)
    : '*(Belum dipasang - gunakan tombol 🖼️ Pasang GIF)*';

  const embed = new EmbedBuilder()
    .setColor(serverConfig.leaveColor || '#F43F5E')
    .setTitle('👋 Panel Pengaturan Perpisahan Member (Leave Embed & GIF)')
    .setDescription(
      `Konfigurasikan sistem pesan perpisahan saat member keluar dari **${guild.name}**.\n` +
      `Sistem ini menggunakan **Discord Rich Embed modern**, mendukung **Foto / GIF Animasi Tenor**, thumbnail dinamis, dan teks personalisasi.`
    )
    .addFields(
      {
        name: '⚙️ Status & Saluran',
        value:
          `• **Status Leave:** ${leaveStatus}\n` +
          `• **Saluran Pengiriman:** ${leaveChanText}\n` +
          `• **Mode Tampilan:** ${modeText}`,
        inline: false,
      },
      {
        name: '🖼️ Tampilan Visual & Media',
        value:
          `• **Banner Foto / GIF:** ${mediaText}\n` +
          `• **Thumbnail Embed:** ${thumbText}\n` +
          `• **Warna Aksen:** \`${serverConfig.leaveColor || '#F43F5E'}\`\n` +
          `• **Footer:** \`${serverConfig.leaveFooter || '{server} • Sampai Jumpa!'}\``,
        inline: false,
      },
      {
        name: '💬 Teks & Pesan Perpisahan',
        value:
          `• **Judul Embed:** \`${serverConfig.leaveTitle || '👋 SAMPAI JUMPA!'}\`\n` +
          `• **Pesan Mention Luar:** \`${serverConfig.leaveMessage || 'Selamat tinggal **{username}**, semoga harimu menyenangkan! 👋'}\`\n` +
          `• **Deskripsi Embed:**\n>>> ${serverConfig.leaveDescription || '**{username}** telah meninggalkan server. Terima kasih atas kebersamaannya! 👋'}`,
        inline: false,
      },
      {
        name: '💡 Variabel Placeholder Tersedia',
        value:
          '`{user}` = Mention pengguna / nama (`@user`)\n' +
          '`{username}` = Nama akun (`Budi`)\n' +
          '`{server}` = Nama server (`' + (guild?.name || 'Server') + '`)\n' +
          '`{memberCount}` = Sisa anggota server\n' +
          '`{joinedTimestamp}` = Waktu saat pertama kali bergabung',
        inline: false,
      }
    )
    .setFooter({ text: `${guild.name} • Pengaturan Perpisahan BotDiscord` })
    .setTimestamp();

  // Row 1: Channel Select Menu (Saluran Leave)
  const channelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('leave_sel_channel')
    .setPlaceholder('📍 Pilih Saluran Perpisahan (Leave Channel)...')
    .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement);

  if (serverConfig.leaveChannel) {
    channelSelect.setDefaultChannels(serverConfig.leaveChannel);
  }

  // Row 2: Select Menu Mode Perpisahan
  const modeSelect = new StringSelectMenuBuilder()
    .setCustomId('leave_sel_mode')
    .setPlaceholder('📐 Pilih Mode Tampilan Perpisahan...')
    .addOptions([
      {
        label: 'Embed + GIF/Foto Modern (Rekomendasi)',
        description: 'Tampilan Discord Embed perpisahan dengan dukungan GIF Tenor & Foto',
        value: 'embed',
        emoji: '🌟',
        default: (serverConfig.leaveMode || 'embed') === 'embed',
      },
      {
        label: 'Keduanya (Embed & Kartu Canvas)',
        description: 'Kirim Discord Embed modern sekaligus Kartu Gambar Canvas',
        value: 'both',
        emoji: '⚡',
        default: serverConfig.leaveMode === 'both',
      },
      {
        label: 'Kartu Canvas Skia Saja',
        description: 'Hanya kirim lampiran gambar kartu perpisahan kanvas klasik',
        value: 'card',
        emoji: '🖼️',
        default: serverConfig.leaveMode === 'card',
      },
    ]);

  // Row 3: Action Buttons (Baris 1)
  const actionRow1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('leave_btn_toggle')
      .setLabel(serverConfig.leaveEnabled ? 'Nonaktifkan' : 'Aktifkan')
      .setStyle(serverConfig.leaveEnabled ? ButtonStyle.Danger : ButtonStyle.Success)
      .setEmoji(serverConfig.leaveEnabled ? '🔴' : '🟢'),
    new ButtonBuilder()
      .setCustomId('leave_btn_modal_text')
      .setLabel('Edit Teks')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('📝'),
    new ButtonBuilder()
      .setCustomId('leave_btn_modal_media')
      .setLabel('Pasang GIF/Foto')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🖼️'),
    new ButtonBuilder()
      .setCustomId('leave_btn_modal_style')
      .setLabel('Warna & Gaya')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🎨'),
    new ButtonBuilder()
      .setCustomId('leave_btn_test')
      .setLabel('Uji Coba')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🧪')
  );

  // Row 4: Action Buttons (Baris 2)
  const isServerIconThumb = serverConfig.leaveThumbnail === 'server_icon';
  const isNoneThumb = serverConfig.leaveThumbnail === 'none';
  const nextThumbLabel = isServerIconThumb
    ? 'Thumb: Tanpa Gambar'
    : isNoneThumb
    ? 'Thumb: Avatar Member'
    : 'Thumb: Ikon Server';

  const actionRow2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('leave_btn_toggle_thumb')
      .setLabel(nextThumbLabel)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('📷'),
    new ButtonBuilder()
      .setCustomId('leave_btn_del_media')
      .setLabel('Hapus GIF/Foto')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🗑️')
      .setDisabled(!serverConfig.leaveMediaUrl),
    new ButtonBuilder()
      .setCustomId('leave_btn_reset')
      .setLabel('Reset')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄')
  );

  const components = [
    new ActionRowBuilder().addComponents(channelSelect),
    new ActionRowBuilder().addComponents(modeSelect),
    actionRow1,
    actionRow2,
  ];

  return {
    embed,
    embeds: [embed],
    components,
  };
}

module.exports = {
  buildLeaveDashboard,
};
