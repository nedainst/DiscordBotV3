const { updateServerConfig } = require('../../config/database.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');

module.exports = {
  customId: 'v_cfg_select_hub',

  async execute(interaction) {
    const hubId = interaction.values[0];

    updateServerConfig(interaction.guildId, {
      tempVoiceMasterChannel: hubId,
      tempVoiceEnabled: true,
    });

    const dashboard = buildVoiceDashboard(interaction.guildId, interaction.guild);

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
