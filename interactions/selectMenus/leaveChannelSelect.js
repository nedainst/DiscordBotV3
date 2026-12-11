const { updateServerConfig } = require('../../config/database.js');
const { buildLeaveDashboard } = require('../../utils/leaveDashboard.js');

module.exports = {
  customId: 'leave_sel_channel',
  async execute(interaction) {
    const selectedChannelId = interaction.values[0];

    updateServerConfig(interaction.guildId, {
      leaveChannel: selectedChannelId,
      leaveEnabled: true,
    });

    const dashboard = buildLeaveDashboard(interaction.guildId, interaction.guild);

    const navRow = interaction.message?.components?.find(
      (row) => row.components[0]?.customId === 'setup_main_menu'
    );
    if (navRow && dashboard.components.length < 5) {
      dashboard.components.unshift(navRow);
    }

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
