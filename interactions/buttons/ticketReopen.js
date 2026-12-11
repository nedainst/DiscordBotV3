const { MessageFlags, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { getTicket, reopenTicket } = require('../../utils/ticketManager.js');
const { getServerConfig } = require('../../config/database.js');
const config = require('../../config.json');

module.exports = {
  customId: 'btn_ticket_reopen',

  async execute(interaction) {
    const ticket = getTicket(interaction.channelId);
    if (!ticket) {
      return interaction.reply({
        content: '⚠️ Saluran ini bukan saluran tiket yang terdaftar atau tiket sudah kedaluwarsa.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (ticket.status !== 'closed') {
      return interaction.reply({
        content: '⚠️ Tiket ini masih berstatus terbuka.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Cek izin (Pembuat tiket, Staff Role, atau Admin)
    const serverConfig = getServerConfig(interaction.guildId);
    const isCreator = ticket.userId && interaction.user.id === ticket.userId;
    const hasAdminPerms =
      interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) ||
      interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);
    const hasStaffRole =
      serverConfig?.ticketStaffRole && interaction.member?.roles?.cache?.has(serverConfig.ticketStaffRole);

    if (!isCreator && !hasStaffRole && !hasAdminPerms) {
      return interaction.reply({
        content: '❌ Hanya pembuat tiket, tim Staff, atau Administrator yang dapat membuka kembali tiket ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const res = await reopenTicket(interaction.channel, interaction.user);
    if (!res.success) {
      return interaction.reply({
        content: `❌ ${res.error}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const reopenEmbed = new EmbedBuilder()
      .setColor(config.colors.success)
      .setTitle('🔓 Tiket Bantuan Dibuka Kembali')
      .setDescription(
        `Tiket ini telah dibuka kembali oleh ${interaction.user}.\n` +
        `Izin pengiriman pesan telah dipulihkan. Silakan lanjutkan obrolan atau lampirkan informasi tambahan yang dibutuhkan.`
      )
      .setFooter({ text: 'Status: Terbuka (Aktif)' })
      .setTimestamp();

    return interaction.reply({
      embeds: [reopenEmbed],
    });
  },
};
