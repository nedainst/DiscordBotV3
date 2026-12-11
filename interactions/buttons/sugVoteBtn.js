const { MessageFlags } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const {
  getSuggestion,
  voteSuggestion,
  generateSuggestionEmbed,
  generateSuggestionButtons,
} = require('../../utils/suggestionManager.js');

module.exports = {
  customId: 'btn_sug_vote',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const sugId = parts[1];
    const voteType = parts[2]; // 'up' or 'down'

    const serverConfig = getServerConfig(interaction.guildId);

    const voteResult = voteSuggestion(sugId, interaction.user.id, voteType, {
      preventSelfVote: Boolean(serverConfig.suggestionPreventSelfVote),
    });

    if (!voteResult) {
      return interaction.reply({
        content: '⚠️ Data saran ini tidak ditemukan atau telah dihapus oleh staf.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (voteResult.error === 'closed') {
      return interaction.reply({
        content: `🔒 Pemungutan suara telah resmi ditutup karena usulan ini sudah berstatus **${voteResult.status.toUpperCase()}**.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (voteResult.error === 'review') {
      return interaction.reply({
        content: '⏳ Usulan ini masih dalam antrean tinjauan staf dan belum dibuka untuk pemungutan suara umum.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (voteResult.error === 'self_vote') {
      return interaction.reply({
        content: '⛔ Server ini membatasi pembuat usulan untuk memilih (vote) pada ide miliknya sendiri.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const updatedSug = voteResult;
    const upCount = (updatedSug.upvotes || []).length;
    const downCount = (updatedSug.downvotes || []).length;
    const action = updatedSug._lastAction;

    let feedbackText = '';
    if (action === 'upvoted') {
      feedbackText = '👍 Anda memberikan dukungan (**Setuju**) untuk usulan ini!';
    } else if (action === 'unvoted_up') {
      feedbackText = '🔄 Anda membatalkan dukungan Anda pada usulan ini.';
    } else if (action === 'downvoted') {
      feedbackText = '👎 Anda memberikan suara (**Menolak**) untuk usulan ini.';
    } else if (action === 'unvoted_down') {
      feedbackText = '🔄 Anda membatalkan penolakan Anda pada usulan ini.';
    } else if (action === 'switched_to_up') {
      feedbackText = '🔄 Suara Anda diubah menjadi **Setuju** (Upvote)!';
    } else if (action === 'switched_to_down') {
      feedbackText = '🔄 Suara Anda diubah menjadi **Menolak** (Downvote)!';
    } else {
      feedbackText = '✅ Suara Anda berhasil dicatat!';
    }

    const embed = generateSuggestionEmbed(updatedSug, {
      viewerIsStaff: false,
      threshold: serverConfig.suggestionUpvoteThreshold || 5,
    });
    const components = generateSuggestionButtons(sugId, updatedSug.status, upCount, downCount);

    try {
      await interaction.update({ embeds: [embed], components });
      await interaction.followUp({ content: feedbackText, flags: MessageFlags.Ephemeral }).catch(() => {});
    } catch (err) {
      console.warn('[UPDATE SUGGESTION VOTE WARN]', err.message);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({ content: feedbackText, flags: MessageFlags.Ephemeral }).catch(() => {});
      } else {
        await interaction.followUp({ content: feedbackText, flags: MessageFlags.Ephemeral }).catch(() => {});
      }
      try {
        await interaction.message.edit({ embeds: [embed], components });
      } catch (_) {}
    }
  },
};
