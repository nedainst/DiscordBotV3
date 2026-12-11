const { updateServerConfig } = require('../../config/database.js');
const { buildHideChannelsDashboard } = require('../../utils/verifyDashboard.js');

module.exports = {
  customId: 'verify_cfg_select_exempt_channels',

  async execute(interaction) {
    const selectedChannels = interaction.values; // Array of channel IDs

    // Simpan daftar channel pengecualian ke database
    updateServerConfig(interaction.guildId, { exemptChannels: selectedChannels });

    const dashboard = buildHideChannelsDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
