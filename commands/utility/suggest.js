const {
  SlashCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const {
  createSuggestion,
  getSuggestion,
  deleteSuggestion,
  updateSuggestion,
  getSuggestionsByGuild,
  getSuggestionsByUser,
  generateSuggestionEmbed,
  generateSuggestionButtons,
  generateStaffReviewEmbed,
  generateStaffReviewButtons,
  checkSuggestionCooldown,
  setSuggestionCooldown,
  getGuildChannel,
  getCategoryEmoji,
} = require('../../utils/suggestionManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('suggest')
    .setDescription('Kirimkan saran ide baru atau kritik membangun untuk kemajuan server')
    .addSubcommand((sub) =>
      sub
        .setName('buat')
        .setDescription('Kirim saran / kritik baru langsung dengan opsi parameter')
        .addStringOption((opt) =>
          opt
            .setName('judul')
            .setDescription('Judul singkat usulan / ide Anda')
            .setRequired(true)
            .setMaxLength(100)
        )
        .addStringOption((opt) =>
          opt
            .setName('kategori')
            .setDescription('Kategori usulan')
            .setRequired(true)
            .addChoices(
              { name: '🤖 Fitur Bot', value: 'Fitur Bot' },
              { name: '🎉 Event & Kegiatan', value: 'Event' },
              { name: '📁 Saluran & Role', value: 'Server' },
              { name: '⚠️ Kritik & Keluhan Server', value: 'Kritik & Keluhan' },
              { name: '🌐 Website & Sosmed', value: 'Website & Sosmed' },
              { name: '💡 Saran Umum', value: 'Umum' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('deskripsi')
            .setDescription('Penjelasan detail mengenai usulan Anda dan manfaatnya')
            .setRequired(true)
            .setMaxLength(2000)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('anonim')
            .setDescription('Kirimkan secara anonim (Nama disamarkan dari publik)')
            .setRequired(false)
        )
        .addAttachmentOption((opt) =>
          opt
            .setName('lampiran')
            .setDescription('Unggah screenshot atau gambar pendukung ide')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('form')
        .setDescription('Buka formulir interaktif (Modal) untuk menulis saran')
    )
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('Lihat daftar usulan dan ide yang ada di server ini')
        .addStringOption((opt) =>
          opt
            .setName('status')
            .setDescription('Filter status saran')
            .setRequired(false)
            .addChoices(
              { name: '🗳️ Sedang Voting', value: 'voting' },
              { name: '⏳ Menunggu Review Staf', value: 'review' },
              { name: '🟡 Sedang Dipertimbangkan', value: 'considered' },
              { name: '🟢 Disetujui & Diterima', value: 'accepted' },
              { name: '🚀 Selesai Diimplementasikan', value: 'implemented' },
              { name: '🔴 Ditolak', value: 'rejected' },
              { name: '📑 Duplikat', value: 'duplicate' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('kategori')
            .setDescription('Filter kategori saran')
            .setRequired(false)
            .addChoices(
              { name: '🤖 Fitur Bot', value: 'Fitur Bot' },
              { name: '🎉 Event & Kegiatan', value: 'Event' },
              { name: '📁 Saluran & Role', value: 'Server' },
              { name: '⚠️ Kritik & Keluhan', value: 'Kritik & Keluhan' },
              { name: '🌐 Website & Sosmed', value: 'Website & Sosmed' },
              { name: '💡 Saran Umum', value: 'Umum' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('view')
        .setDescription('Lihat detail lengkap sebuah saran berdasarkan nomor ID-nya')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('Nomor ID saran (Contoh: 1, 2, 10)')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('my')
        .setDescription('Lihat status semua saran yang pernah Anda kirimkan')
    )
    .addSubcommand((sub) =>
      sub
        .setName('batalkan')
        .setDescription('Batalkan usulan milik Anda sendiri yang masih dalam antrean review')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('Nomor ID usulan milik Anda yang ingin dibatalkan')
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const serverConfig = getServerConfig(interaction.guildId);

    // ==========================================
    // 1. SUBCOMMAND: FORM (MODAL)
    // ==========================================
    if (sub === 'form') {
      const modal = new ModalBuilder()
        .setCustomId('sug_create_modal')
        .setTitle('💡 Kirim Saran & Ide Baru');

      const titleInput = new TextInputBuilder()
        .setCustomId('sug_title')
        .setLabel('Judul Usulan / Ide Singkat')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Cth: Tambahkan Saluran Mabar Game & Role Notifikasi')
        .setRequired(true)
        .setMaxLength(100);

      const categoryInput = new TextInputBuilder()
        .setCustomId('sug_category')
        .setLabel('Kategori (Bot/Event/Server/Kritik/Umum)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Ketik: Fitur Bot / Event / Server / Kritik & Keluhan / Umum')
        .setValue('Umum')
        .setRequired(true)
        .setMaxLength(50);

      const descInput = new TextInputBuilder()
        .setCustomId('sug_description')
        .setLabel('Detail Penjelasan & Manfaat Ide Anda')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Jelaskan ide Anda secara mendalam, mengapa ini penting, dan bagaimana cara kerjanya...')
        .setRequired(true)
        .setMaxLength(1500);

      const imageInput = new TextInputBuilder()
        .setCustomId('sug_image')
        .setLabel('Link Gambar / Screenshot Bukti (Opsional)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('https://cdn.discordapp.com/... atau https://i.imgur.com/...')
        .setRequired(false)
        .setMaxLength(300);

      const anonInput = new TextInputBuilder()
        .setCustomId('sug_anon')
        .setLabel('Kirim Anonim? (Ketik: Ya / Tidak)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Ketik: Ya atau Tidak (Default: Tidak)')
        .setValue('Tidak')
        .setRequired(false)
        .setMaxLength(10);

      modal.addComponents(
        new ActionRowBuilder().addComponents(titleInput),
        new ActionRowBuilder().addComponents(categoryInput),
        new ActionRowBuilder().addComponents(descInput),
        new ActionRowBuilder().addComponents(imageInput),
        new ActionRowBuilder().addComponents(anonInput)
      );

      return interaction.showModal(modal);
    }

    // ==========================================
    // 2. SUBCOMMAND: BUAT (DIRECT SLASH)
    // ==========================================
    if (sub === 'buat') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      // Anti-Spam Cooldown
      const isStaffMember =
        interaction.member?.permissions?.has('ManageGuild') ||
        interaction.member?.permissions?.has('Administrator') ||
        (serverConfig.suggestionStaffRole && interaction.member?.roles?.cache?.has(serverConfig.suggestionStaffRole));

      if (!isStaffMember) {
        const cooldownSec = serverConfig.suggestionCooldownSec || 30;
        const cd = checkSuggestionCooldown(interaction.guildId, interaction.user.id, cooldownSec);
        if (cd.onCooldown) {
          return interaction.editReply({
            content: `⏳ **Perlindungan Anti-Spam:** Harap tunggu **${cd.remainingSec} detik** sebelum mengirimkan ide lagi.`,
          });
        }
      }

      const title = interaction.options.getString('judul').trim();
      const category = interaction.options.getString('kategori');
      const description = interaction.options.getString('deskripsi').trim();
      const isAnonInput = interaction.options.getBoolean('anonim');
      const attachment = interaction.options.getAttachment('lampiran');

      const isAnonymous = Boolean(isAnonInput && serverConfig.suggestionAllowAnonymous !== false);
      const imageUrl = attachment?.contentType?.startsWith('image/') ? attachment.url : null;

      const staffChannel = await getGuildChannel(interaction.guild, serverConfig.suggestionStaffChannel);
      const publicVoteChannel = await getGuildChannel(
        interaction.guild,
        serverConfig.suggestionChannel || serverConfig.suggestionFormChannel
      );

      const directVoteMode = Boolean(serverConfig.suggestionDirectVote || !staffChannel);

      // Mode Review Staf
      if (!directVoteMode && staffChannel) {
        const sug = createSuggestion({
          guildId: interaction.guildId,
          channelId: publicVoteChannel?.id || null,
          staffChannelId: staffChannel.id,
          authorId: interaction.user.id,
          authorTag: interaction.user.tag,
          authorAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
          isAnonymous,
          title,
          category,
          description,
          imageUrl,
          status: 'review',
        });

        const staffEmbed = generateStaffReviewEmbed(sug);
        const staffButtons = generateStaffReviewButtons(sug.id, 'review');

        try {
          const staffMsg = await staffChannel.send({
            embeds: [staffEmbed],
            components: staffButtons,
          });

          updateSuggestion(sug.id, { staffMessageId: staffMsg.id });
          setSuggestionCooldown(interaction.guildId, interaction.user.id);

          const catEmoji = getCategoryEmoji(category);
          const anonNotice = isAnonymous ? '\n🕵️ *Usulan Anda dikirimkan dalam Mode Anonim Publik.*' : '';

          const replyEmbed = new EmbedBuilder()
            .setColor('#8B5CF6')
            .setTitle('✅ Usulan Berhasil Dikirim!')
            .setDescription(
              `Terima kasih atas saran Anda! Usulan telah diteruskan ke tim staf di <#${staffChannel.id}> untuk ditinjau.\n\n` +
              `📌 **ID Usulan:** \`#${sug.id}\`\n` +
              `🏷️ **Kategori:** ${catEmoji} \`${category}\`\n` +
              `📝 **Judul:** **${title}**${anonNotice}`
            )
            .setFooter({ text: 'Silhouette Suggestions' })
            .setTimestamp();

          return interaction.editReply({ embeds: [replyEmbed] });
        } catch (err) {
          return interaction.editReply({
            content: `❌ Gagal mengirimkan ke saluran review staf: ${err.message}`,
          });
        }
      }

      // Mode Langsung Voting Publik
      const targetChannel =
        publicVoteChannel ||
        (await getGuildChannel(interaction.guild, interaction.channelId));

      if (!targetChannel) {
        return interaction.editReply({
          content: '❌ Saluran voting publik belum dikonfigurasi! Hubungi Admin untuk mengatur `/setup-suggestion`.',
        });
      }

      const sug = createSuggestion({
        guildId: interaction.guildId,
        channelId: targetChannel.id,
        authorId: interaction.user.id,
        authorTag: interaction.user.tag,
        authorAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
        isAnonymous,
        title,
        category,
        description,
        imageUrl,
        status: 'voting',
      });

      const embed = generateSuggestionEmbed(sug, {
        viewerIsStaff: false,
        threshold: serverConfig.suggestionUpvoteThreshold || 5,
      });
      const components = generateSuggestionButtons(sug.id, 'voting', 0, 0);

      try {
        const msg = await targetChannel.send({ embeds: [embed], components });

        let threadId = null;
        if (serverConfig.suggestionAutoThread !== false && typeof msg.startThread === 'function') {
          try {
            const thread = await msg.startThread({
              name: `💬 Diskusi #${sug.id}: ${title.slice(0, 50)}`,
              autoArchiveDuration: 1440,
              reason: `Diskusi Komunitas #${sug.id}`,
            });
            threadId = thread.id;
            await thread.send({
              content: `👋 **Selamat datang di Ruang Diskusi Ide #${sug.id}!** Berikan opini atau masukan Anda secara santun.`,
            }).catch(() => {});
          } catch (_) {}
        }

        updateSuggestion(sug.id, { messageId: msg.id, threadId });

        if (threadId) {
          const updatedEmbed = generateSuggestionEmbed({ ...sug, messageId: msg.id, threadId }, {
            viewerIsStaff: false,
            threshold: serverConfig.suggestionUpvoteThreshold || 5,
          });
          await msg.edit({ embeds: [updatedEmbed] }).catch(() => {});
        }

        setSuggestionCooldown(interaction.guildId, interaction.user.id);

        const catEmoji = getCategoryEmoji(category);
        const anonNotice = isAnonymous ? '\n🕵️ *Dipublikasikan dalam Mode Anonim.*' : '';

        const replyEmbed = new EmbedBuilder()
          .setColor('#10B981')
          .setTitle('🎉 Ide Berhasil Dipublikasikan!')
          .setDescription(
            `Ide Anda telah resmi dibuka untuk pemungutan suara di <#${targetChannel.id}>!\n\n` +
            `📌 **ID Usulan:** \`#${sug.id}\`\n` +
            `🏷️ **Kategori:** ${catEmoji} \`${category}\`\n` +
            `📝 **Judul:** **${title}**\n` +
            `🔗 **Tautan:** [Buka Pesan Voting](https://discord.com/channels/${interaction.guildId}/${targetChannel.id}/${msg.id})${anonNotice}`
          )
          .setFooter({ text: 'Silhouette Suggestions' })
          .setTimestamp();

        return interaction.editReply({ embeds: [replyEmbed] });
      } catch (err) {
        return interaction.editReply({ content: `❌ Gagal memposting saran: ${err.message}` });
      }
    }

    // ==========================================
    // 3. SUBCOMMAND: LIST
    // ==========================================
    if (sub === 'list') {
      const statusFilter = interaction.options.getString('status');
      const categoryFilter = interaction.options.getString('kategori');

      const list = getSuggestionsByGuild(interaction.guildId, {
        status: statusFilter || undefined,
        category: categoryFilter || undefined,
      });

      if (list.length === 0) {
        return interaction.reply({
          content: '📭 Tidak ada usulan / saran yang cocok dengan filter yang dipilih.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const statusBadges = {
        review: '⏳ Review',
        voting: '🗳️ Voting',
        considered: '🟡 Pertimbangan',
        accepted: '🟢 Diterima',
        implemented: '🚀 Rilis',
        rejected: '🔴 Ditolak',
        duplicate: '📑 Duplikat',
      };

      const top10 = list.slice(0, 10);
      const lines = top10.map((s) => {
        const up = s.upvotes?.length || 0;
        const down = s.downvotes?.length || 0;
        const badge = statusBadges[s.status] || s.status;
        const author = s.isAnonymous ? '*Anonim*' : `<@${s.authorId}>`;
        const catEmoji = getCategoryEmoji(s.category);
        const link = s.channelId && s.messageId ? ` • [Pesan](https://discord.com/channels/${s.guildId}/${s.channelId}/${s.messageId})` : '';
        return `• **#${s.id} [${badge}]** **${s.title}**\n  └ ${catEmoji} \`${s.category}\` • Oleh: ${author} • 👍 ${up} 👎 ${down}${link}`;
      });

      const embed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle(`📋 Daftar Saran Server (${list.length} Total)`)
        .setDescription(lines.join('\n\n'))
        .setFooter({ text: `Menampilkan ${top10.length} dari ${list.length} usulan • Gunakan /suggest view <id> untuk detail` })
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    // ==========================================
    // 4. SUBCOMMAND: VIEW
    // ==========================================
    if (sub === 'view') {
      const sugId = interaction.options.getString('id').replace('#', '').trim();
      const sug = getSuggestion(sugId);

      if (!sug || sug.guildId !== interaction.guildId) {
        return interaction.reply({
          content: `❌ Saran dengan ID **#${sugId}** tidak ditemukan di server ini.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const isStaff =
        interaction.member?.permissions?.has('ManageGuild') ||
        interaction.member?.permissions?.has('Administrator') ||
        (serverConfig.suggestionStaffRole && interaction.member?.roles?.cache?.has(serverConfig.suggestionStaffRole));

      const embed = generateSuggestionEmbed(sug, {
        viewerIsStaff: isStaff,
        threshold: serverConfig.suggestionUpvoteThreshold || 5,
      });

      return interaction.reply({ embeds: [embed] });
    }

    // ==========================================
    // 5. SUBCOMMAND: MY
    // ==========================================
    if (sub === 'my') {
      const myList = getSuggestionsByUser(interaction.guildId, interaction.user.id);

      if (myList.length === 0) {
        return interaction.reply({
          content: '📭 Anda belum pernah mengirimkan saran di server ini. Gunakan `/suggest buat` atau `/suggest form` untuk mulai!',
          flags: MessageFlags.Ephemeral,
        });
      }

      const statusLabels = {
        review: '⏳ Menunggu Tinjauan Staf',
        voting: '🗳️ Sedang Voting Publik',
        considered: '🟡 Sedang Dipertimbangkan',
        accepted: '🟢 Diterima & Disetujui',
        implemented: '🚀 Selesai Diimplementasikan',
        rejected: '🔴 Ditolak',
        duplicate: '📑 Duplikat',
      };

      const lines = myList.slice(0, 10).map((s) => {
        const up = s.upvotes?.length || 0;
        const down = s.downvotes?.length || 0;
        const status = statusLabels[s.status] || s.status;
        const catEmoji = getCategoryEmoji(s.category);
        const note = s.moderatorNote ? `\n  └ 📝 Catatan Staf: *"${s.moderatorNote}"*` : '';
        return `• **#${s.id}: ${s.title}** (${catEmoji} \`${s.category}\`)\n  └ Status: **${status}** • Dukungan: 👍 ${up} | 👎 ${down}${note}`;
      });

      const embed = new EmbedBuilder()
        .setColor('#38BDF8')
        .setTitle(`📝 Riwayat Usulan Saya (${myList.length} Total)`)
        .setDescription(lines.join('\n\n'))
        .setFooter({ text: 'Silhouette Suggestions • Terima kasih atas kontribusi Anda!' })
        .setTimestamp();

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 6. SUBCOMMAND: BATALKAN
    // ==========================================
    if (sub === 'batalkan') {
      const sugId = interaction.options.getString('id').replace('#', '').trim();
      const sug = getSuggestion(sugId);

      if (!sug || sug.guildId !== interaction.guildId) {
        return interaction.reply({
          content: `❌ Saran dengan ID **#${sugId}** tidak ditemukan.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (sug.authorId !== interaction.user.id) {
        return interaction.reply({
          content: '⛔ Anda hanya dapat membatalkan saran milik Anda sendiri!',
          flags: MessageFlags.Ephemeral,
        });
      }

      if (sug.status !== 'review') {
        return interaction.reply({
          content: `⚠️ Usulan ini sudah berstatus **${sug.status.toUpperCase()}** dan tidak dapat dibatalkan secara sepihak. Hubungi staf jika ingin menarik usulan.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      // Hapus pesan review staf jika ada
      if (sug.staffChannelId && sug.staffMessageId) {
        try {
          const staffChan = await getGuildChannel(interaction.guild, sug.staffChannelId);
          if (staffChan) {
            const staffMsg = await staffChan.messages.fetch(sug.staffMessageId).catch(() => null);
            if (staffMsg) await staffMsg.delete().catch(() => {});
          }
        } catch (_) {}
      }

      deleteSuggestion(sugId);

      return interaction.reply({
        content: `✅ Usulan **#${sugId}** ("${sug.title}") berhasil dibatalkan dan ditarik dari antrean tinjauan.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
