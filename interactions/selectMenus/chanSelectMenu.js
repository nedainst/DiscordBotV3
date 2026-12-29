const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { buildChannelDashboard } = require('../../utils/channelDashboard.js');
const { requireGuildPermission } = require('../../utils/shared/interactionGuards.js');

module.exports = {
  customId: 'chan_select_menu',

  async execute(interaction) {
    if (!(await requireGuildPermission(interaction, PermissionFlagsBits.ManageChannels, 'Manage Channels'))) return;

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
