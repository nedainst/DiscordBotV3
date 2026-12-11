const { buildLogSetupDashboard } = require('../../utils/logDashboard.js');

module.exports = {
  customId: 'log_btn_refresh',

  async execute(interaction) {
    const dashboard = buildLogSetupDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
