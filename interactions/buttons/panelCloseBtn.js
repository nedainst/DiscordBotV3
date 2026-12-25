const { clearUserActivePanel } = require('../../core/ephemeralManager.js');

module.exports = {
  customId: 'panel_btn_close',

  async execute(interaction) {
    clearUserActivePanel(interaction.user.id);
    try {
      await interaction.deferUpdate();
      await interaction.deleteReply();
    } catch (_) {
      await interaction.update({
        content: '✅ Panel ditutup.',
        embeds: [],
        components: [],
      }).catch(() => {});
    }
  },
};
