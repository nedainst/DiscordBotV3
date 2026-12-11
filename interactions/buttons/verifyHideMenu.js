const { buildHideChannelsDashboard } = require('../../utils/verifyDashboard.js');

module.exports = {
  customId: 'verify_cfg_hide_menu',

  async execute(interaction) {
    const dashboard = buildHideChannelsDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
