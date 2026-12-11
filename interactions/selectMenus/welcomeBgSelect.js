const { updateServerConfig } = require('../../config/database.js');
const { buildWelcomeDashboard } = require('../../utils/welcomeDashboard.js');

module.exports = {
  customId: 'welcome_sel_bg',
  async execute(interaction) {
    const selectedBg = interaction.values[0];

    updateServerConfig(interaction.guildId, {
      welcomeBgPreset: selectedBg,
    });

    const dashboard = buildWelcomeDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
