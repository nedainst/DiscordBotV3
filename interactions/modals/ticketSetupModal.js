const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildTicketDashboard, generateTicketPanel } = require('../../utils/ticketDashboard.js');

module.exports = {
  customId: 'ticket_setup_modal',

  async execute(interaction) {
    const title = interaction.fields.getTextInputValue('txt_ticket_title').trim();
    const desc = interaction.fields.getTextInputValue('txt_ticket_desc').trim();
    const footer = interaction.fields.getTextInputValue('txt_ticket_footer')?.trim() || null;
    let color = interaction.fields.getTextInputValue('txt_ticket_color')?.trim() || '#5865F2';

    if (color && !color.startsWith('#')) {
      color = '#' + color;
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
      color = '#5865F2';
    }

    const updates = {
      ticketTitle: title || '📩 Pusat Layanan & Tiket Bantuan Server',
      ticketDesc: desc,
      ticketFooter: footer || `${interaction.guild.name} • Sistem Tiket Terpadu`,
      ticketColor: color,
    };

    updateServerConfig(interaction.guildId, updates);

    const currentConfig = getServerConfig(interaction.guildId);

    // Jika panel sudah pernah dipasang di channel, otomatis perbarui pesan live tersebut
    if (currentConfig.ticketPanelChannel && currentConfig.ticketMessageId) {
      try {
        const liveChannel = interaction.guild.channels.cache.get(currentConfig.ticketPanelChannel);
        if (liveChannel) {
          const liveMsg = await liveChannel.messages.fetch(currentConfig.ticketMessageId).catch(() => null);
          if (liveMsg) {
            const { embed, components } = generateTicketPanel(interaction.guildId, interaction.guild);
            await liveMsg.edit({ embeds: [embed], components }).catch(() => {});
          }
        }
      } catch (err) {
        console.warn('[TICKET MODAL LIVE UPDATE WARN]', err.message);
      }
    }

    const dashboard = buildTicketDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
