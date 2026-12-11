const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  ChannelType,
} = require('discord.js');
const { buildCategoryDashboard, buildChannelOverviewDashboard } = require('../../utils/channelDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('manage-category')
    .setDescription('Buka panel kontrol interaktif untuk mengelola kategori (kunci massal, sembunyikan, sinkronkan)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption((opt) =>
      opt
        .setName('kategori')
        .setDescription('Kategori yang ingin dikelola (biarkan kosong untuk melihat ringkasan kategori server)')
        .addChannelTypes(ChannelType.GuildCategory)
        .setRequired(false)
    ),

  async execute(interaction) {
    // Validasi Izin Eksekutor
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    const canManage = interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);

    if (!isOwner && !isAdmin && !canManage) {
      return interaction.reply({
        content: '⛔ **Akses Ditolak:** Anda membutuhkan izin **Manage Channels** atau **Administrator** untuk mengelola kategori ini!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const targetCategory = interaction.options.getChannel('kategori');

    if (!targetCategory) {
      const overview = buildChannelOverviewDashboard(interaction.guild);
      return interaction.reply({
        embeds: [overview.embed],
        components: overview.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    const dashboard = buildCategoryDashboard(
      interaction.guildId,
      interaction.guild,
      targetCategory,
      'main'
    );

    return interaction.reply({
      embeds: [dashboard.embed],
      components: dashboard.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
