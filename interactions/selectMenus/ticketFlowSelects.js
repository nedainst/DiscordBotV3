const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');

module.exports = {
  customId: ['ticket_flow_report_user'],

  async execute(interaction) {
    const customId = interaction.customId;

    if (customId === 'ticket_flow_report_user') {
      const targetUserId = interaction.values[0];

      const modal = new ModalBuilder()
        .setCustomId(`ticket_create_modal|report|${targetUserId}`)
        .setTitle('🚨 Detail Laporan Pelanggaran');

      const subjectInput = new TextInputBuilder()
        .setCustomId('ticket_subject')
        .setLabel('Subjek / Jenis Pelanggaran')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: Spamming / Toxicity / Scamming')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(100);

      const descInput = new TextInputBuilder()
        .setCustomId('ticket_description')
        .setLabel('Kronologi & Bukti')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Ceritakan kronologi lengkap kejadian, jam berapa, dan cantumkan link bukti gambar jika ada...')
        .setRequired(true)
        .setMinLength(10)
        .setMaxLength(1000);

      modal.addComponents(
        new ActionRowBuilder().addComponents(subjectInput),
        new ActionRowBuilder().addComponents(descInput)
      );

      return interaction.showModal(modal);
    }
  },
};
