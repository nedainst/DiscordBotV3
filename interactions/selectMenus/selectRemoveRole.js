const { updateServerConfig } = require('../../config/database.js');
const { buildVerifyDashboard } = require('../../utils/verifyDashboard.js');

module.exports = {
  customId: 'verify_cfg_select_remove_role',

  async execute(interaction) {
    const selectedRoleId = interaction.values?.[0] || null;

    // Simpan role unverified yang akan dicabut ke database
    updateServerConfig(interaction.guildId, { verifyRemoveRole: selectedRoleId });

    const dashboard = buildVerifyDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
