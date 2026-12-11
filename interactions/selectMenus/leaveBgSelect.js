const { updateServerConfig } = require('../../config/database.js');
const { buildLeaveDashboard } = require('../../utils/leaveDashboard.js');

module.exports = {
  customId: 'leave_sel_bg',
  async execute(interaction) {
    const selectedBg = interaction.values[0];

    updateServerConfig(interaction.guildId, {
      leaveBgPreset: selectedBg,
    });

    const dashboard = buildLeaveDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
