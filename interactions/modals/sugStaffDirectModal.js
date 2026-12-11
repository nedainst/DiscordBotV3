const { EmbedBuilder, MessageFlags } = require('discord.js');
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
  getCategoryEmoji,
} = require('../../utils/suggestionManager.js');

module.exports = {
  customId: 'sug_staff_direct_modal',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const sugId = parts[1];
    const action = parts[2]; // 'accept', 'reject', 'consider', 'implement', 'duplicate'

    const sug = getSuggestion(sugId);
    if (!sug) {
      return interaction.reply({
        content: '⚠️ Data kritik / saran tidak ditemukan atau telah dihapus.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const rawNote = interaction.fields.getTextInputValue('staff_direct_note')?.trim();

    let statusKey = 'accepted';
    let statusLabel = '🟢 Disetujui & Diterima';
    let embedColor = '#10B981';
    let defaultNote = 'Diterima langsung oleh tim staf.';

    if (action === 'reject') {
      statusKey = 'rejected';
      statusLabel = '🔴 Ditolak';
      embedColor = '#EF4444';
      defaultNote = 'Ditolak oleh staf.';
    } else if (action === 'consider') {
      statusKey = 'considered';
      statusLabel = '🟡 Sedang Dipertimbangkan';
      embedColor = '#F59E0B';
      defaultNote = 'Sedang dikaji lebih lanjut oleh tim staf.';
    } else if (action === 'implement') {
      statusKey = 'implemented';
      statusLabel = '🚀 Selesai Diimplementasikan (Rilis)';
      embedColor = '#06B6D4';
      defaultNote = 'Fitur / saran ini telah selesai dirilis ke server.';
    } else if (action === 'duplicate') {
      statusKey = 'duplicate';
      statusLabel = '📑 Duplikat Ide Sebelumnya';
      embedColor = '#6B7280';
      defaultNote = 'Usulan ini ditandai sebagai duplikat dari saran sebelumnya.';
    }

    const finalNote = rawNote || defaultNote;

    const updatedSug = updateSuggestion(sugId, {
      status: statusKey,
      moderatorNote: finalNote,
      moderatorId: interaction.user.id,
    });

    const serverConfig = getServerConfig(interaction.guildId);

    // 1. Update pesan review di channel staff jika ada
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

    // 2. Jika usulan ini sudah pernah tayang di channel voting publik, update juga pesan publiknya
    if (sug.channelId && sug.messageId) {
      try {
        const publicChannel = await getGuildChannel(interaction.guild, sug.channelId);
        if (publicChannel) {
          const publicMsg = await fetchChannelMessage(publicChannel, sug.messageId);
          if (publicMsg) {
            const publicEmbed = generateSuggestionEmbed(updatedSug, {
              viewerIsStaff: false,
              threshold: serverConfig.suggestionUpvoteThreshold || 5,
            });
            const publicBtns = generateSuggestionButtons(
              sugId,
              statusKey,
              (updatedSug.upvotes || []).length,
              (updatedSug.downvotes || []).length
            );
            await publicMsg.edit({ embeds: [publicEmbed], components: publicBtns });
          }
        }
      } catch (err) {
        console.warn('[UPDATE PUBLIC SUGGESTION WARN]', err.message);
      }
    }

    // 3. Kirim notifikasi ke Thread Diskusi Publik jika ada
    if (sug.threadId) {
      try {
        const thread = await getGuildChannel(interaction.guild, sug.threadId);
        if (thread) {
          await thread.send({
            embeds: [
              new EmbedBuilder()
                .setColor(embedColor)
                .setTitle(`📢 Update Staf: ${statusLabel}`)
                .setDescription(`Keputusan resmi dari <@${interaction.user.id}>:\n> ${finalNote}`)
                .setTimestamp(),
            ],
          }).catch(() => {});
        }
      } catch (_) {}
    }

    // 4. Kirim notifikasi DM ke author pengusul jika diizinkan
    if (serverConfig.suggestionNotifyAuthor !== false) {
      try {
        const author = await interaction.client.users.fetch(sug.authorId).catch(() => null);
        if (author) {
          const dmTitle =
            action === 'implement'
              ? '🚀 Ide Anda Selesai Diimplementasikan!'
              : action === 'accept'
              ? '🎉 Usulan Anda Disetujui Staf!'
              : action === 'reject'
              ? '❌ Usulan Anda Belum Dapat Diterima'
              : action === 'duplicate'
              ? '📑 Usulan Anda Ditandai Duplikat'
              : '🟡 Usulan Anda Sedang Dipertimbangkan';

          const dmEmbed = new EmbedBuilder()
            .setColor(embedColor)
            .setTitle(dmTitle)
            .setDescription(
              `Halo! Usulan/Kritik Anda mengenai **"${sug.title}"** di server **${interaction.guild.name}** telah diperbarui menjadi **${statusLabel}**.\n\n` +
              `📝 **Catatan Staf:**\n> ${finalNote}`
            )
            .setFooter({ text: interaction.guild.name })
            .setTimestamp();

          await author.send({ embeds: [dmEmbed] }).catch(() => {});
        }
      } catch (err) {
        console.warn('[NOTIFY AUTHOR DM WARN]', err.message);
      }
    }

    // 5. Acknowledge modal interaction
    if (!interaction.replied && !interaction.deferred) {
      return interaction.reply({
        content: `✅ Keputusan untuk Usulan **#${sugId}** berhasil diperbarui menjadi **${statusLabel}**!\n📝 **Catatan:** \`${finalNote}\``,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
