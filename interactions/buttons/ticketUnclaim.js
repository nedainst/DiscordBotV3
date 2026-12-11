const {
  MessageFlags,
  EmbedBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getTicket, unclaimTicket } = require('../../utils/ticketManager.js');
const { getServerConfig } = require('../../config/database.js');
const config = require('../../config.json');

module.exports = {
  customId: 'btn_ticket_unclaim',

  async execute(interaction) {
    const ticket = getTicket(interaction.channelId);
    if (!ticket) {
      return interaction.reply({
        content: '⚠️ Saluran ini bukan saluran tiket yang terdaftar atau tiket sudah kedaluwarsa.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!ticket.claimedBy) {
      return interaction.reply({
        content: '⚠️ Tiket ini belum diklaim oleh siapa pun.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const serverConfig = getServerConfig(interaction.guildId);
    const hasAdminPerms =
      interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) ||
      interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);

    const isClaimant = ticket.claimedBy === interaction.user.id;

    if (!isClaimant && !hasAdminPerms) {
      return interaction.reply({
        content: '❌ Hanya staff yang mengklaim tiket ini atau Administrator yang berhak melepas klaim!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const res = await unclaimTicket(interaction.channelId, interaction.user, hasAdminPerms);
    if (!res.success) {
      return interaction.reply({
        content: `❌ ${res.error}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // Perbarui tombol pada pesan kontrol tiket jika ada
    try {
      if (interaction.message && interaction.message.components?.length > 0) {
        const updatedRows = interaction.message.components.map((row) => {
          const newRow = ActionRowBuilder.from(row);
          // Filter out unclaim button if present, and restore claim button
          newRow.components = newRow.components
            .filter((comp) => comp.data.custom_id !== 'btn_ticket_unclaim')
            .map((comp) => {
              if (comp.data.custom_id === 'btn_ticket_claim') {
                return ButtonBuilder.from(comp)
                  .setDisabled(false)
                  .setLabel('Klaim Tiket')
                  .setStyle(ButtonStyle.Primary)
                  .setEmoji('📋');
              }
              return ButtonBuilder.from(comp);
            });
          return newRow;
        });

        await interaction.update({ components: updatedRows }).catch(() => {});
      } else {
        await interaction.deferUpdate().catch(() => {});
      }
    } catch (_) {
      await interaction.deferUpdate().catch(() => {});
    }

    const unclaimEmbed = new EmbedBuilder()
      .setColor(config.colors.warning || '#f59e0b')
      .setDescription(
        `🔄 **Klaim Tiket Dilepas!**\nTiket ini telah dikembalikan ke antrean umum oleh ${interaction.user}. Staff lain kini dapat mengklaim tiket ini.`
      )
      .setTimestamp();

    await interaction.channel.send({ embeds: [unclaimEmbed] }).catch(() => {});
  },
};
