const { updateServerConfig } = require('../../config/database.js');
const { buildTicketDashboard } = require('../../utils/ticketDashboard.js');

module.exports = {
  customId: 'ticket_cfg_select_role',

  async execute(interaction) {
    const selectedRoleId = interaction.values[0];

    updateServerConfig(interaction.guildId, {
      ticketStaffRole: selectedRoleId,
    });

    const dashboard = buildTicketDashboard(interaction.guildId, interaction.guild);

    const navRow = interaction.message?.components?.find(
      (row) => row.components[0]?.customId === 'setup_main_menu'
    );
    if (navRow && dashboard.components.length < 5) {
      dashboard.components.unshift(navRow);
    }

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
