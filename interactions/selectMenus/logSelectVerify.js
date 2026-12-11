const { updateServerConfig } = require('../../config/database.js');
const { buildLogSetupDashboard } = require('../../utils/logDashboard.js');

module.exports = {
  customId: 'log_sel_verify',

  async execute(interaction) {
    const selectedChannelId = interaction.values[0];

    updateServerConfig(interaction.guildId, { logVerifyChannel: selectedChannelId });

    const dashboard = buildLogSetupDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
