const { claimDrop } = require('../../utils/chatDropManager.js');

module.exports = {
  customId: 'chat_drop_claim',

  async execute(interaction) {
    const [, dropId] = interaction.customId.split('|');
    await claimDrop(dropId, interaction);
  },
};
