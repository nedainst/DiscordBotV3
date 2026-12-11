const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');

module.exports = {
  customId: 'report_flow_select_cat_ctx',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const targetUserId = parts[1];
    const category = interaction.values[0];

    const modal = new ModalBuilder()
      .setCustomId(`report_flow_modal_submit|${targetUserId}|${category}`)
      .setTitle(`🚨 Detail Laporan & Bukti`);

    const detailInput = new TextInputBuilder()
      .setCustomId('report_flow_details')
      .setLabel('Kronologi & Detail Kejadian')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Ceritakan kronologi kejadian secara detail...')
      .setRequired(true)
      .setMinLength(5)
      .setMaxLength(1000);

    const proofInput = new TextInputBuilder()
      .setCustomId('report_flow_proof')
      .setLabel('Bukti / Tautan Screenshot (Opsional)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Tempel tautan gambar atau pesan Discord sebagai bukti...')
      .setRequired(false)
      .setMaxLength(250);

    const additionalInput = new TextInputBuilder()
      .setCustomId('report_flow_additional')
      .setLabel('Catatan Tambahan (Opsional)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Info tambahan yang perlu diketahui moderator...')
      .setRequired(false)
      .setMaxLength(300);

    modal.addComponents(
      new ActionRowBuilder().addComponents(detailInput),
      new ActionRowBuilder().addComponents(proofInput),
      new ActionRowBuilder().addComponents(additionalInput)
    );

    // Buka modal secara langsung setelah user memilih kategori dari context menu flow
    return interaction.showModal(modal);
  },
};
