const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');

module.exports = {
  customId: 'v_cfg_toggle_status',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);
    const newStatus = !serverConfig.tempVoiceEnabled;

    updateServerConfig(interaction.guildId, {
      tempVoiceEnabled: newStatus,
    });

    const dashboard = buildVoiceDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
