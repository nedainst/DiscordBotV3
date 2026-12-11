const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildLeaveDashboard } = require('../../utils/leaveDashboard.js');

module.exports = {
  customId: 'leave_btn_toggle',
  async execute(interaction) {
    const current = getServerConfig(interaction.guildId);
    const newStatus = !current.leaveEnabled;

    updateServerConfig(interaction.guildId, { leaveEnabled: newStatus });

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
