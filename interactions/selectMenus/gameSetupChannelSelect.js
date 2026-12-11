const { updateServerConfig } = require('../../config/database.js');
const { buildGameDashboard } = require('../../utils/gameDashboard.js');

module.exports = {
  customId: 'game_cfg_select_channels',

  async execute(interaction) {
    const selectedChannels = interaction.values || [];

    updateServerConfig(interaction.guildId, {
      gameChannels: selectedChannels,
      gameOnlyInChannels: selectedChannels.length > 0,
    });

    const dashboard = buildGameDashboard(interaction.guildId, interaction.guild);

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
