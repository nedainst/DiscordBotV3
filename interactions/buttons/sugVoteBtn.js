const { MessageFlags } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const {
  getSuggestion,
  updateSuggestion,
  voteSuggestion,
  generateSuggestionEmbed,
  generateSuggestionButtons,
  getGuildChannel,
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

    const totalVotes = upCount + downCount;
    const pct = totalVotes > 0 ? Math.round((upCount / totalVotes) * 100) : 0;
    const net = upCount - downCount;
    const netStr = net > 0 ? `+${net}` : `${net}`;
    const summarySuffix = `\n📊 *Skor saat ini: \`${netStr}\` (${pct}% setuju dari ${totalVotes} pemilih)*`;

    let feedbackText = '';
    if (action === 'upvoted') {
      feedbackText = `👍 Anda memberikan dukungan (**Setuju**) untuk Saran #${sugId}!${summarySuffix}`;
    } else if (action === 'unvoted_up') {
      feedbackText = `🔄 Anda membatalkan dukungan Anda pada Saran #${sugId}.${summarySuffix}`;
    } else if (action === 'downvoted') {
      feedbackText = `👎 Anda memberikan suara (**Menolak**) untuk Saran #${sugId}.${summarySuffix}`;
    } else if (action === 'unvoted_down') {
      feedbackText = `🔄 Anda membatalkan penolakan Anda pada Saran #${sugId}.${summarySuffix}`;
    } else if (action === 'switched_to_up') {
      feedbackText = `🔄 Suara Anda diubah menjadi **Setuju** (Upvote)!${summarySuffix}`;
    } else if (action === 'switched_to_down') {
      feedbackText = `🔄 Suara Anda diubah menjadi **Menolak** (Downvote)!${summarySuffix}`;
    } else {
      feedbackText = `✅ Suara Anda berhasil dicatat!${summarySuffix}`;
    }

    const threshold = serverConfig.suggestionUpvoteThreshold || 5;
    const embed = generateSuggestionEmbed(updatedSug, {
      viewerIsStaff: false,
      threshold,
    });
    const components = generateSuggestionButtons(sugId, updatedSug.status, upCount, downCount);

    // Milestone Populer: Beri apresiasi +50 Koin & pengumuman di Thread saat pertama kali mencapai target
    if (threshold > 0 && upCount >= threshold && !updatedSug.popularNotified) {
      updateSuggestion(sugId, { popularNotified: true });
      if (updatedSug.authorId) {
        (async () => {
          let paid = false;
          try {
            const economyService = require('../../utils/economyService.js');
            await economyService.modifyBalance({
              guildId: interaction.guildId,
              userId: updatedSug.authorId,
              amount: 50,
              type: 'SUGGESTION_POPULAR',
              description: `Bonus Saran #${sugId} Mencapai Populer`,
              idempotencyKey: `sug_pop_${interaction.guildId}_${sugId}`,
            });
            paid = true;
          } catch (_) {}
          if (!paid) {
            try {
              const { updateCoins } = require('../../utils/gameManager.js');
              updateCoins(interaction.guildId, updatedSug.authorId, 50, 'SUGGESTION_POPULAR', `Bonus Saran #${sugId} Populer`);
            } catch (_) {}
          }
          if (updatedSug.threadId) {
            const thread = await getGuildChannel(interaction.guild, updatedSug.threadId);
            if (thread) {
              await thread.send({
                content: `🌟 **MILESTONE POPULER!** Saran **#${sugId}** berhasil mencapai **${upCount} dukungan**! Pengusul mendapatkan bonus apresiasi **+50 Koin** 🎉`,
              }).catch(() => {});
            }
          }
        })().catch(() => {});
      }
    }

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
