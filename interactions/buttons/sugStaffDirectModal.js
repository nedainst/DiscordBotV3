const { EmbedBuilder } = require('discord.js');
const {
  getSuggestion,
  updateSuggestion,
  generateSuggestionEmbed,
  generateStaffReviewEmbed,
  generateStaffReviewButtons,
} = require('../../utils/suggestionManager.js');

module.exports = {
  customId: 'sug_staff_direct_modal',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const sugId = parts[1];
    const action = parts[2]; // 'accept' or 'reject'

    const sug = getSuggestion(sugId);
    if (!sug) {
      return interaction.reply({
        content: '⚠️ Data kritik / saran tidak ditemukan.',
        ephemeral: true,
      });
    }

    const rawNote = interaction.fields.getTextInputValue('staff_direct_note')?.trim();
    const isAccept = action === 'accept';
    const statusKey = isAccept ? 'accepted' : 'rejected';
    const defaultNote = isAccept ? 'Diterima langsung oleh staf.' : 'Ditolak oleh staf.';
    const finalNote = rawNote || defaultNote;

    const updatedSug = updateSuggestion(sugId, {
      status: statusKey,
      moderatorNote: finalNote,
      moderatorId: interaction.user.id,
    });

    // 1. Update pesan review di channel staff secara in-place (tanpa spam)
    const staffEmbed = generateStaffReviewEmbed(updatedSug);
    const staffButtons = generateStaffReviewButtons(sugId, statusKey);

    await interaction.update({
      embeds: [staffEmbed],
      components: staffButtons,
    });

    // 2. Jika usulan ini sudah pernah tayang di channel voting publik, update juga pesan publiknya (beserta tombol dinonaktifkan)
    if (sug.channelId && sug.messageId) {
      try {
        const publicChannel =
          interaction.guild.channels.cache.get(sug.channelId) ||
          (await interaction.guild.channels.fetch(sug.channelId).catch(() => null));

        if (publicChannel) {
          const publicMsg = await publicChannel.messages.fetch(sug.messageId).catch(() => null);
          if (publicMsg) {
            const publicEmbed = generateSuggestionEmbed(updatedSug);
            const { generateSuggestionButtons } = require('../../utils/suggestionManager.js');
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

    // 3. Kirim notifikasi DM ke author pengusul (non-blocking)
    try {
      const author = await interaction.client.users.fetch(sug.authorId).catch(() => null);
      if (author) {
        const dmEmbed = new EmbedBuilder()
          .setColor(isAccept ? '#10B981' : '#EF4444')
          .setTitle(isAccept ? '🎉 Usulan / Kritik Anda Diterima!' : '❌ Usulan / Kritik Anda Belum Diterima')
          .setDescription(
            `Halo! Usulan/Kritik Anda mengenai **"${sug.title}"** di server **${interaction.guild.name}** telah ${isAccept ? '**DITERIMA**' : '**DITOLAK**'} oleh staf.\n\n` +
            `📝 **${isAccept ? 'Catatan / Tindak Lanjut' : 'Alasan Penolakan'}:**\n> ${finalNote}`
          )
          .setFooter({ text: interaction.guild.name })
          .setTimestamp();

        await author.send({ embeds: [dmEmbed] }).catch(() => {});
      }
    } catch (err) {
      console.warn('[NOTIFY AUTHOR DM WARN]', err.message);
    }
  },
};
