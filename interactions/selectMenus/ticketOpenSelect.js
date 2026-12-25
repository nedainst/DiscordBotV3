const { openTicketFlow } = require('../buttons/ticketOpenBtn.js');

module.exports = {
  customId: 'ticket_open_select',

  async execute(interaction) {
    const category = interaction.values?.[0] || 'general';
    return openTicketFlow(interaction, category);
  },
};
