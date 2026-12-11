const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  PermissionFlagsBits,
  MessageFlags,
  AttachmentBuilder,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const {
  getOrCreateDraft,
  saveDraft,
  deleteDraft,
  buildStudioView,
  buildFinalMessage,
  resolveColor,
  exportDraftToJson,
} = require('../../utils/embedBuilderStudio.js');
const { buildEmbedGuide } = require('../../utils/embedGuideBuilder.js');

module.exports = {
  customId: [
    'embed_btn_text',
    'embed_btn_color',
    'embed_btn_image',
    'embed_btn_thumb',
    'embed_btn_buttons',
    'embed_btn_author',
    'embed_btn_footer',
    'embed_btn_addfield',
    'embed_btn_managefields',
    'embed_btn_savepreset',
    'embed_btn_json',
    'embed_btn_guide',
    'embed_btn_publish',
    'embed_btn_reset',
    'embed_btn_close',
  ],

  async execute(interaction) {
    const draft = getOrCreateDraft(interaction.guildId, interaction.user.id);

    // 1. Modal: Teks, Judul, URL Judul & Pesan Luar
    if (interaction.customId === 'embed_btn_text') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_text')
        .setTitle('📝 Atur Teks & Judul Embed');

      const titleInput = new TextInputBuilder()
        .setCustomId('input_embed_title')
        .setLabel('Judul Utama Embed')
        .setStyle(TextInputStyle.Short)
        .setValue(draft.title || '')
        .setMaxLength(250)
        .setRequired(false);

      const titleUrlInput = new TextInputBuilder()
        .setCustomId('input_embed_title_url')
        .setLabel('URL Link Judul (Opsional)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('https://...')
        .setValue(draft.titleUrl || '')
        .setRequired(false);

      const descInput = new TextInputBuilder()
        .setCustomId('input_embed_desc')
        .setLabel('Deskripsi Embed (Mendukung Markdown)')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(draft.description || '')
        .setMaxLength(3900)
        .setRequired(false);

      const contentInput = new TextInputBuilder()
        .setCustomId('input_embed_content')
        .setLabel('Pesan Luar Embed (Contoh: @everyone)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Pesan teks biasa di atas embed')
        .setValue(draft.content || '')
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(titleInput),
        new ActionRowBuilder().addComponents(titleUrlInput),
        new ActionRowBuilder().addComponents(descInput),
        new ActionRowBuilder().addComponents(contentInput)
      );

      return interaction.showModal(modal);
    }

    // 2. Modal: Warna Tepi (Hex / Preset)
    if (interaction.customId === 'embed_btn_color') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_color')
        .setTitle('🎨 Atur Warna Tepi Embed');

      const colorInput = new TextInputBuilder()
        .setCustomId('input_embed_color')
        .setLabel('Kode Hex Warna atau Nama Preset')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: #5865F2, #ED4245, blurple, emerald, gold, purple, cyan')
        .setValue(draft.color || '#5865F2')
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(colorInput));
      return interaction.showModal(modal);
    }

    // 3. Modal: Banner Foto / Animasi GIF Utama
    if (interaction.customId === 'embed_btn_image') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_image')
        .setTitle('🖼️ Banner Foto / GIF Utama');

      const imageInput = new TextInputBuilder()
        .setCustomId('input_embed_image')
        .setLabel('URL Gambar / Link Tenor / Kata Kunci')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Link Tenor/Giphy/gambar, atau ketik kata kunci contoh: "rules"')
        .setValue(draft.image || '')
        .setRequired(false);

      modal.addComponents(new ActionRowBuilder().addComponents(imageInput));
      return interaction.showModal(modal);
    }

    // 4. Modal: Thumbnail Foto / GIF Pojok Kanan
    if (interaction.customId === 'embed_btn_thumb') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_thumb')
        .setTitle('📷 Thumbnail Foto / GIF Pojok Kanan');

      const thumbInput = new TextInputBuilder()
        .setCustomId('input_embed_thumb')
        .setLabel('URL Thumbnail / Link Tenor / Kata Kunci')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Link Tenor/Giphy/gambar, atau ketik kata kunci contoh: "anime"')
        .setValue(draft.thumbnail || '')
        .setRequired(false);

      modal.addComponents(new ActionRowBuilder().addComponents(thumbInput));
      return interaction.showModal(modal);
    }

    // 5. Modal: Tombol Tautan (Link Buttons)
    if (interaction.customId === 'embed_btn_buttons') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_buttons')
        .setTitle('🔘 Pasang Tombol Link (Maksimal 5)');

      const existingButtonsText = (draft.buttons || [])
        .map((b) => `${b.label} | ${b.url}${b.emoji ? ` | ${b.emoji}` : ''}`)
        .join('\n');

      const buttonsInput = new TextInputBuilder()
        .setCustomId('input_embed_buttons')
        .setLabel('Format: Label | URL | Emoji (opsional)')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Website | https://komunitas.id | 🌐\nDiscord Partner | https://discord.gg/xyz | 🤝\nDonasi | https://saweria.co/xyz | ☕')
        .setValue(existingButtonsText)
        .setRequired(false)
        .setMaxLength(800);

      modal.addComponents(new ActionRowBuilder().addComponents(buttonsInput));
      return interaction.showModal(modal);
    }

    // 6. Modal: Author
    if (interaction.customId === 'embed_btn_author') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_author')
        .setTitle('👤 Atur Author (Penulis) Embed');

      const nameInput = new TextInputBuilder()
        .setCustomId('input_embed_author_name')
        .setLabel('Nama Author')
        .setStyle(TextInputStyle.Short)
        .setValue(draft.authorName || '')
        .setMaxLength(200)
        .setRequired(false);

      const iconInput = new TextInputBuilder()
        .setCustomId('input_embed_author_icon')
        .setLabel('URL Icon Author (Opsional)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('https://...')
        .setValue(draft.authorIcon || '')
        .setRequired(false);

      const urlInput = new TextInputBuilder()
        .setCustomId('input_embed_author_url')
        .setLabel('URL Link Author (Opsional)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('https://...')
        .setValue(draft.authorUrl || '')
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(nameInput),
        new ActionRowBuilder().addComponents(iconInput),
        new ActionRowBuilder().addComponents(urlInput)
      );

      return interaction.showModal(modal);
    }

    // 7. Modal: Footer & Waktu
    if (interaction.customId === 'embed_btn_footer') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_footer')
        .setTitle('👣 Atur Footer & Waktu Embed');

      const footerTextInput = new TextInputBuilder()
        .setCustomId('input_embed_footer_text')
        .setLabel('Teks Footer')
        .setStyle(TextInputStyle.Short)
        .setValue(draft.footerText || '')
        .setMaxLength(1000)
        .setRequired(false);

      const footerIconInput = new TextInputBuilder()
        .setCustomId('input_embed_footer_icon')
        .setLabel('URL Icon Footer (Opsional)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('https://...')
        .setValue(draft.footerIcon || '')
        .setRequired(false);

      const timestampInput = new TextInputBuilder()
        .setCustomId('input_embed_timestamp')
        .setLabel('Tampilkan Waktu / Timestamp? (ya / tidak)')
        .setStyle(TextInputStyle.Short)
        .setValue(draft.timestamp ? 'ya' : 'tidak')
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(footerTextInput),
        new ActionRowBuilder().addComponents(footerIconInput),
        new ActionRowBuilder().addComponents(timestampInput)
      );

      return interaction.showModal(modal);
    }

    // 8. Modal: Tambah Field
    if (interaction.customId === 'embed_btn_addfield') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_addfield')
        .setTitle('➕ Tambah Kolom Field Embed');

      const fieldNameInput = new TextInputBuilder()
        .setCustomId('input_field_name')
        .setLabel('Nama / Judul Kolom Field')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: Jadwal Acara / Syarat Ketentuan')
        .setMaxLength(250)
        .setRequired(true);

      const fieldValueInput = new TextInputBuilder()
        .setCustomId('input_field_value')
        .setLabel('Isi / Konten Field')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Isi informasi untuk kolom ini')
        .setMaxLength(1000)
        .setRequired(true);

      const inlineInput = new TextInputBuilder()
        .setCustomId('input_field_inline')
        .setLabel('Tampilan Sejajar (Inline)? (ya / tidak)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('ya / tidak (default: tidak)')
        .setValue('tidak')
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(fieldNameInput),
        new ActionRowBuilder().addComponents(fieldValueInput),
        new ActionRowBuilder().addComponents(inlineInput)
      );

      return interaction.showModal(modal);
    }

    // 9. Kelola / Hapus Field Interaktif
    if (interaction.customId === 'embed_btn_managefields') {
      if (!draft.fields || draft.fields.length === 0) {
        return interaction.reply({
          content: '⚠️ Belum ada kolom field yang ditambahkan ke embed ini.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const { StringSelectMenuBuilder, StringSelectMenuOptionBuilder } = require('discord.js');
      const menuOptions = draft.fields.map((f, idx) =>
        new StringSelectMenuOptionBuilder()
          .setValue(`field_${idx}`)
          .setLabel(`[#${idx + 1}] ${f.name.slice(0, 50)}`)
          .setDescription(f.value.slice(0, 80))
          .setEmoji('📌')
      );

      const fieldRow = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('embed_select_manage_field')
          .setPlaceholder('Pilih field yang ingin dihapus...')
          .addOptions(menuOptions)
      );

      return interaction.reply({
        content: '📋 **Kelola Kolom Field:** Pilih field dari daftar di bawah untuk menghapusnya dari embed.',
        components: [fieldRow],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 10. Modal: Simpan Preset Server
    if (interaction.customId === 'embed_btn_savepreset') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_savepreset')
        .setTitle('💾 Simpan Desain Embed Sebagai Preset');

      const nameInput = new TextInputBuilder()
        .setCustomId('input_preset_name')
        .setLabel('Nama Preset (Huruf, angka, dash)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('contoh: pengumuman-mingguan, info-booster')
        .setMaxLength(30)
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(nameInput));
      return interaction.showModal(modal);
    }

    // 11. Modal: JSON Import / Export
    if (interaction.customId === 'embed_btn_json') {
      const jsonExport = exportDraftToJson(draft);

      const modal = new ModalBuilder()
        .setCustomId('embed_modal_json')
        .setTitle('📥 Import / Export Discohook JSON');

      const jsonInput = new TextInputBuilder()
        .setCustomId('input_embed_json')
        .setLabel('Kode JSON Embed (Bisa dari Discohook)')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(jsonExport.slice(0, 3900))
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(jsonInput));
      return interaction.showModal(modal);
    }

    // 12. Panduan Lengkap
    if (interaction.customId === 'embed_btn_guide') {
      const guidePayload = buildEmbedGuide('overview');
      return interaction.reply({
        ...guidePayload,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 13. Reset Canvas
    if (interaction.customId === 'embed_btn_reset') {
      deleteDraft(interaction.guildId, interaction.user.id);
      const newDraft = getOrCreateDraft(interaction.guildId, interaction.user.id);
      const studioView = buildStudioView(newDraft);
      return interaction.update(studioView);
    }

    // 13. Tutup Studio
    if (interaction.customId === 'embed_btn_close') {
      deleteDraft(interaction.guildId, interaction.user.id);
      return interaction.update({
        content: '🔒 **Embed Builder Studio telah ditutup.** Draf Anda telah dibersihkan.',
        embeds: [],
        components: [],
      });
    }

    // 14. Publikasikan / Simpan Perubahan (Publish / Save Mode)
    if (interaction.customId === 'embed_btn_publish') {
      if (draft.isPublishing) {
        return interaction.reply({
          content: '⏳ Proses sedang berjalan, mohon tunggu...',
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      }
      draft.isPublishing = true;

      const isEditing = Boolean(draft.editMessageId && draft.editChannelId);
      const targetChannelId = isEditing
        ? draft.editChannelId
        : draft.targetChannelId || interaction.channelId;

      const targetChannel = interaction.guild.channels.cache.get(targetChannelId);

      if (!targetChannel) {
        draft.isPublishing = false;
        return interaction.reply({
          embeds: [BotEmbed.error('Saluran Tidak Ditemukan', 'Saluran tujuan pengiriman tidak valid atau sudah dihapus.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      // Verifikasi Izin Bot
      const botMember = interaction.guild.members.me;
      const permissions = targetChannel.permissionsFor(botMember);
      if (!permissions.has(PermissionFlagsBits.SendMessages) || !permissions.has(PermissionFlagsBits.EmbedLinks)) {
        draft.isPublishing = false;
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Izin Kurang',
              `Bot tidak memiliki izin **Send Messages** dan **Embed Links** di saluran ${targetChannel}!`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferUpdate();

      try {
        const finalMessage = await buildFinalMessage(draft);

        if (isEditing) {
          // Mode Edit Pesan yang Sudah Dikirim
          const existingMsg = await targetChannel.messages.fetch(draft.editMessageId).catch(() => null);
          if (!existingMsg) {
            draft.isPublishing = false;
            return interaction.editReply({
              content: `⚠️ Pesan target dengan ID \`${draft.editMessageId}\` tidak ditemukan atau sudah dihapus.`,
            });
          }

          if (existingMsg.author.id !== interaction.client.user.id) {
            draft.isPublishing = false;
            return interaction.editReply({
              content: '⛔ Bot hanya dapat mengedit pesan yang dikirimkan oleh bot itu sendiri!',
            });
          }

          await existingMsg.edit(finalMessage);
          deleteDraft(interaction.guildId, interaction.user.id);

          return interaction.editReply({
            content: `✅ **Pesan Embed Berhasil Diperbarui!**\nPesan di ${targetChannel} ([Buka Pesan](${existingMsg.url})) telah berhasil diubah secara live.`,
            embeds: [],
            components: [],
          });
        } else {
          // Mode Kirim Pesan Baru
          const sentMsg = await targetChannel.send(finalMessage);
          deleteDraft(interaction.guildId, interaction.user.id);

          return interaction.editReply({
            content: `✅ **Pesan Embed Berhasil Dipublikasikan!**\nEmbed telah dikirim ke saluran ${targetChannel} ([Lihat Pesan](${sentMsg.url})).`,
            embeds: [],
            components: [],
          });
        }
      } catch (err) {
        draft.isPublishing = false;
        return interaction.editReply({
          content: `❌ **Gagal Memproses Embed:** \`${err.message}\``,
        });
      }
    }
  },
};
