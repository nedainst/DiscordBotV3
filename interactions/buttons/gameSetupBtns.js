const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildGameDashboard } = require('../../utils/gameDashboard.js');

module.exports = {
  customId: ['game_cfg_toggle_enabled', 'game_cfg_clear_channels', 'game_cfg_refresh'],

  async execute(interaction) {
    const config = getServerConfig(interaction.guildId);

    if (interaction.customId === 'game_cfg_toggle_enabled') {
      const currentState = config.gameEnabled !== false;
      updateServerConfig(interaction.guildId, {
        gameEnabled: !currentState,
      });
    } else if (interaction.customId === 'game_cfg_clear_channels') {
      updateServerConfig(interaction.guildId, {
        gameChannels: [],
        gameOnlyInChannels: false,
      });
    }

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
