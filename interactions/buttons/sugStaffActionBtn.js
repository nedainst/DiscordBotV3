const {
  MessageFlags,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  EmbedBuilder,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const {
  getSuggestion,
  updateSuggestion,
  deleteSuggestion,
  getSuggestionsByUser,
  generateSuggestionEmbed,
  generateSuggestionButtons,
  generateStaffReviewEmbed,
  generateStaffReviewButtons,
  getGuildChannel,
  fetchChannelMessage,
  getCategoryEmoji,
} = require('../../utils/suggestionManager.js');

module.exports = {
  customId: 'btn_sug_staff_action',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    // Validasi izin moderator/admin/staff
    const isStaff =
      interaction.member?.permissions?.has(PermissionFlagsBits.ManageGuild) ||
      interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) ||
      (serverConfig?.suggestionStaffRole && interaction.member?.roles?.cache?.has(serverConfig.suggestionStaffRole)) ||
      (serverConfig?.ticketStaffRole && interaction.member?.roles?.cache?.has(serverConfig.ticketStaffRole));

    if (!isStaff) {
      return interaction.reply({
        content: '⛔ Anda tidak memiliki izin untuk mengelola kritik/saran ini!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const parts = interaction.customId.split('|');
    const sugId = parts[1];
    const action = parts[2]; // 'vote', 'accept', 'reject', 'consider', 'implement', 'duplicate', 'thread', 'author', 'delete'

    const sug = getSuggestion(sugId);
    if (!sug) {
      return interaction.reply({
        content: '⚠️ Data kritik / saran tidak ditemukan atau telah dihapus.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // AKSI 1: BUKA VOTING PUBLIK
    // ==========================================
    if (action === 'vote') {
      if (sug.status !== 'review') {
        return interaction.reply({
          content: `⚠️ Saran ini sudah pernah diproses sebelumnya (Status saat ini: **${sug.status.toUpperCase()}**).`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const voteChannel = await getGuildChannel(
        interaction.guild,
        serverConfig.suggestionChannel || serverConfig.suggestionFormChannel
      );

      if (!voteChannel) {
        return interaction.reply({
          content: '❌ Saluran Voting Publik belum diatur atau bot tidak memiliki akses! Silakan atur saluran voting di menu `/setup-suggestion`.',
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferUpdate();

      // Ubah status menjadi voting
      const updatedSug = updateSuggestion(sugId, {
        status: 'voting',
        channelId: voteChannel.id,
        reviewedBy: interaction.user.id,
      });

      const publicEmbed = generateSuggestionEmbed(updatedSug, {
        viewerIsStaff: false,
        threshold: serverConfig.suggestionUpvoteThreshold || 5,
      });
      const publicRow = generateSuggestionButtons(sug.id, 'voting', 0, 0);

      try {
        const publicMsg = await voteChannel.send({
          embeds: [publicEmbed],
          components: publicRow,
        });

        let threadId = null;
        if (serverConfig.suggestionAutoThread !== false && typeof publicMsg.startThread === 'function') {
          try {
            const threadName = `💬 Diskusi #${sug.id}: ${sug.title.slice(0, 50)}`;
            const thread = await publicMsg.startThread({
              name: threadName,
              autoArchiveDuration: 1440,
              reason: `Diskusi Komunitas untuk Ide/Kritik #${sug.id}`,
            });
            threadId = thread.id;

            await thread.send({
              content:
                `👋 **Selamat datang di Ruang Diskusi untuk Ide #${sug.id}!**\n` +
                `Anggota server dipersilakan memberikan ulasan atau tanggapan mengenai usulan ini.\n` +
                `*Harap selalu menjaga etika dan tata tertib komunitas.*`,
            }).catch(() => {});
          } catch (tErr) {
            console.warn('[AUTO THREAD SUGGESTION WARN]', tErr.message);
          }
        }

        updateSuggestion(sugId, {
          messageId: publicMsg.id,
          threadId,
        });

        // Update tampilan embed review pada channel staff
        const staffEmbed = generateStaffReviewEmbed({
          ...updatedSug,
          messageId: publicMsg.id,
          threadId,
        });
        const staffButtons = generateStaffReviewButtons(sugId, 'voting');

        await interaction.editReply({
          embeds: [staffEmbed],
          components: staffButtons,
        });

        // Beritahu author via DM jika diizinkan
        if (serverConfig.suggestionNotifyAuthor !== false) {
          const author = await interaction.client.users.fetch(sug.authorId).catch(() => null);
          if (author) {
            const catEmoji = getCategoryEmoji(sug.category);
            const dmEmbed = new EmbedBuilder()
              .setColor('#38BDF8')
              .setTitle('🗳️ Usulan Anda Dibuka untuk Voting Publik!')
              .setDescription(
                `Halo! Usulan/Kritik Anda mengenai **"${sug.title}"** telah ditinjau dan disetujui oleh tim staf **${interaction.guild.name}**.\n\n` +
                `Sekarang usulan tersebut telah resmi dibuka untuk pemungutan suara di saluran <#${voteChannel.id}>!`
              )
              .setFooter({ text: interaction.guild.name })
              .setTimestamp();

            await author.send({ embeds: [dmEmbed] }).catch(() => {});
          }
        }
      } catch (err) {
        console.error('[SUGGESTION OPEN VOTE ERROR]', err);
        return interaction.followUp({
          content: `❌ Gagal memposting saran ke saluran voting publik: ${err.message}`,
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      }
      return;
    }

    // ==========================================
    // AKSI 2: TERIMA LANGSUNG
    // ==========================================
    if (action === 'accept') {
      const modal = new ModalBuilder()
        .setCustomId(`sug_staff_direct_modal|${sugId}|accept`)
        .setTitle(`✅ Terima Usulan #${sugId}`);

      const noteInput = new TextInputBuilder()
        .setCustomId('staff_direct_note')
        .setLabel('📝 Catatan & Tindak Lanjut (Opsional)')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Cth: Terima kasih, usulan ini sangat baik dan akan segera kami jalankan!')
        .setValue('Usulan disetujui dan diterima oleh tim staf.')
        .setRequired(false)
        .setMaxLength(500);

      modal.addComponents(new ActionRowBuilder().addComponents(noteInput));
      return interaction.showModal(modal);
    }

    // ==========================================
    // AKSI 3: TOLAK LANGSUNG
    // ==========================================
    if (action === 'reject') {
      const modal = new ModalBuilder()
        .setCustomId(`sug_staff_direct_modal|${sugId}|reject`)
        .setTitle(`❌ Tolak Usulan #${sugId}`);

      const noteInput = new TextInputBuilder()
        .setCustomId('staff_direct_note')
        .setLabel('📝 Alasan Penolakan')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Jelaskan alasan mengapa usulan ini belum dapat diterima...')
        .setValue('Mohon maaf, usulan ini belum dapat kami terima saat ini.')
        .setRequired(true)
        .setMaxLength(500);

      modal.addComponents(new ActionRowBuilder().addComponents(noteInput));
      return interaction.showModal(modal);
    }

    // ==========================================
    // AKSI 4: PERTIMBANGKAN LANGSUNG
    // ==========================================
    if (action === 'consider') {
      const modal = new ModalBuilder()
        .setCustomId(`sug_staff_direct_modal|${sugId}|consider`)
        .setTitle(`🟡 Pertimbangkan Usulan #${sugId}`);

      const noteInput = new TextInputBuilder()
        .setCustomId('staff_direct_note')
        .setLabel('📝 Catatan Pertimbangan')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Cth: Ide ini menarik dan sedang kami kaji feasibility-nya...')
        .setValue('Ide ini menarik dan sedang dikaji lebih mendalam oleh tim staf.')
        .setRequired(true)
        .setMaxLength(500);

      modal.addComponents(new ActionRowBuilder().addComponents(noteInput));
      return interaction.showModal(modal);
    }

    // ==========================================
    // AKSI 5: IMPLEMENTASIKAN LANGSUNG
    // ==========================================
    if (action === 'implement') {
      const modal = new ModalBuilder()
        .setCustomId(`sug_staff_direct_modal|${sugId}|implement`)
        .setTitle(`🚀 Tandai Diimplementasikan #${sugId}`);

      const noteInput = new TextInputBuilder()
        .setCustomId('staff_direct_note')
        .setLabel('📝 Catatan Rilis / Penyelesaian')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Cth: Fitur/perbaikan ini telah selesai dirilis pada update server terbaru!')
        .setValue('Usulan telah berhasil direalisasikan dan dirilis ke server!')
        .setRequired(true)
        .setMaxLength(500);

      modal.addComponents(new ActionRowBuilder().addComponents(noteInput));
      return interaction.showModal(modal);
    }

    // ==========================================
    // AKSI 6: DUPLIKAT
    // ==========================================
    if (action === 'duplicate') {
      const modal = new ModalBuilder()
        .setCustomId(`sug_staff_direct_modal|${sugId}|duplicate`)
        .setTitle(`📑 Tandai Duplikat #${sugId}`);

      const noteInput = new TextInputBuilder()
        .setCustomId('staff_direct_note')
        .setLabel('📝 Catatan Duplikat')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Sebutkan ID saran sebelumnya yang serupa...')
        .setValue('Usulan ini serupa dengan saran yang sudah pernah diajukan sebelumnya.')
        .setRequired(true)
        .setMaxLength(500);

      modal.addComponents(new ActionRowBuilder().addComponents(noteInput));
      return interaction.showModal(modal);
    }

    // ==========================================
    // AKSI 7: BUKA THREAD STAF
    // ==========================================
    if (action === 'thread') {
      if (sug.staffThreadId) {
        return interaction.reply({
          content: `ℹ️ Thread diskusi staf sudah dibuat sebelumnya: <#${sug.staffThreadId}>`,
          flags: MessageFlags.Ephemeral,
        });
      }

      try {
        const msg = interaction.message;
        const threadName = `🛡️ Diskusi Staf #${sug.id}: ${sug.title.slice(0, 50)}`;
        const thread = await msg.startThread({
          name: threadName,
          autoArchiveDuration: 1440,
          reason: `Diskusi Internal Staf untuk Saran #${sug.id}`,
        });

        updateSuggestion(sugId, { staffThreadId: thread.id });

        await thread.send({
          content:
            `🛡️ **Ruang Diskusi Internal Staf:**\n` +
            `Gunakan thread ini untuk berdiskusi mengenai kelayakan ide dari <@${sug.authorId}>.`,
        }).catch(() => {});

        const updatedEmbed = generateStaffReviewEmbed({ ...sug, staffThreadId: thread.id });
        await interaction.update({ embeds: [updatedEmbed] });

        return interaction.followUp({
          content: `✅ Thread staf berhasil dibuka di <#${thread.id}>!`,
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      } catch (err) {
        return interaction.reply({
          content: `❌ Gagal membuat thread staf: ${err.message}`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // ==========================================
    // AKSI 8: DOSSIER PENGUSUL
    // ==========================================
    if (action === 'author') {
      const authorId = sug.authorId;
      const userHistory = getSuggestionsByUser(interaction.guildId, authorId);
      const member = await interaction.guild.members.fetch(authorId).catch(() => null);

      let acceptedCount = 0;
      let rejectedCount = 0;
      for (const s of userHistory) {
        if (s.status === 'accepted' || s.status === 'implemented') acceptedCount++;
        else if (s.status === 'rejected') rejectedCount++;
      }

      const joinDate = member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : '`Tidak diketahui`';
      const createdAccount = `<t:${Math.floor(parseInt(authorId, 10) / 4194304 / 1000 + 1420070400)}:R>`;

      const dossierEmbed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle(`👤 Dossier Pengusul: ${sug.authorTag || sug.authorId}`)
        .setThumbnail(sug.authorAvatar || member?.user?.displayAvatarURL?.({ dynamic: true }) || null)
        .addFields(
          { name: '🆔 User ID', value: `\`${authorId}\``, inline: true },
          { name: '🕵️ Status Anonim', value: sug.isAnonymous ? '`Ya (Diminta Anonim)`' : '`Tidak (Publik)`', inline: true },
          { name: '📅 Akun Dibuat', value: createdAccount, inline: true },
          { name: '📥 Bergabung Server', value: joinDate, inline: true },
          { name: '📊 Total Saran Dibuat', value: `**${userHistory.length}** usulan`, inline: true },
          { name: '📈 Rasio Disetujui', value: `🟢 **${acceptedCount}** diterima | 🔴 **${rejectedCount}** ditolak`, inline: true }
        )
        .setFooter({ text: 'Silhouette Staff Confidential • Hanya terlihat oleh staf' })
        .setTimestamp();

      return interaction.reply({
        embeds: [dossierEmbed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // AKSI 9: HAPUS SARAN
    // ==========================================
    if (action === 'delete') {
      // Hapus pesan publik jika ada
      if (sug.channelId && sug.messageId) {
        try {
          const publicChan = await getGuildChannel(interaction.guild, sug.channelId);
          if (publicChan) {
            const publicMsg = await fetchChannelMessage(publicChan, sug.messageId);
            if (publicMsg) await publicMsg.delete().catch(() => {});
          }
        } catch (_) {}
      }

      // Hapus pesan review staf jika ada dan bukan trigger dari pesan itu
      if (sug.staffChannelId && sug.staffMessageId) {
        try {
          const staffChan = await getGuildChannel(interaction.guild, sug.staffChannelId);
          if (staffChan) {
            const staffMsg = await fetchChannelMessage(staffChan, sug.staffMessageId);
            if (staffMsg) await staffMsg.delete().catch(() => {});
          }
        } catch (_) {}
      }

      deleteSuggestion(sugId);

      try {
        if (!interaction.message.flags?.has(MessageFlags.Ephemeral)) {
          await interaction.message.delete().catch(() => {});
        }
      } catch (_) {}

      return interaction.reply({
        content: `🗑️ Saran **#${sugId}** ("${sug.title}") berhasil dihapus dari sistem!`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
