const { buildVerifyDashboard } = require('../../utils/verifyDashboard.js');

module.exports = {
  customId: 'verify_cfg_back_to_main',

  async execute(interaction) {
    const dashboard = buildVerifyDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
