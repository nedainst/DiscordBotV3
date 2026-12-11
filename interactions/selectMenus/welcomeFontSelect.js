const { updateServerConfig } = require('../../config/database.js');
const { buildWelcomeDashboard } = require('../../utils/welcomeDashboard.js');

module.exports = {
  customId: 'welcome_sel_font',
  async execute(interaction) {
    const selectedFont = interaction.values[0];

    updateServerConfig(interaction.guildId, {
      welcomeFont: selectedFont,
    });

    const dashboard = buildWelcomeDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
