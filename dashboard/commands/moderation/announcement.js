const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  MessageFlags,
} = require('discord.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('announcement')
    .setDescription('Panel Pembuat Pengumuman Resmi & Polling Komunitas Interaktif')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    const embed = new EmbedBuilder()
      .setColor(config.colors.primary)
      .setTitle('📢 Studio Pembuat Pengumuman & Polling Server')
      .setDescription(
        `Selamat datang di panel pembuat siaran resmi **${interaction.guild.name}**!\n\n` +
        `• **Langkah 1:** Pilih saluran target siaran pada menu dropdown di bawah.\n` +
        `• **Langkah 2:** Klik tombol **Buat Pengumuman** untuk membuka **formulir modal** judul, teks, gambar banner, dan mention.\n` +
        `• **Atau:** Klik tombol **Buat Polling** untuk membuka formulir jajak pendapat interaktif bagi komunitas.\n\n` +
        `> 💡 *Pengumuman akan dikirim dengan format kartu embed profesional langsung oleh bot.*`
      )
      .setThumbnail(interaction.guild.iconURL({ dynamic: true }))
      .setFooter({ text: 'Studio Pengumuman & Siaran Terpadu' })
      .setTimestamp();

    // Dropdown pilih target saluran
    const rowChannel = new ActionRowBuilder().addComponents(
      new ChannelSelectMenuBuilder()
        .setCustomId('ann_sel_channel')
        .setPlaceholder('📍 Pilih saluran tujuan pengumuman/polling...')
        .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setMaxValues(1)
    );

    // Tombol Tindakan
    const rowBtns = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`btn_ann_open_create|${interaction.channelId}`)
        .setLabel('Buat Pengumuman')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('📢'),
      new ButtonBuilder()
        .setCustomId(`btn_ann_open_poll|${interaction.channelId}`)
        .setLabel('Buat Polling Interaktif')
        .setStyle(ButtonStyle.Success)
        .setEmoji('📊')
    );

    return interaction.reply({
      embeds: [embed],
      components: [rowChannel, rowBtns],
      flags: MessageFlags.Ephemeral,
    });
  },
};
