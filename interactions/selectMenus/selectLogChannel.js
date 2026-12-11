const { updateServerConfig } = require('../../config/database.js');
const { buildSecurityDashboard } = require('../../utils/securityDashboard.js');

module.exports = {
  customId: 'sec_cfg_select_log_channel',

  async execute(interaction) {
    const selectedChannelId = interaction.values[0];

    // Simpan channel log ke database
    updateServerConfig(interaction.guildId, { logChannel: selectedChannelId });

    const dashboard = buildSecurityDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
