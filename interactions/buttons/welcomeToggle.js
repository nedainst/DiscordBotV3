const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildWelcomeDashboard } = require('../../utils/welcomeDashboard.js');

module.exports = {
  customId: 'welcome_btn_toggle',
  async execute(interaction) {
    const current = getServerConfig(interaction.guildId);
    const newStatus = !current.welcomeEnabled;

    updateServerConfig(interaction.guildId, { welcomeEnabled: newStatus });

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
