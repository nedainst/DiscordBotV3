const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildSecurityDashboard } = require('../../utils/securityDashboard.js');

module.exports = {
  customId: 'sec_btn_toggle_log_voice',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);
    const currentCats = serverConfig.logCategories || {};
    const newValue = !currentCats.voice;

    updateServerConfig(interaction.guildId, {
      logCategories: {
        ...currentCats,
        voice: newValue,
      },
    });

    const dashboard = buildSecurityDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
