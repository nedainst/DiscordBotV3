const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { buildChannelDashboard } = require('../../utils/channelDashboard.js');

module.exports = {
  customId: 'chan_select_menu',

  async execute(interaction) {
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    const canManage = interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);

    if (!isOwner && !isAdmin && !canManage) {
      return interaction.reply({
        content: 'Anda membutuhkan izin **Manage Channels** atau **Administrator** untuk mengelola saluran.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const channelId = interaction.values[0];
    const targetChannel = interaction.guild.channels.cache.get(channelId);

    if (!targetChannel) {
      return interaction.reply({
        content: 'Saluran atau kategori yang dipilih tidak ditemukan di server ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const dashboard = buildChannelDashboard(interaction.guildId, interaction.guild, targetChannel, 'main');
    return interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
