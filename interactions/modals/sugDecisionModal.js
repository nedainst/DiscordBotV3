const { MessageFlags, EmbedBuilder } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const {
  getSuggestion,
  updateSuggestion,
  generateSuggestionEmbed,
  generateSuggestionButtons,
  generateStaffReviewEmbed,
  generateStaffReviewButtons,
  getGuildChannel,
  fetchChannelMessage,
} = require('../../utils/suggestionManager.js');

module.exports = {
  customId: 'sug_decision_modal',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const sugId = parts[1];

    const sug = getSuggestion(sugId);
    if (!sug) {
      return interaction.reply({
        content: '⚠️ Data saran tidak ditemukan atau telah dihapus.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const rawStatus = interaction.fields.getTextInputValue('decision_status').trim().toLowerCase();
    const note = interaction.fields.getTextInputValue('decision_note').trim();

    let statusKey = 'considered';
    let statusLabel = '🟡 Sedang Dipertimbangkan';
    let embedColor = '#F59E0B';

    const acceptKeywords = ['terima', 'setuju', 'accept', 'acc', 'approve', 'approved', 'yes', 'ya', 'ok', 'disetujui', 'diterima'];
    const rejectKeywords = ['tolak', 'reject', 'denied', 'deny', 'tidak', 'gagal', 'batal', 'no', 'ditolak'];
    const implementKeywords = ['implement', 'implementasi', 'rilis', 'selesai', 'done', 'release', 'terwujud'];
    const duplicateKeywords = ['duplikat', 'duplicate', 'sama', 'kembar'];

    if (implementKeywords.some((kw) => rawStatus.includes(kw))) {
      statusKey = 'implemented';
      statusLabel = '🚀 Selesai Diimplementasikan (Rilis)';
      embedColor = '#06B6D4';
    } else if (acceptKeywords.some((kw) => rawStatus.includes(kw))) {
      statusKey = 'accepted';
      statusLabel = '🟢 Disetujui & Diterima';
      embedColor = '#10B981';
    } else if (rejectKeywords.some((kw) => rawStatus.includes(kw))) {
      statusKey = 'rejected';
      statusLabel = '🔴 Ditolak';
      embedColor = '#EF4444';
    } else if (duplicateKeywords.some((kw) => rawStatus.includes(kw))) {
      statusKey = 'duplicate';
      statusLabel = '📑 Duplikat Ide Sebelumnya';
      embedColor = '#6B7280';
    }

    const updatedSug = updateSuggestion(sugId, {
      status: statusKey,
      moderatorNote: note,
      moderatorId: interaction.user.id,
      decidedAt: Date.now(),
    });

    // Hadiah apresiasi otomatis untuk pengusul jika saran Disetujui (+150 Koin) atau Dirilis (+300 Koin)
    let rewardNotice = '';
    if (updatedSug.authorId && (statusKey === 'accepted' || statusKey === 'implemented')) {
      const rewardFlag = statusKey === 'implemented' ? 'rewardedImplemented' : 'rewardedAccepted';
      if (!updatedSug[rewardFlag]) {
        const rewardCoins = statusKey === 'implemented' ? 300 : 150;
        const rewardXp = statusKey === 'implemented' ? 100 : 50;
        updateSuggestion(sugId, { [rewardFlag]: true });

        let paid = false;
        try {
          const economyService = require('../../utils/economyService.js');
          await economyService.modifyBalance({
            guildId: interaction.guildId,
            userId: updatedSug.authorId,
            amount: rewardCoins,
            type: 'SUGGESTION_REWARD',
            description: `Apresiasi Saran #${sugId} (${statusKey})`,
            idempotencyKey: `sug_${statusKey}_${interaction.guildId}_${sugId}`,
          });
          paid = true;
        } catch (_) {}

        if (!paid) {
          try {
            const { updateCoins } = require('../../utils/gameManager.js');
            updateCoins(interaction.guildId, updatedSug.authorId, rewardCoins, 'SUGGESTION_REWARD', `Apresiasi Saran #${sugId}`);
          } catch (_) {}
        }

        try {
          const { levelAchievementManager } = require('../../utils/levelAchievementManager.js');
          levelAchievementManager.awardXp({
            guildId: interaction.guildId,
            userId: updatedSug.authorId,
            amount: rewardXp,
            source: 'admin',
            cooldownMs: 0,
          }).catch(() => {});
        } catch (_) {}

        rewardNotice = `\n🎁 **Bonus Apresiasi Pengusul:** \`+${rewardCoins} Koin\` • \`+${rewardXp} XP\``;
      }
    }

    const serverConfig = getServerConfig(interaction.guildId);
    const upCount = (updatedSug.upvotes || []).length;
    const downCount = (updatedSug.downvotes || []).length;

    // 1. Update Embed & Buttons pada pesan saran publik
    if (sug.channelId && sug.messageId) {
      try {
        const channel = await getGuildChannel(interaction.guild, sug.channelId);
        if (channel) {
          const msg = await fetchChannelMessage(channel, sug.messageId);
          if (msg) {
            const embed = generateSuggestionEmbed(updatedSug, {
              viewerIsStaff: false,
              threshold: serverConfig.suggestionUpvoteThreshold || 5,
            });
            const components = generateSuggestionButtons(sugId, statusKey, upCount, downCount);
            await msg.edit({ embeds: [embed], components });
          }
        }
      } catch (err) {
        console.warn('[UPDATE DECISION EMBED WARN]', err.message);
      }
    }

    // 2. Kirim update ke Thread Diskusi Publik jika ada
    if (sug.threadId) {
      try {
        const thread = await getGuildChannel(interaction.guild, sug.threadId);
        if (thread) {
          await thread.send({
            embeds: [
              new EmbedBuilder()
                .setColor(embedColor)
                .setTitle(`📢 Update Staf: ${statusLabel}`)
                .setDescription(`Keputusan resmi dari <@${interaction.user.id}>:\n> ${note}${rewardNotice}`)
                .setTimestamp(),
            ],
          }).catch(() => {});
        }
      } catch (_) {}
    }

    // 3. Update juga Embed & Buttons pada saluran review staf jika ada
    if (sug.staffChannelId && sug.staffMessageId) {
      try {
        const staffChan = await getGuildChannel(interaction.guild, sug.staffChannelId);
        if (staffChan) {
          const staffMsg = await fetchChannelMessage(staffChan, sug.staffMessageId);
          if (staffMsg) {
            const staffEmbed = generateStaffReviewEmbed(updatedSug);
            const staffButtons = generateStaffReviewButtons(sugId, statusKey);
            await staffMsg.edit({ embeds: [staffEmbed], components: staffButtons });
          }
        }
      } catch (err) {
        console.warn('[UPDATE STAFF REVIEW EMBED WARN]', err.message);
      }
    }

    // 4. Kirim notifikasi DM ke author pengusul jika diizinkan di config
    if (serverConfig.suggestionNotifyAuthor !== false) {
      try {
        const author = await interaction.client.users.fetch(sug.authorId).catch(() => null);
        if (author) {
          const dmTitle =
            statusKey === 'implemented'
              ? '🚀 Ide Anda Telah Diimplementasikan / Dirilis!'
              : statusKey === 'accepted'
              ? '🎉 Usulan Anda Disetujui & Diterima!'
              : statusKey === 'rejected'
              ? '❌ Usulan Anda Belum Dapat Diterima'
              : statusKey === 'duplicate'
              ? '📑 Usulan Anda Ditandai Duplikat'
              : '📢 Pembaruan Status Usulan Anda';

          const dmEmbed = new EmbedBuilder()
            .setColor(embedColor)
            .setTitle(dmTitle)
            .setDescription(
              `Halo! Usulan/Kritik Anda mengenai **"${sug.title}"** di server **${interaction.guild.name}** kini berstatus **${statusLabel}**.\n\n` +
              `📝 **Catatan Moderator / Staf:**\n> ${note}`
            )
            .setFooter({ text: interaction.guild.name })
            .setTimestamp();

          await author.send({ embeds: [dmEmbed] }).catch(() => {});
        }
      } catch (err) {
        console.warn('[NOTIFY AUTHOR DM WARN]', err.message);
      }
    }

    return interaction.reply({
      content: `✅ Keputusan untuk Usulan **#${sugId}** berhasil diperbarui menjadi **${statusLabel}**!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
