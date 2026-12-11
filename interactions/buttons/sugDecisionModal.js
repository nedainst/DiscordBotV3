const { MessageFlags, EmbedBuilder } = require('discord.js');
const {
  getSuggestion,
  updateSuggestion,
  generateSuggestionEmbed,
  generateSuggestionButtons,
  generateStaffReviewEmbed,
  generateStaffReviewButtons,
} = require('../../utils/suggestionManager.js');

module.exports = {
  customId: 'sug_decision_modal',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const sugId = parts[1];

    const sug = getSuggestion(sugId);
    if (!sug) {
      return interaction.reply({
        content: '⚠️ Data saran tidak ditemukan.',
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

    if (acceptKeywords.some((kw) => rawStatus.includes(kw))) {
      statusKey = 'accepted';
      statusLabel = '🟢 Disetujui & Diterima';
      embedColor = '#10B981';
    } else if (rejectKeywords.some((kw) => rawStatus.includes(kw))) {
      statusKey = 'rejected';
      statusLabel = '🔴 Ditolak';
      embedColor = '#EF4444';
    }

    const updatedSug = updateSuggestion(sugId, {
      status: statusKey,
      moderatorNote: note,
      moderatorId: interaction.user.id,
    });

    const upCount = (updatedSug.upvotes || []).length;
    const downCount = (updatedSug.downvotes || []).length;

    // Update Embed & Buttons pada pesan saran publik
    try {
      const channel =
        interaction.guild.channels.cache.get(sug.channelId) ||
        (await interaction.guild.channels.fetch(sug.channelId).catch(() => null));

      if (channel && sug.messageId) {
        const msg = await channel.messages.fetch(sug.messageId).catch(() => null);
        if (msg) {
          const embed = generateSuggestionEmbed(updatedSug);
          const components = generateSuggestionButtons(sugId, statusKey, upCount, downCount);
          await msg.edit({ embeds: [embed], components });
        }
      }
    } catch (err) {
      console.warn('[UPDATE DECISION EMBED WARN]', err.message);
    }

    // Update juga Embed & Buttons pada saluran review staff jika ada
    if (sug.staffChannelId && sug.staffMessageId) {
      try {
        const staffChan =
          interaction.guild.channels.cache.get(sug.staffChannelId) ||
          (await interaction.guild.channels.fetch(sug.staffChannelId).catch(() => null));

        if (staffChan) {
          const staffMsg = await staffChan.messages.fetch(sug.staffMessageId).catch(() => null);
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

    // Kirim notifikasi DM ke author pengusul (non-blocking)
    try {
      const author = await interaction.client.users.fetch(sug.authorId).catch(() => null);
      if (author) {
        const isAccept = statusKey === 'accepted';
        const isReject = statusKey === 'rejected';
        const dmTitle = isAccept
          ? '🎉 Usulan Anda Disetujui & Diterima!'
          : isReject
          ? '❌ Usulan Anda Belum Dapat Diterima'
          : '📢 Pembaruan Status Usulan Anda';

        const dmEmbed = new EmbedBuilder()
          .setColor(embedColor)
          .setTitle(dmTitle)
          .setDescription(
            `Halo! Usulan/Kritik Anda mengenai **"${sug.title}"** di server **${interaction.guild.name}** kini berstatus **${statusLabel}**.\n\n` +
            `📝 **Catatan Moderator / Staff:**\n> ${note}`
          )
          .setFooter({ text: interaction.guild.name })
          .setTimestamp();

        await author.send({ embeds: [dmEmbed] }).catch(() => {});
      }
    } catch (err) {
      console.warn('[NOTIFY AUTHOR DM WARN]', err.message);
    }

    return interaction.reply({
      content: `✅ Keputusan untuk Saran #${sugId} berhasil diperbarui menjadi **${statusLabel}**!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};

