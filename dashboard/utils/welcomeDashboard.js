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
const config = require('../config.json');

const MODE_LABELS = {
  embed: '🌟 Embed + GIF/Foto (Modern & Elegan)',
  card: '🖼️ Kartu Canvas Skia (Legacy)',
  both: '⚡ Keduanya (Embed & Kartu Canvas)',
};

const THUMB_LABELS = {
  member_avatar: '👤 Avatar Member (Bergerak/GIF)',
  server_icon: '🏰 Ikon Server Discord',
  none: '🚫 Tanpa Thumbnail',
};

/**
 * Membuat Dashboard Pengaturan Sambutan (Welcome) Interaktif di Discord
 * @param {string} guildId
 * @param {import('discord.js').Guild} guild
 */
function buildWelcomeDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);

  const welcomeStatus = serverConfig.welcomeEnabled ? '🟢 **Aktif**' : '🔴 **Nonaktif**';
  const welcomeChanText = serverConfig.welcomeChannel
    ? `<#${serverConfig.welcomeChannel}>`
    : '`Belum ditentukan`';

  const modeText = MODE_LABELS[serverConfig.welcomeMode] || MODE_LABELS.embed;
  const thumbText = THUMB_LABELS[serverConfig.welcomeThumbnail] || serverConfig.welcomeThumbnail || THUMB_LABELS.member_avatar;
  const autoRoleText = serverConfig.welcomeAutoRole ? `<@&${serverConfig.welcomeAutoRole}>` : '`Tidak ada`';
  const dmStatus = serverConfig.welcomeDmEnabled ? '✅ Aktif' : '❌ Nonaktif';

  const mediaText = serverConfig.welcomeMediaUrl
    ? (serverConfig.welcomeMediaUrl.length > 55
        ? `[Tautan Media/GIF Terpasang](${serverConfig.welcomeMediaUrl})`
        : `\`${serverConfig.welcomeMediaUrl}\``)
    : '*(Belum dipasang - gunakan tombol 🖼️ Pasang GIF)*';

  const embed = new EmbedBuilder()
    .setColor(serverConfig.welcomeColor || config.colors.primary)
    .setTitle('🎉 Panel Pengaturan Sambutan Member (Welcome Embed & GIF)')
    .setDescription(
      `Konfigurasikan sistem pesan sambutan otomatis untuk member baru di **${guild.name}**.\n` +
      `Sistem ini menggunakan **Discord Rich Embed modern**, mendukung **Foto / GIF Animasi Tenor**, thumbnail dinamis, dan mention notifikasi.`
    )
    .addFields(
      {
        name: '⚙️ Status & Saluran',
        value:
          `• **Status Welcome:** ${welcomeStatus}\n` +
          `• **Saluran Pengiriman:** ${welcomeChanText}\n` +
          `• **Mode Tampilan:** ${modeText}\n` +
          `• **Auto-Role on Join:** ${autoRoleText}\n` +
          `• **Kirim DM Pribadi:** ${dmStatus}`,
        inline: false,
      },
      {
        name: '🖼️ Tampilan Visual & Media',
        value:
          `• **Banner Foto / GIF:** ${mediaText}\n` +
          `• **Thumbnail Embed:** ${thumbText}\n` +
          `• **Warna Aksen:** \`${serverConfig.welcomeColor || '#5865F2'}\`\n` +
          `• **Footer:** \`${serverConfig.welcomeFooter || '{server} • Selamat Datang!'}\``,
        inline: false,
      },
      {
        name: '💬 Teks & Pesan Sambutan',
        value:
          `• **Judul Embed:** \`${serverConfig.welcomeTitle || '🎉 SELAMAT DATANG!'}\`\n` +
          `• **Pesan Mention Luar:** \`${serverConfig.welcomeMessage || 'Selamat datang {user} di server **{server}**! 🎉'}\`\n` +
          `• **Deskripsi Embed:**\n>>> ${serverConfig.welcomeDescription || 'Hai {user}, selamat bergabung di komunitas **{server}**! 🎉'}`,
        inline: false,
      },
      {
        name: '💡 Variabel Placeholder Tersedia',
        value:
          '`{user}` = Mention pengguna (`@user`)\n' +
          '`{username}` = Nama akun (`Budi`)\n' +
          '`{server}` = Nama server (`' + (guild?.name || 'Server') + '`)\n' +
          '`{memberCount}` = Total member ke-n\n' +
          '`{createdTimestamp}` = Waktu pembuatan akun Discord',
        inline: false,
      }
    )
    .setFooter({ text: `${guild.name} • Pengaturan Sambutan BotDiscord` })
    .setTimestamp();

  // Row 1: Channel Select Menu (Saluran Welcome)
  const channelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('welcome_sel_channel')
    .setPlaceholder('📍 Pilih Saluran Sambutan (Welcome Channel)...')
    .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement);

  if (serverConfig.welcomeChannel) {
    channelSelect.setDefaultChannels(serverConfig.welcomeChannel);
  }

  // Row 2: Select Menu Mode Sambutan
  const modeSelect = new StringSelectMenuBuilder()
    .setCustomId('welcome_sel_mode')
    .setPlaceholder('📐 Pilih Mode Tampilan Sambutan...')
    .addOptions([
      {
        label: 'Embed + GIF/Foto Modern (Rekomendasi)',
        description: 'Tampilan Discord Embed kaya warna dengan dukungan GIF Tenor & Foto',
        value: 'embed',
        emoji: '🌟',
        default: (serverConfig.welcomeMode || 'embed') === 'embed',
      },
      {
        label: 'Keduanya (Embed & Kartu Canvas)',
        description: 'Kirim Discord Embed modern sekaligus Kartu Gambar Canvas',
        value: 'both',
        emoji: '⚡',
        default: serverConfig.welcomeMode === 'both',
      },
      {
        label: 'Kartu Canvas Skia Saja',
        description: 'Hanya kirim lampiran gambar kartu sambutan kanvas klasik',
        value: 'card',
        emoji: '🖼️',
        default: serverConfig.welcomeMode === 'card',
      },
    ]);

  // Row 3: Action Buttons (Baris 1)
  const actionRow1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('welcome_btn_toggle')
      .setLabel(serverConfig.welcomeEnabled ? 'Nonaktifkan' : 'Aktifkan')
      .setStyle(serverConfig.welcomeEnabled ? ButtonStyle.Danger : ButtonStyle.Success)
      .setEmoji(serverConfig.welcomeEnabled ? '🔴' : '🟢'),
    new ButtonBuilder()
      .setCustomId('welcome_btn_modal_text')
      .setLabel('Edit Teks')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('📝'),
    new ButtonBuilder()
      .setCustomId('welcome_btn_modal_media')
      .setLabel('Pasang GIF/Foto')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🖼️'),
    new ButtonBuilder()
      .setCustomId('welcome_btn_modal_style')
      .setLabel('Warna & Gaya')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🎨'),
    new ButtonBuilder()
      .setCustomId('welcome_btn_test')
      .setLabel('Uji Coba')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🧪')
  );

  // Row 4: Action Buttons (Baris 2)
  const isServerIconThumb = serverConfig.welcomeThumbnail === 'server_icon';
  const isNoneThumb = serverConfig.welcomeThumbnail === 'none';
  const nextThumbLabel = isServerIconThumb
    ? 'Thumb: Tanpa Gambar'
    : isNoneThumb
    ? 'Thumb: Avatar Member'
    : 'Thumb: Ikon Server';

  const actionRow2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('welcome_btn_toggle_thumb')
      .setLabel(nextThumbLabel)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('📷'),
    new ButtonBuilder()
      .setCustomId('welcome_btn_toggle_dm')
      .setLabel(serverConfig.welcomeDmEnabled ? 'DM: Aktif' : 'DM: Nonaktif')
      .setStyle(serverConfig.welcomeDmEnabled ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('📬'),
    new ButtonBuilder()
      .setCustomId('welcome_btn_del_media')
      .setLabel('Hapus GIF/Foto')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🗑️')
      .setDisabled(!serverConfig.welcomeMediaUrl),
    new ButtonBuilder()
      .setCustomId('welcome_btn_reset')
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
  buildWelcomeDashboard,
  MODE_LABELS,
  THUMB_LABELS,
};
