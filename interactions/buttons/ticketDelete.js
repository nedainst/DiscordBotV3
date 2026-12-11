const { MessageFlags } = require('discord.js');
const { deleteTicket } = require('../../utils/ticketManager.js');

module.exports = {
  customId: 'btn_ticket_delete',

  async execute(interaction) {
    await interaction.reply({
      content: '🗑️ Saluran tiket ini akan dihapus secara permanen dalam 5 detik...',
    });

    deleteTicket(interaction.channelId);

    setTimeout(async () => {
      try {
        await interaction.channel.delete('Tiket bantuan ditutup dan dihapus.');
      } catch (err) {
        console.error('[DELETE TICKET ERROR]', err);
      }
    }, 5000);
  },
};
