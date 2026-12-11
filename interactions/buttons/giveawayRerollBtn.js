const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');

module.exports = {
  customId: 'btn_giveaway_open_reroll',

  async execute(interaction) {
    const modal = new ModalBuilder()
      .setCustomId('giveaway_modal_reroll')
      .setTitle('🎲 Reroll Pemenang Giveaway');

    const messageIdInput = new TextInputBuilder()
      .setCustomId('giveaway_msg_id')
      .setLabel('ID Pesan Giveaway')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Tempelkan ID pesan embed giveaway di sini...')
      .setRequired(true)
      .setMaxLength(30);

    modal.addComponents(new ActionRowBuilder().addComponents(messageIdInput));

    return interaction.showModal(modal);
  },
};
