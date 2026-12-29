const { updateServerConfig } = require('../../config/database.js');
const { buildChatDropDashboard } = require('../../utils/chatDropDashboard.js');

module.exports = {
  customId: 'chatdrop_select_channels',

  async execute(interaction) {
    const selectedChannels = interaction.values || [];
    updateServerConfig(interaction.guildId, {
      chatDropChannels: selectedChannels,
      chatDropEnabled: true,
    });

    const dash = buildChatDropDashboard(
      interaction.guildId,
      interaction.guild,
      `${selectedChannels.length} saluran target Chat Drop disimpan dan event diaktifkan.`
    );
    return interaction.update({
      embeds: [dash.embed],
      components: dash.components,
    });
  },
};
