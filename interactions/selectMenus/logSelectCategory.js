const { buildLogSetupDashboard } = require('../../utils/logDashboard.js');

module.exports = {
  customId: 'log_sel_category',

  async execute(interaction) {
    const selectedCategory = interaction.values[0] || 'general';
    const dashboard = buildLogSetupDashboard(interaction.guildId, interaction.guild, selectedCategory);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
