const { updateServerConfig } = require('../../config/database.js');
const { buildTrapChannelDashboard } = require('../../utils/securityDashboard.js');

module.exports = {
  customId: 'sec_cfg_select_trap_channel',

  async execute(interaction) {
    const selectedChannelId = interaction.values[0];

    // Simpan channel trap ke database
    updateServerConfig(interaction.guildId, { trapChannel: selectedChannelId });

    const dashboard = buildTrapChannelDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
