const { handleRequestAccessModal } = require('../../utils/restrictedGuard.js');

module.exports = {
  customId: 'restricted_modal_submit',

  async execute(interaction) {
    const parts = (interaction.customId || '').split('|');
    const commandName = parts[1] || 'perintah-admin';

    await handleRequestAccessModal(interaction, commandName);
  },
};
