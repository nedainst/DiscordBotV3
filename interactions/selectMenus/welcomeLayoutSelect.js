const { updateServerConfig } = require('../../config/database.js');
const { buildWelcomeDashboard } = require('../../utils/welcomeDashboard.js');

module.exports = {
  customId: 'welcome_sel_layout',
  async execute(interaction) {
    const selectedLayout = interaction.values[0];

    updateServerConfig(interaction.guildId, {
      welcomeLayout: selectedLayout,
    });

    const dashboard = buildWelcomeDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
