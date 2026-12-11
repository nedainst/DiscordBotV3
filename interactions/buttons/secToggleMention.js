const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildSecurityDashboard } = require('../../utils/securityDashboard.js');

module.exports = {
  customId: 'sec_btn_toggle_mention',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);
    const newValue = !serverConfig.antiMassMention;

    updateServerConfig(interaction.guildId, { antiMassMention: newValue });

    const dashboard = buildSecurityDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
