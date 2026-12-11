const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');

/**
 * Button handler: Lanjut ke modal detail report setelah user + category terpilih
 * Custom ID format: report_flow_btn_next|<userId>|<category>
 */
module.exports = {
  customId: 'report_flow_btn_next',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const targetUserId = parts[1];
    const selectedCategory = parts[2];

    if (!targetUserId || targetUserId === '_' || !selectedCategory || selectedCategory === '_') {
      return interaction.reply({
        content: '⚠️ Harap pilih **target member** dan **kategori pelanggaran** terlebih dahulu dari dropdown di atas!',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Buka modal untuk detail & bukti (hanya TextInput murni)
    const modal = new ModalBuilder()
      .setCustomId(`report_flow_modal_submit|${targetUserId}|${selectedCategory}`)
      .setTitle('📝 Detail Laporan & Bukti — Langkah 2');

    const detailInput = new TextInputBuilder()
      .setCustomId('report_flow_details')
      .setLabel('Kronologi & Detail Kejadian')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Ceritakan kronologi kejadian secara detail. Kapan terjadi, apa yang dilakukan pelaku, dampaknya...')
      .setRequired(true)
      .setMinLength(10)
      .setMaxLength(1500);

    const proofInput = new TextInputBuilder()
      .setCustomId('report_flow_proof')
      .setLabel('Bukti / Tautan Screenshot (Opsional)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Tempel tautan gambar atau pesan Discord sebagai bukti...')
      .setRequired(false)
      .setMaxLength(500);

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

    return interaction.showModal(modal);
  },
};
