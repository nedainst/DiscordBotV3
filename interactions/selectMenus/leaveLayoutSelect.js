const { updateServerConfig } = require('../../config/database.js');
const { buildLeaveDashboard } = require('../../utils/leaveDashboard.js');

module.exports = {
  customId: 'leave_sel_layout',
  async execute(interaction) {
    const selectedLayout = interaction.values[0];

    updateServerConfig(interaction.guildId, {
      leaveLayout: selectedLayout,
    });

    const dashboard = buildLeaveDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
