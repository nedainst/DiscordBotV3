const { updateServerConfig } = require('../../config/database.js');
const { buildTrapChannelDashboard } = require('../../utils/securityDashboard.js');

module.exports = {
  customId: 'sec_cfg_select_trap_whitelist',

  async execute(interaction) {
    const selectedRoles = Array.isArray(interaction.values) ? interaction.values : [];
    updateServerConfig(interaction.guildId, { trapWhitelistRoles: selectedRoles });

    const dashboard = buildTrapChannelDashboard(interaction.guildId, interaction.guild);
    return interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
