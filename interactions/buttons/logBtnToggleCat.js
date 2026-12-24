const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildLogSetupDashboard } = require('../../utils/logDashboard.js');

module.exports = {
  customId: 'log_btn_toggle_cat',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const categoryName = parts[1] || 'messages';

    const serverConfig = getServerConfig(interaction.guildId);
    const currentCats = serverConfig.logCategories || {};

    const currentValue = categoryName === 'voice'
      ? Boolean(currentCats.voice)
      : currentCats[categoryName] !== false;
    const newValue = !currentValue;

    updateServerConfig(interaction.guildId, {
      logCategories: {
        ...currentCats,
        [categoryName]: newValue,
      },
    });

    const dashboard = buildLogSetupDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
