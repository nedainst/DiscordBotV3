const { updateServerConfig } = require('../../config/database.js');
const { buildLogSetupDashboard } = require('../../utils/logDashboard.js');
const { CATEGORY_CHANNEL_MAP } = require('../../utils/logManager.js');

module.exports = {
  customId: 'log_btn_reset_active',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const category = parts[1] || 'general';

    if (category !== 'general') {
      const configKey = CATEGORY_CHANNEL_MAP[category];
      if (configKey) {
        updateServerConfig(interaction.guildId, { [configKey]: null });
      }
    }

    const dashboard = buildLogSetupDashboard(interaction.guildId, interaction.guild, category);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
