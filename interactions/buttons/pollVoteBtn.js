const { MessageFlags } = require('discord.js');
const { votePoll, buildPollEmbed, buildPollButtons } = require('../../utils/pollManager.js');

module.exports = {
  customId: 'btn_poll_vote',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const chosenOption = parts[1]; // 'A', 'B', 'C', 'D'
    const msg = interaction.message;

    const result = votePoll(msg, interaction.user.id, chosenOption);
    if (!result) {
      return interaction.reply({
        content: '⚠️ Data polling tidak dapat diproses. Silakan coba kembali.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (result.error === 'closed') {
      return interaction.reply({
        content: '🔒 Pemungutan suara telah resmi ditutup untuk polling ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (result.error === 'invalid_option') {
      return interaction.reply({
        content: '⚠️ Pilihan opsi tidak valid.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const { poll, action } = result;
    const embed = buildPollEmbed(poll);
    const components = buildPollButtons(poll);

    let feedbackText = '';
    const optText = poll.options[chosenOption] || `Opsi ${chosenOption}`;

    if (action === 'unvoted') {
      feedbackText = `🔄 Anda membatalkan pilihan Anda pada **Opsi ${chosenOption}: ${optText}**.`;
    } else if (action === 'switched') {
      feedbackText = `🔄 Pilihan Anda dialihkan ke **Opsi ${chosenOption}: ${optText}**!`;
    } else {
      feedbackText = `✅ Suara Anda untuk **Opsi ${chosenOption}: ${optText}** berhasil dicatat!`;
    }

    try {
      await interaction.update({ embeds: [embed], components });
      await interaction.followUp({ content: feedbackText, flags: MessageFlags.Ephemeral }).catch(() => {});
    } catch (err) {
      console.warn('[UPDATE POLL VOTE WARN]', err.message);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({ content: feedbackText, flags: MessageFlags.Ephemeral }).catch(() => {});
      } else {
        await interaction.followUp({ content: feedbackText, flags: MessageFlags.Ephemeral }).catch(() => {});
      }
      try {
        await msg.edit({ embeds: [embed], components });
      } catch (_) {}
    }
  },
};

