const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { getPoll, closePoll, buildPollEmbed, buildPollButtons } = require('../../utils/pollManager.js');

module.exports = {
  customId: 'btn_poll_close',

  async execute(interaction) {
    const msg = interaction.message;
    const poll = getPoll(msg.id);

    // Izin: Pembuat Polling ATAU ManageGuild ATAU Administrator
    const isCreator = poll && poll.creatorId && poll.creatorId === interaction.user.id;
    const isStaff =
      interaction.member?.permissions?.has(PermissionFlagsBits.ManageGuild) ||
      interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);

    if (!isCreator && !isStaff) {
      return interaction.reply({
        content: '⛔ Anda tidak memiliki izin untuk menutup polling ini! Hanya pembuat polling atau Administrator/Staff yang dapat menutupnya.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (poll && poll.closed) {
      return interaction.reply({
        content: 'ℹ️ Polling ini sudah ditutup sebelumnya.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const updatedPoll = closePoll(msg.id, interaction.user.id);
    if (!updatedPoll) {
      return interaction.reply({
        content: '⚠️ Data polling tidak ditemukan atau gagal ditutup.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const embed = buildPollEmbed(updatedPoll);
    const components = buildPollButtons(updatedPoll);

    try {
      await interaction.update({ embeds: [embed], components });
      await interaction.followUp({
        content: `🔒 **Polling Resmi Ditutup!**\nPemungutan suara telah dihentikan oleh <@${interaction.user.id}> dan hasil akhir telah dikunci.`,
        flags: MessageFlags.Ephemeral,
      }).catch(() => {});
    } catch (err) {
      console.warn('[CLOSE POLL UPDATE ERROR]', err.message);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: '🔒 Polling berhasil ditutup.',
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      }
      try {
        await msg.edit({ embeds: [embed], components });
      } catch (_) {}
    }
  },
};
