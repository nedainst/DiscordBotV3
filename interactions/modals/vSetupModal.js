const { updateServerConfig } = require('../../config/database.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');

module.exports = {
  customId: 'v_setup_modal',
  async execute(interaction) {
    const title = interaction.fields.getTextInputValue('txt_v_title');
    let desc = null;
    try {
      desc = interaction.fields.getTextInputValue('txt_v_desc');
    } catch (_) {}
    const footer = interaction.fields.getTextInputValue('txt_v_footer');
    const color = interaction.fields.getTextInputValue('txt_v_color');

    updateServerConfig(interaction.guildId, {
      voicePanelTitle: title || undefined,
      voicePanelDesc: desc || undefined,
      voicePanelFooter: footer || undefined,
      voicePanelColor: color || undefined,
    });

    const dashboard = buildVoiceDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
