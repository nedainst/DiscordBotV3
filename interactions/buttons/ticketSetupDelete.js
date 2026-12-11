const { MessageFlags } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildTicketDashboard } = require('../../utils/ticketDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'ticket_cfg_delete',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    if (serverConfig.ticketPanelChannel && serverConfig.ticketMessageId) {
      try {
        const channel = interaction.guild.channels.cache.get(serverConfig.ticketPanelChannel);
        if (channel) {
          const msg = await channel.messages.fetch(serverConfig.ticketMessageId).catch(() => null);
          if (msg) await msg.delete().catch(() => {});
        }
      } catch (err) {
        console.warn('[DELETE TICKET PANEL WARN]', err.message);
      }
    }

    updateServerConfig(interaction.guildId, { ticketMessageId: null });

    const dashboard = buildTicketDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });

    await interaction.followUp({
      embeds: [
        BotEmbed.info(
          'Panel Dihapus',
          'Pesan panel tiket di saluran tujuan telah berhasil dihapus dan dinonaktifkan.'
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
