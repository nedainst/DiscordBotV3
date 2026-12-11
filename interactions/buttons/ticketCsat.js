/**
 * CSAT Rating Button Handler
 * Menangani pemilihan bintang kepuasan (1-5) dan memunculkan modal kritik & saran tertulis.
 */

const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const { getTicket } = require('../../utils/ticketManager.js');

module.exports = {
  customId: [
    'btn_csat_1',
    'btn_csat_2',
    'btn_csat_3',
    'btn_csat_4',
    'btn_csat_5',
  ],

  async execute(interaction) {
    const ticket = getTicket(interaction.channelId);
    if (!ticket) {
      return interaction.reply({
        content: '⚠️ Data tiket ini tidak ditemukan atau sudah dibersihkan.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Hanya pembuat tiket yang berhak mengisi rating
    if (ticket.userId && interaction.user.id !== ticket.userId) {
      return interaction.reply({
        content: '⚠️ Hanya pembuat tiket yang dapat memberikan penilaian kepuasan layanan.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Ambil nilai bintang dari customId (1 - 5)
    const rating = parseInt(interaction.customId.replace('btn_csat_', ''), 10) || 5;

    // Tampilkan Modal formulir kritik & saran
    const modal = new ModalBuilder()
      .setCustomId(`modal_csat_feedback|${rating}`)
      .setTitle(`Survei Layanan: ${rating}/5 Bintang ⭐`);

    const feedbackInput = new TextInputBuilder()
      .setCustomId('csat_feedback_text')
      .setLabel('Kritik & Saran untuk Staf (Opsional)')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Tuliskan masukan atau pengalaman Anda selama dibantu oleh tim kami...')
      .setRequired(false)
      .setMaxLength(1000);

    modal.addComponents(new ActionRowBuilder().addComponents(feedbackInput));

    await interaction.showModal(modal);
  },
};
