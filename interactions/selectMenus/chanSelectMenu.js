const { PermissionFlagsBits } = require('discord.js');
const { buildChannelDashboard } = require('../../utils/channelDashboard.js');

module.exports = {
  customId: 'chan_select_menu',

  async execute(interaction) {
    // 1. Validasi Keamanan Eksekutor: Wajib memiliki ManageChannels atau Administrator
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    const canManage = interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);

    if (!isOwner && !isAdmin && !canManage) {
      return interaction.reply({
        content: '⛔ **Akses Ditolak:** Anda tidak memiliki izin **Manage Channels** atau **Administrator** untuk mengelola saluran ini!',
        ephemeral: true,
      });
    }

    const channelId = interaction.values[0];
    const targetChannel = interaction.guild.channels.cache.get(channelId);

    if (!targetChannel) {
      return interaction.reply({
        content: '⚠️ Saluran atau kategori yang dipilih tidak ditemukan di server ini.',
        ephemeral: true,
      });
    }

    const dashboard = buildChannelDashboard(
      interaction.guildId,
      interaction.guild,
      targetChannel,
      'main'
    );

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
