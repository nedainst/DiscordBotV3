const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const {
  getSuggestion,
  updateSuggestion,
  deleteSuggestion,
  getSuggestionsByGuild,
  getSuggestionStats,
  generateSuggestionEmbed,
  generateSuggestionButtons,
  generateStaffReviewEmbed,
  generateStaffReviewButtons,
  getGuildChannel,
  fetchChannelMessage,
  getCategoryEmoji,
  renderSuggestionStatusUpdate,
} = require('../../utils/suggestionManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('suggestions')
    .setDescription('Kelola, tinjau, dan moderasi saran & kritik server (Khusus Staf)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('Lihat daftar lengkap saran dan kritik di server')
        .addStringOption((opt) =>
          opt
            .setName('status')
            .setDescription('Filter status saran')
            .setRequired(false)
            .addChoices(
              { name: '⏳ Menunggu Review Staf', value: 'review' },
              { name: '🗳️ Sedang Voting Publik', value: 'voting' },
              { name: '🟡 Sedang Dipertimbangkan', value: 'considered' },
              { name: '🟢 Disetujui & Diterima', value: 'accepted' },
              { name: '🚀 Selesai Diimplementasikan', value: 'implemented' },
              { name: '🔴 Ditolak', value: 'rejected' },
              { name: '📑 Duplikat', value: 'duplicate' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('review')
        .setDescription('Tentukan keputusan atau perbarui status sebuah saran')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('Nomor ID saran (Contoh: 1, 2, 10)')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('status')
            .setDescription('Keputusan / status baru')
            .setRequired(true)
            .addChoices(
              { name: '🟢 Terima & Setujui', value: 'accepted' },
              { name: '🚀 Tandai Diimplementasikan (Rilis)', value: 'implemented' },
              { name: '🟡 Pertimbangkan', value: 'considered' },
              { name: '🔴 Tolak', value: 'rejected' },
              { name: '🗳️ Buka Voting Publik', value: 'voting' },
              { name: '📑 Tandai Duplikat', value: 'duplicate' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('catatan')
            .setDescription('Alasan keputusan atau catatan tindak lanjut dari staf')
            .setRequired(false)
            .setMaxLength(500)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('stats')
        .setDescription('Tampilkan analitik dan ringkasan statistik saran server')
    )
    .addSubcommand((sub) =>
      sub
        .setName('broadcast')
        .setDescription('Kirimkan update resmi developer/staf ke thread diskusi saran')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('Nomor ID saran')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('pesan')
            .setDescription('Pesan pengumuman / tindak lanjut')
            .setRequired(true)
            .setMaxLength(1000)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('delete')
        .setDescription('Hapus saran dari sistem dan saluran secara permanen')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('Nomor ID saran yang ingin dihapus')
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);
    const isStaff =
      interaction.member.permissions.has(PermissionFlagsBits.ManageGuild) ||
      interaction.member.permissions.has(PermissionFlagsBits.Administrator) ||
      (serverConfig.suggestionStaffRole && interaction.member.roles.cache.has(serverConfig.suggestionStaffRole));

    if (!isStaff) {
      return interaction.reply({
        content: '⛔ Anda tidak memiliki izin untuk mengelola saran server!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const sub = interaction.options.getSubcommand();

    // ==========================================
    // 1. SUBCOMMAND: LIST
    // ==========================================
    if (sub === 'list') {
      const statusFilter = interaction.options.getString('status');
      const list = getSuggestionsByGuild(interaction.guildId, {
        status: statusFilter || undefined,
      });

      if (list.length === 0) {
        return interaction.reply({
          content: '📭 Tidak ada usulan / saran yang cocok dengan filter.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const top15 = list.slice(0, 15);
      const lines = top15.map((s) => {
        const up = s.upvotes?.length || 0;
        const down = s.downvotes?.length || 0;
        const author = `<@${s.authorId}>${s.isAnonymous ? ' *(Anonim)*' : ''}`;
        const catEmoji = getCategoryEmoji(s.category);
        const link = s.channelId && s.messageId ? ` • [Pesan](https://discord.com/channels/${s.guildId}/${s.channelId}/${s.messageId})` : '';
        return `• **#${s.id} [${s.status.toUpperCase()}]** **${s.title}**\n  └ ${catEmoji} \`${s.category}\` • Pengusul: ${author} • 👍 ${up} 👎 ${down}${link}`;
      });

      const embed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle(`🛡️ Daftar Moderasi Saran Server (${list.length} Total)`)
        .setDescription(lines.join('\n\n'))
        .setFooter({ text: `Menampilkan ${top15.length} dari ${list.length} usulan • Gunakan /suggestions review untuk memproses` })
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    // ==========================================
    // 2. SUBCOMMAND: REVIEW
    // ==========================================
    if (sub === 'review') {
      const sugId = interaction.options.getString('id').replace('#', '').trim();
      const newStatus = interaction.options.getString('status');
      const note = interaction.options.getString('catatan') || 'Diputuskan melalui perintah moderasi staf.';

      const sug = getSuggestion(sugId);
      if (!sug || sug.guildId !== interaction.guildId) {
        return interaction.reply({
          content: `❌ Saran #${sugId} tidak ditemukan di server ini.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const updatedSug = updateSuggestion(sugId, {
        status: newStatus,
        moderatorNote: note,
        moderatorId: interaction.user.id,
      });

      // Update pesan publik jika ada
      if (sug.channelId && sug.messageId) {
        try {
          const publicChan = await getGuildChannel(interaction.guild, sug.channelId);
          if (publicChan) {
            const publicMsg = await fetchChannelMessage(publicChan, sug.messageId);
            if (publicMsg) {
              const publicEmbed = generateSuggestionEmbed(updatedSug, {
                viewerIsStaff: false,
                threshold: serverConfig.suggestionUpvoteThreshold || 5,
              });
              const publicBtns = generateSuggestionButtons(
                sugId,
                newStatus,
                (updatedSug.upvotes || []).length,
                (updatedSug.downvotes || []).length
              );
              await publicMsg.edit({ embeds: [publicEmbed], components: publicBtns });
            }
          }
        } catch (_) {}
      }

      // Update review staf jika ada
      if (sug.staffChannelId && sug.staffMessageId) {
        try {
          const staffChan = await getGuildChannel(interaction.guild, sug.staffChannelId);
          if (staffChan) {
            const staffMsg = await fetchChannelMessage(staffChan, sug.staffMessageId);
            if (staffMsg) {
              const staffEmbed = generateStaffReviewEmbed(updatedSug);
              const staffBtns = generateStaffReviewButtons(sugId, newStatus);
              await staffMsg.edit({ embeds: [staffEmbed], components: staffBtns });
            }
          }
        } catch (_) {}
      }

      // Kirim update ke thread diskusi jika ada
      if (sug.threadId) {
        try {
          const thread = await getGuildChannel(interaction.guild, sug.threadId);
          if (thread) {
            await thread.send({
              content: `📢 **Pemberitahuan Staf:** Status ide ini telah diperbarui menjadi **${newStatus.toUpperCase()}** oleh <@${interaction.user.id}>.\n📝 **Catatan:** ${note}`,
            }).catch(() => {});
          }
        } catch (_) {}
      }

      // DM ke author jika diizinkan
      if (serverConfig.suggestionNotifyAuthor !== false) {
        try {
          const author = await interaction.client.users.fetch(sug.authorId).catch(() => null);
          if (author) {
            const statusLabels = {
              accepted: '🟢 Disetujui & Diterima',
              implemented: '🚀 Selesai Diimplementasikan (Rilis)',
              considered: '🟡 Sedang Dipertimbangkan',
              rejected: '🔴 Ditolak',
              voting: '🗳️ Dibuka untuk Voting Publik',
              duplicate: '📑 Ditandai Duplikat',
            };

            const renderedStatusMsg = await renderSuggestionStatusUpdate(
              interaction.guildId,
              { ...sug, status: statusLabels[newStatus] || newStatus },
              interaction.user,
              note
            );

            if (renderedStatusMsg && (renderedStatusMsg.embeds?.length > 0 || renderedStatusMsg.content)) {
              await author.send(renderedStatusMsg).catch(() => {});
            } else {
              const dmEmbed = new EmbedBuilder()
                .setColor('#10B981')
                .setTitle(`📢 Status Usulan #${sugId} Diperbarui: ${statusLabels[newStatus] || newStatus.toUpperCase()}`)
                .setDescription(
                  `Halo! Usulan Anda mengenai **"${sug.title}"** telah diperbarui menjadi **${statusLabels[newStatus] || newStatus.toUpperCase()}** oleh tim staf **${interaction.guild.name}**.\n\n` +
                  `📝 **Catatan Staf:**\n> ${note}`
                )
                .setFooter({ text: interaction.guild.name })
                .setTimestamp();
              await author.send({ embeds: [dmEmbed] }).catch(() => {});
            }
          }
        } catch (_) {}
      }

      return interaction.reply({
        content: `✅ Status Saran **#${sugId}** ("${sug.title}") berhasil diubah menjadi **${newStatus.toUpperCase()}**!\n📝 Catatan: \`${note}\``,
      });
    }

    // ==========================================
    // 3. SUBCOMMAND: STATS
    // ==========================================
    if (sub === 'stats') {
      const stats = getSuggestionStats(interaction.guildId);

      const topLines = stats.topUpvoted.length > 0
        ? stats.topUpvoted.map((s, idx) => {
            const up = s.upvotes?.length || 0;
            const down = s.downvotes?.length || 0;
            const catEmoji = getCategoryEmoji(s.category);
            return `**${idx + 1}.** #${s.id} **${s.title}** (${catEmoji} 👍 ${up} | 👎 ${down}) — \`${s.status}\``;
          }).join('\n')
        : '*Belum ada data saran masuk*';

      const catLines = Object.entries(stats.categoryMap).length > 0
        ? Object.entries(stats.categoryMap)
            .map(([cat, count]) => `• ${getCategoryEmoji(cat)} \`${cat}\`: **${count}**`)
            .join(' | ')
        : '*Belum ada kategori*';

      const embed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle(`📊 Analitik & Statistik Saran Server`)
        .setDescription(`Ringkasan aktivitas usulan dan kepuasan komunitas di **${interaction.guild.name}**:`)
        .addFields(
          {
            name: '📈 Ringkasan Kasus & Status',
            value:
              `• Total Seluruh Usulan: **${stats.total}**\n` +
              `• ⏳ Menunggu Review: **${stats.reviewCount}**\n` +
              `• 🗳️ Sedang Voting Aktif: **${stats.votingCount}**\n` +
              `• 🟡 Sedang Dipertimbangkan: **${stats.consideredCount}**\n` +
              `• 🟢 Disetujui & Diterima: **${stats.acceptedCount}**\n` +
              `• 🚀 Selesai Diimplementasikan (Rilis): **${stats.implementedCount}**\n` +
              `• 🔴 Ditolak: **${stats.rejectedCount}**\n` +
              `• 📑 Duplikat: **${stats.duplicateCount}**`,
            inline: false,
          },
          {
            name: '🏆 5 Ide Paling Populer (Dukungan Tertinggi)',
            value: topLines,
            inline: false,
          },
          {
            name: '🏷️ Sebaran Kategori',
            value: catLines,
            inline: false,
          }
        )
        .setFooter({ text: `${interaction.guild.name} • Data diperbarui real-time` })
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    // ==========================================
    // 4. SUBCOMMAND: BROADCAST
    // ==========================================
    if (sub === 'broadcast') {
      const sugId = interaction.options.getString('id').replace('#', '').trim();
      const message = interaction.options.getString('pesan').trim();

      const sug = getSuggestion(sugId);
      if (!sug || sug.guildId !== interaction.guildId) {
        return interaction.reply({
          content: `❌ Saran #${sugId} tidak ditemukan.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!sug.threadId) {
        return interaction.reply({
          content: `⚠️ Saran #${sugId} tidak memiliki thread diskusi terlampir.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      try {
        const thread = await getGuildChannel(interaction.guild, sug.threadId);
        if (!thread) {
          return interaction.reply({
            content: '❌ Thread diskusi tidak ditemukan atau bot tidak memiliki akses.',
            flags: MessageFlags.Ephemeral,
          });
        }

        const broadcastEmbed = new EmbedBuilder()
          .setColor('#00B0F4')
          .setAuthor({
            name: `Pengumuman Staf • ${interaction.user.tag}`,
            iconURL: interaction.user.displayAvatarURL({ dynamic: true }),
          })
          .setTitle(`📢 Update Resmi Staf Mengenai Ide #${sug.id}`)
          .setDescription(message)
          .setFooter({ text: 'Silhouette Staff Broadcast' })
          .setTimestamp();

        await thread.send({ embeds: [broadcastEmbed] });

        return interaction.reply({
          content: `✅ Pengumuman resmi berhasil disiarkan ke thread diskusi <#${sug.threadId}>!`,
        });
      } catch (err) {
        return interaction.reply({
          content: `❌ Gagal mengirim broadcast ke thread: ${err.message}`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // ==========================================
    // 5. SUBCOMMAND: DELETE
    // ==========================================
    if (sub === 'delete') {
      const sugId = interaction.options.getString('id').replace('#', '').trim();
      const sug = getSuggestion(sugId);

      if (!sug || sug.guildId !== interaction.guildId) {
        return interaction.reply({
          content: `❌ Saran #${sugId} tidak ditemukan.`,
          flags: MessageFlags.Ephemeral,
        });
      }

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

      // Hapus pesan review staf jika ada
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

      return interaction.reply({
        content: `🗑️ Saran **#${sugId}** ("${sug.title}") berhasil dihapus dari database dan salurannya!`,
      });
    }
  },
};
