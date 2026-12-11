const {
  MessageFlags,
  EmbedBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getTicket, claimTicket } = require('../../utils/ticketManager.js');
const { getServerConfig } = require('../../config/database.js');
const config = require('../../config.json');

module.exports = {
  customId: 'btn_ticket_claim',

  async execute(interaction) {
    const ticket = getTicket(interaction.channelId);
    if (!ticket) {
      return interaction.reply({
        content: '⚠️ Saluran ini bukan saluran tiket yang terdaftar atau tiket sudah kedaluwarsa.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1. Cek apakah yang mengklaim adalah pembuat tiket sendiri
    if (ticket.userId && interaction.user.id === ticket.userId) {
      return interaction.reply({
        content: '❌ Anda tidak dapat mengklaim tiket Anda sendiri! Klaim tiket hanya diperuntukkan bagi tim Staff atau Moderator.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Cek apakah tiket sudah diklaim
    if (ticket.claimedBy) {
      return interaction.reply({
        content: `⚠️ Tiket ini sudah diklaim dan sedang ditangani oleh <@${ticket.claimedBy}>!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 3. Cek izin staff / moderator
    const serverConfig = getServerConfig(interaction.guildId);
    const hasAdminPerms =
      interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) ||
      interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);
    const hasStaffRole =
      serverConfig?.ticketStaffRole && interaction.member?.roles?.cache?.has(serverConfig.ticketStaffRole);

    if (serverConfig.ticketStaffRole && !hasStaffRole && !hasAdminPerms) {
      return interaction.reply({
        content: `❌ Hanya staff dengan role <@&${serverConfig.ticketStaffRole}> atau Admin yang berhak mengklaim tiket ini!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const res = await claimTicket(interaction.channelId, interaction.user);
    if (!res.success) {
      return interaction.reply({
        content: `❌ ${res.error}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // Perbarui tombol klaim pada pesan kontrol tiket agar nonaktif dan tambahkan tombol lepas klaim
    try {
      if (interaction.message && interaction.message.components?.length > 0) {
        const updatedRows = interaction.message.components.map((row) => {
          const newRow = ActionRowBuilder.from(row);
          const newComponents = [];
          for (const comp of newRow.components) {
            if (comp.data.custom_id === 'btn_ticket_claim') {
              newComponents.push(
                ButtonBuilder.from(comp)
                  .setDisabled(true)
                  .setLabel(`Diklaim oleh ${interaction.user.displayName || interaction.user.username}`)
                  .setStyle(ButtonStyle.Secondary)
                  .setEmoji('✅')
              );
              if (newRow.components.length < 5) {
                newComponents.push(
                  new ButtonBuilder()
                    .setCustomId('btn_ticket_unclaim')
                    .setLabel('Lepas Klaim')
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji('↩️')
                );
              }
            } else {
              newComponents.push(ButtonBuilder.from(comp));
            }
          }
          newRow.components = newComponents;
          return newRow;
        });

        await interaction.update({ components: updatedRows }).catch(() => {});
      } else {
        await interaction.deferUpdate().catch(() => {});
      }
    } catch (e) {
      console.warn('[TICKET CLAIM BUTTON EDIT WARN]', e.message);
      await interaction.deferUpdate().catch(() => {});
    }

    const claimEmbed = new EmbedBuilder()
      .setColor(config.colors.success)
      .setDescription(
        `📋 **Tiket Resmi Diklaim!**\nTiket ini sekarang ditangani langsung oleh ${interaction.user}. Mohon tunggu arahan atau bantuan selanjutnya.`
      )
      .setFooter({
        text: `Staff: ${interaction.user.tag}`,
        iconURL: interaction.user.displayAvatarURL({ dynamic: true }),
      })
      .setTimestamp();

    await interaction.channel.send({ embeds: [claimEmbed] }).catch(() => {});
  },
};
