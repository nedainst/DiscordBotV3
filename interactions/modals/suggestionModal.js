const {
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const {
  createSuggestion,
  updateSuggestion,
  generateSuggestionEmbed,
  generateSuggestionButtons,
  generateStaffReviewEmbed,
  generateStaffReviewButtons,
  checkSuggestionCooldown,
  setSuggestionCooldown,
  clearSugDraft,
  getSuggestion,
  syncSuggestionPanelAfterPost,
  fetchChannelMessage,
  getGuildChannel,
  isValidImageUrl,
  getCategoryEmoji,
} = require('../../utils/suggestionManager.js');

module.exports = {
  customId: ['sug_flow_modal_submit', 'sug_create_modal', 'sug_edit_own_modal'],

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const serverConfig = getServerConfig(interaction.guildId);
    const parts = interaction.customId.split('|');

    // 0. Member mengedit judul/isi usulan miliknya sendiri
    if (parts[0] === 'sug_edit_own_modal') {
      const sugId = parts[1];
      const existing = getSuggestion(sugId);
      if (!existing || existing.authorId !== interaction.user.id) {
        return interaction.editReply({ content: '⚠️ Usulan tidak ditemukan atau bukan milik Anda.' });
      }
      if (!['review', 'voting', 'considered'].includes(existing.status)) {
        return interaction.editReply({ content: '🔒 Usulan yang sudah final tidak dapat diedit.' });
      }

      const newTitle = (interaction.fields.getTextInputValue('sug_title') || '').trim().slice(0, 100);
      const newDesc = (interaction.fields.getTextInputValue('sug_description') || '').trim().slice(0, 2000);
      const updated = updateSuggestion(sugId, { title: newTitle, description: newDesc });

      if (updated.channelId && updated.messageId) {
        const ch = await getGuildChannel(interaction.guild, updated.channelId);
        const msg = ch ? await fetchChannelMessage(ch, updated.messageId) : null;
        if (msg) {
          const emb = generateSuggestionEmbed(updated, {
            viewerIsStaff: false,
            threshold: serverConfig.suggestionUpvoteThreshold || 5,
          });
          await msg.edit({ embeds: [emb] }).catch(() => {});
        }
      }

      if (updated.staffChannelId && updated.staffMessageId) {
        const sch = await getGuildChannel(interaction.guild, updated.staffChannelId);
        const smsg = sch ? await fetchChannelMessage(sch, updated.staffMessageId) : null;
        if (smsg) {
          await smsg.edit({ embeds: [generateStaffReviewEmbed(updated)] }).catch(() => {});
        }
      }

      return interaction.editReply({
        content: `✅ Usulan **#${updated.id}** berhasil diperbarui menjadi **"${updated.title}"**!`,
      });
    }

    // 1. Pengecekan Cooldown Anti-Spam (Bypass untuk Administrator / Staff)
    const isStaffMember =
      interaction.member?.permissions?.has('ManageGuild') ||
      interaction.member?.permissions?.has('Administrator') ||
      (serverConfig.suggestionStaffRole && interaction.member?.roles?.cache?.has(serverConfig.suggestionStaffRole));

    if (!isStaffMember) {
      const cooldownSec = serverConfig.suggestionCooldownSec || 30;
      const cooldownCheck = checkSuggestionCooldown(interaction.guildId, interaction.user.id, cooldownSec);
      if (cooldownCheck.onCooldown) {
        return interaction.editReply({
          content: `⏳ **Perlindungan Anti-Spam Aktif!**\nMohon tunggu **${cooldownCheck.remainingSec} detik** lagi sebelum mengirimkan ide / saran berikutnya demi menjaga ketertiban server.`,
        });
      }
    }

    // 2. Ekstraksi Judul (fleksibel sug_title atau sug_flow_title)
    const title = (
      interaction.fields.fields.get('sug_title')?.value ||
      interaction.fields.fields.get('sug_flow_title')?.value ||
      ''
    ).trim();

    // 3. Ekstraksi Deskripsi (fleksibel sug_description atau sug_flow_description)
    const description = (
      interaction.fields.fields.get('sug_description')?.value ||
      interaction.fields.fields.get('sug_flow_description')?.value ||
      ''
    ).trim();

    if (!title || !description) {
      return interaction.editReply({
        content: '❌ Judul dan deskripsi saran tidak boleh kosong! Silakan isi formulir dengan lengkap.',
      });
    }

    // 4. Ekstraksi Kategori (dari parameter customId, atau input form)
    let category = parts[1] || interaction.fields.fields.get('sug_category')?.value || 'Umum';
    if (category === '_') category = 'Umum';
    category = category.trim();

    // 5. Ekstraksi Preferensi Anonim
    let isAnonymous = false;
    const rawAnonField = interaction.fields.fields.get('sug_anon')?.value?.trim().toLowerCase();
    if (rawAnonField) {
      isAnonymous = ['ya', 'yes', 'true', '1', 'anonim', 'anon', 'iya', 'y'].includes(rawAnonField);
    } else if (parts[2] !== undefined) {
      isAnonymous = parts[2] === 'true';
    }

    if (serverConfig.suggestionAllowAnonymous === false) {
      isAnonymous = false;
    }

    const priority = ['normal', 'important', 'urgent'].includes(parts[3]) ? parts[3] : 'normal';

    // 6. Ekstraksi & Validasi Gambar Lampiran
    const rawImage = (
      interaction.fields.fields.get('sug_image')?.value ||
      interaction.fields.fields.get('sug_flow_image')?.value ||
      ''
    ).trim();
    const imageUrl = isValidImageUrl(rawImage) ? rawImage : null;

    // 7. Saluran Staff & Saluran Voting Publik
    const staffChannel = await getGuildChannel(interaction.guild, serverConfig.suggestionStaffChannel);
    const publicVoteChannel = await getGuildChannel(
      interaction.guild,
      serverConfig.suggestionChannel || serverConfig.suggestionFormChannel
    );

    const directVoteMode = Boolean(serverConfig.suggestionDirectVote || !staffChannel);

    // ==========================================
    // SKENARIO 1: REVIEW STAF DULU (DEFAULT)
    // ==========================================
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
        priority,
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
        clearSugDraft(interaction.guildId, interaction.user.id);
        syncSuggestionPanelAfterPost(interaction.guild).catch(() => {});

        const catEmoji = getCategoryEmoji(category);
        const anonNotice = isAnonymous ? '\n🕵️ *Usulan ini dikirimkan dalam Mode Anonim. Nama Anda disamarkan dari publik.*' : '';

        const replyEmbed = new EmbedBuilder()
          .setColor('#8B5CF6')
          .setTitle('✅ Usulan Berhasil Diajukan!')
          .setDescription(
            `Terima kasih atas kontribusi Anda untuk server **${interaction.guild.name}**!\n\n` +
            `📌 **ID Usulan:** \`#${sug.id}\`\n` +
            `🏷️ **Kategori:** ${catEmoji} \`${category}\`\n` +
            `📝 **Judul:** **${title}**\n` +
            `⏳ **Status:** Menunggu Peninjauan Staf di <#${staffChannel.id}>${anonNotice}`
          )
          .setFooter({ text: 'Anda akan menerima notifikasi jika status usulan diperbarui.' })
          .setTimestamp();

        return interaction.editReply({ embeds: [replyEmbed] });
      } catch (err) {
        console.error('[SUGGESTION STAFF SEND ERROR]', err);
        return interaction.editReply({
          content: `❌ Gagal meneruskan usulan ke saluran review staf: ${err.message}`,
        });
      }
    }

    // ==========================================
    // SKENARIO 2: LANGSUNG VOTING PUBLIK
    // ==========================================
    const targetChannel =
      publicVoteChannel ||
      (await getGuildChannel(interaction.guild, interaction.channelId));

    if (!targetChannel) {
      return interaction.editReply({
        content: '❌ Saluran voting publik belum dikonfigurasi! Silakan hubungi Administrator untuk mengatur saluran lewat `/setup-suggestion`.',
      });
    }

    // Verifikasi izin bot di channel target
    const botPerms = targetChannel.permissionsFor(interaction.client.user);
    if (botPerms && (!botPerms.has('SendMessages') || !botPerms.has('EmbedLinks'))) {
      return interaction.editReply({
        content: `❌ Bot tidak memiliki izin **Kirim Pesan (Send Messages)** atau **Sematkan Tautan (Embed Links)** di saluran <#${targetChannel.id}>.`,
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
      priority,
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
      const msg = await targetChannel.send({
        embeds: [embed],
        components,
      });

      let threadId = null;
      if (serverConfig.suggestionAutoThread !== false && typeof msg.startThread === 'function') {
        try {
          const thread = await msg.startThread({
            name: `💬 Diskusi #${sug.id}: ${title.slice(0, 50)}`,
            autoArchiveDuration: 1440,
            reason: `Diskusi Komunitas untuk Ide #${sug.id}`,
          });
          threadId = thread.id;

          await thread.send({
            content:
              `👋 **Selamat datang di Ruang Diskusi Ide #${sug.id}!**\n` +
              `Bagikan opini, saran perbaikan, atau argumen Anda secara santun.\n` +
              `*Tetap patuhi aturan dan etika komunitas.*`,
          }).catch(() => {});
        } catch (tErr) {
          console.warn('[AUTO THREAD SUGGESTION WARN]', tErr.message);
        }
      }

      updateSuggestion(sug.id, {
        messageId: msg.id,
        threadId,
      });

      if (threadId) {
        const updatedSug = { ...sug, messageId: msg.id, threadId };
        const updatedEmbed = generateSuggestionEmbed(updatedSug, {
          viewerIsStaff: false,
          threshold: serverConfig.suggestionUpvoteThreshold || 5,
        });
        await msg.edit({ embeds: [updatedEmbed] }).catch(() => {});
      }

      setSuggestionCooldown(interaction.guildId, interaction.user.id);
      clearSugDraft(interaction.guildId, interaction.user.id);
      syncSuggestionPanelAfterPost(interaction.guild).catch(() => {});

      const catEmoji = getCategoryEmoji(category);
      const anonNotice = isAnonymous ? '\n🕵️ *Usulan ini dipublikasikan dalam Mode Anonim.*' : '';

      const replyEmbed = new EmbedBuilder()
        .setColor('#10B981')
        .setTitle('🎉 Ide Berhasil Dipublikasikan!')
        .setDescription(
          `Usulan Anda telah resmi diterbitkan ke <#${targetChannel.id}> untuk pemungutan suara seluruh anggota!\n\n` +
          `📌 **ID Usulan:** \`#${sug.id}\`\n` +
          `🏷️ **Kategori:** ${catEmoji} \`${category}\`\n` +
          `📝 **Judul:** **${title}**\n` +
          `🔗 **Pesan Voting:** [Klik di Sini](https://discord.com/channels/${interaction.guildId}/${targetChannel.id}/${msg.id})${anonNotice}`
        )
        .setFooter({ text: 'Silhouette Suggestions • Terima kasih atas kontribusi Anda!' })
        .setTimestamp();

      return interaction.editReply({ embeds: [replyEmbed] });
    } catch (err) {
      console.error('[SUGGESTION DIRECT SEND ERROR]', err);
      return interaction.editReply({
        content: `❌ Gagal memposting saran ke saluran publik: ${err.message}`,
      });
    }
  },
};
