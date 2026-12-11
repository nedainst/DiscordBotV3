const { MessageFlags } = require('discord.js');
const { generateTicketPanel } = require('../../utils/ticketDashboard.js');

module.exports = {
  customId: 'ticket_cfg_preview',

  async execute(interaction) {
    const { embed, components } = generateTicketPanel(interaction.guildId, interaction.guild);

    await interaction.reply({
      content: '👁️ **Pratinjau Panel Tiket** (Hanya tampil untuk Anda):',
      embeds: [embed],
      components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
