const { updateServerConfig } = require('../../config/database.js');
const { buildLeaveDashboard } = require('../../utils/leaveDashboard.js');

module.exports = {
  customId: 'leave_sel_font',
  async execute(interaction) {
    const selectedFont = interaction.values[0];

    updateServerConfig(interaction.guildId, {
      leaveFont: selectedFont,
    });

    const dashboard = buildLeaveDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
