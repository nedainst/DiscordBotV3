const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildSecurityDashboard } = require('../../utils/securityDashboard.js');

module.exports = {
  customId: 'sec_btn_toggle_raid',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);
    const newValue = !serverConfig.antiRaid;

    updateServerConfig(interaction.guildId, { antiRaid: newValue });

    const dashboard = buildSecurityDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
