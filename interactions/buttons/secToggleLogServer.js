const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildSecurityDashboard } = require('../../utils/securityDashboard.js');

module.exports = {
  customId: 'sec_btn_toggle_log_server',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);
    const currentCats = serverConfig.logCategories || {};
    const newValue = currentCats.server === false ? true : false;

    updateServerConfig(interaction.guildId, {
      logCategories: {
        ...currentCats,
        server: newValue,
      },
    });

    const dashboard = buildSecurityDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
