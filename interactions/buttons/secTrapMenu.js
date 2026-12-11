const { buildTrapChannelDashboard } = require('../../utils/securityDashboard.js');

module.exports = {
  customId: 'sec_btn_trap_menu',

  async execute(interaction) {
    const dashboard = buildTrapChannelDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
