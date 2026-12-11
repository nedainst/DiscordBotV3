const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');

module.exports = {
  customId: 'report_flow_msg_cat_ctx',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const targetMessageId = parts[1];
    const category = interaction.values[0];

    const modal = new ModalBuilder()
      .setCustomId(`report_msg_modal_submit|${targetMessageId}|${category}`)
      .setTitle(`🚨 Detail Laporan Pesan`);

    const reasonInput = new TextInputBuilder()
      .setCustomId('reportReason')
      .setLabel('Alasan Melaporkan Pesan Ini')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Jelaskan mengapa pesan ini melanggar aturan server...')
      .setRequired(true)
      .setMinLength(5)
      .setMaxLength(500);

    modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));

    // Buka modal secara langsung setelah user memilih kategori dari context menu flow
    return interaction.showModal(modal);
  },
};
