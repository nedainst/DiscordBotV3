const { updateServerConfig } = require('../../config/database.js');
const { buildWelcomeDashboard } = require('../../utils/welcomeDashboard.js');

module.exports = {
  customId: 'welcome_sel_mode',
  async execute(interaction) {
    const selectedMode = interaction.values[0];

    updateServerConfig(interaction.guildId, {
      welcomeMode: selectedMode,
    });

    const dashboard = buildWelcomeDashboard(interaction.guildId, interaction.guild);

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
