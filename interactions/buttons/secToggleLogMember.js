const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildSecurityDashboard } = require('../../utils/securityDashboard.js');

module.exports = {
  customId: 'sec_btn_toggle_log_member',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);
    const currentCats = serverConfig.logCategories || {};
    const newValue = !currentCats.members;

    updateServerConfig(interaction.guildId, {
      logCategories: {
        ...currentCats,
        members: newValue,
      },
    });

    const dashboard = buildSecurityDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
