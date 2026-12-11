const { updateServerConfig } = require('../../config/database.js');
const { buildVerifyDashboard } = require('../../utils/verifyDashboard.js');

module.exports = {
  customId: 'verify_cfg_select_channel',

  async execute(interaction) {
    const selectedChannelId = interaction.values[0];

    // Simpan channel verifikasi ke database
    updateServerConfig(interaction.guildId, { verifyChannel: selectedChannelId });

    const dashboard = buildVerifyDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
