const { updateServerConfig } = require('../../config/database.js');
const { buildLogSetupDashboard } = require('../../utils/logDashboard.js');
const { CATEGORY_CHANNEL_MAP } = require('../../utils/logManager.js');

module.exports = {
  customId: 'log_sel_channel',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const category = parts[1] || 'general';
    const selectedChannelId = interaction.values[0];

    const configKey = CATEGORY_CHANNEL_MAP[category] || 'logChannel';
    updateServerConfig(interaction.guildId, { [configKey]: selectedChannelId });

    const dashboard = buildLogSetupDashboard(interaction.guildId, interaction.guild, category);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
