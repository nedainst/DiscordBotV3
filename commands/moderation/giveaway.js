const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Panel Kontrol & Pembuat Undian Berhadiah (Giveaway) Interaktif')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false),

  async execute(interaction) {
    const embed = new EmbedBuilder()
      .setColor(config.colors.accent || config.colors.primary || '#5865F2')
      .setTitle('🎉 Panel Kontrol Undian Berhadiah (Giveaway)')
      .setDescription(
        `Kelola acara giveaway server Anda dengan mudah dan otomatis!\n\n` +
        `• **Buat Giveaway Baru:** Klik tombol di bawah untuk membuka **formulir modal** pengaturan hadiah, durasi, dan kuota pemenang.\n` +
        `• **Reroll Pemenang:** Memilih ulang pemenang secara acak jika pemenang sebelumnya tidak memenuhi syarat.\n\n` +
        `> 🎁 *Bot akan otomatis menghitung mundur waktu, mengumpulkan peserta secara interaktif, dan memilih pemenang secara acak ketika waktu habis.*`
      )
      .setThumbnail(interaction.guild.iconURL({ dynamic: true }))
      .setFooter({ text: 'Sistem Giveaway Interaktif' })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('btn_giveaway_open_flow')
        .setLabel('Mulai Giveaway Baru')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🎉'),
      new ButtonBuilder()
        .setCustomId('btn_giveaway_open_reroll')
        .setLabel('Reroll Pemenang')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('🎲')
    );

    return interaction.reply({
      embeds: [embed],
      components: [row],
      flags: MessageFlags.Ephemeral,
    });
  },
};
