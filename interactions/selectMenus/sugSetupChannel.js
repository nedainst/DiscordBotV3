const { updateServerConfig } = require('../../config/database.js');
const { buildSuggestionDashboard } = require('../../utils/suggestionDashboard.js');

module.exports = {
  customId: [
    'sug_cfg_select_form_channel',
    'sug_cfg_select_vote_channel',
    'sug_cfg_select_staff_channel',
    'sug_cfg_select_channel',
  ],

  async execute(interaction) {
    const selectedChannelId = interaction.values[0];
    const updates = {};

    if (interaction.customId === 'sug_cfg_select_form_channel') {
      updates.suggestionFormChannel = selectedChannelId;
    } else if (interaction.customId === 'sug_cfg_select_vote_channel') {
      updates.suggestionChannel = selectedChannelId;
    } else if (interaction.customId === 'sug_cfg_select_staff_channel') {
      updates.suggestionStaffChannel = selectedChannelId;
    } else if (interaction.customId === 'sug_cfg_select_channel') {
      updates.suggestionChannel = selectedChannelId;
      updates.suggestionFormChannel = selectedChannelId;
    }

    updateServerConfig(interaction.guildId, updates);

    const dashboard = buildSuggestionDashboard(interaction.guildId, interaction.guild);

    const navRow = interaction.message.components.find(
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
