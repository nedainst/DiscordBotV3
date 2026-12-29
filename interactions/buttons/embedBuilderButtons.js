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
  createDefaultDraft,
  pushHistory,
  undoDraft,
  applyDataToDraft,
  buildStudioView,
  buildFinalMessage,
  exportDraftToJson,
} = require('../../utils/embedBuilderStudio.js');
const { getGuildPreset, deleteGuildPreset } = require('../../utils/embedPresetManager.js');
const { validateEmbedPayload } = require('../../utils/embedValidator.js');
const { buildEmbedGuide } = require('../../utils/embedGuideBuilder.js');

module.exports = {
  customId: [
    'embed_tab',
    'embed_btn_undo',
    'embed_btn_text',
    'embed_btn_color',
    'embed_btn_image',
    'embed_btn_thumb',
    'embed_btn_server_icon',
    'embed_btn_clear_media',
    'embed_btn_buttons',
    'embed_btn_author',
    'embed_btn_footer',
    'embed_btn_toggle_timestamp',
    'embed_btn_load_msg',
    'embed_btn_addfield',
    'embed_btn_managefields',
    'embed_btn_clear_fields',
    'embed_btn_savepreset',
    'embed_btn_manage_presets',
    'embed_btn_json',
    'embed_btn_export_json',
    'embed_btn_guide',
    'embed_btn_preview_final',
    'embed_btn_clone_new',
    'embed_btn_publish',
    'embed_btn_reset',
    'embed_btn_close',
    'embed_btn_back_studio',
    'embed_field_edit',
    'embed_field_toggle_inline',
    'embed_field_up',
    'embed_field_down',
    'embed_field_delete',
    'embed_preset_load',
    'embed_preset_delete',
  ],

  async execute(interaction) {
    const [baseId, param] = interaction.customId.split('|');
    const draft = getOrCreateDraft(interaction.guildId, interaction.user.id, interaction.channelId);

    // 1. Pindah Tab Workspace
    if (baseId === 'embed_tab') {
      if (['content', 'style', 'structure', 'tools'].includes(param)) {
        draft.activeTab = param;
        draft.view = 'studio';
        saveDraft(draft);
      }
      return interaction.update(buildStudioView(draft));
    }

    // 2. Kembali ke Tampilan Utama Studio
    if (baseId === 'embed_btn_back_studio') {
      draft.view = 'studio';
      saveDraft(draft);
      return interaction.update(buildStudioView(draft));
    }

    // 3. Undo Perubahan Terakhir
    if (baseId === 'embed_btn_undo') {
      if (!undoDraft(draft)) {
        draft.notice = 'Tidak ada riwayat perubahan untuk dikembalikan.';
      }
      return interaction.update(buildStudioView(draft));
    }

    // 4. Toggle Timestamp 1-Klik
    if (baseId === 'embed_btn_toggle_timestamp') {
      pushHistory(draft);
      draft.timestamp = !draft.timestamp;
      draft.notice = `Timestamp diubah menjadi ${draft.timestamp ? 'Aktif' : 'Nonaktif'}.`;
      saveDraft(draft);
      return interaction.update(buildStudioView(draft));
    }

    // 5. Pakai Ikon Server sebagai Thumbnail (1-Klik)
    if (baseId === 'embed_btn_server_icon') {
      const iconUrl = interaction.guild?.iconURL({ extension: 'png', size: 512 });
      if (!iconUrl) {
        draft.notice = 'Server ini belum memiliki ikon.';
        return interaction.update(buildStudioView(draft));
      }
      pushHistory(draft);
      draft.thumbnail = iconUrl;
      draft.notice = 'Ikon server dipasang sebagai Thumbnail.';
      saveDraft(draft);
      return interaction.update(buildStudioView(draft));
    }

    // 6. Hapus Semua Media
    if (baseId === 'embed_btn_clear_media') {
      pushHistory(draft);
      draft.image = null;
      draft.thumbnail = null;
      draft.notice = 'Banner dan Thumbnail berhasil dibersihkan.';
      saveDraft(draft);
      return interaction.update(buildStudioView(draft));
    }

    // 7. Hapus Semua Field
    if (baseId === 'embed_btn_clear_fields') {
      pushHistory(draft);
      draft.fields = [];
      draft.selectedFieldIdx = 0;
      draft.notice = 'Seluruh field embed telah dihapus.';
      saveDraft(draft);
      return interaction.update(buildStudioView(draft));
    }

    // 8. Kloning Mode Edit menjadi Pesan Baru
    if (baseId === 'embed_btn_clone_new') {
      draft.editMessageId = null;
      draft.editChannelId = null;
      draft.notice = 'Beralih ke Mode Kirim Baru dengan salinan konten saat ini.';
      saveDraft(draft);
      return interaction.update(buildStudioView(draft));
    }

    // 9. Masuk ke Sub-View: Kelola Field (In-Place)
    if (baseId === 'embed_btn_managefields') {
      if (!draft.fields || draft.fields.length === 0) {
        draft.notice = 'Belum ada field untuk dikelola.';
        return interaction.update(buildStudioView(draft));
      }
      draft.view = 'fields';
      draft.selectedFieldIdx = Math.max(0, Math.min(draft.selectedFieldIdx || 0, draft.fields.length - 1));
      saveDraft(draft);
      return interaction.update(buildStudioView(draft));
    }

    // 10. Aksi Sub-View Field Manager
    if (baseId === 'embed_field_toggle_inline') {
      const idx = draft.selectedFieldIdx || 0;
      if (draft.fields?.[idx]) {
        pushHistory(draft);
        draft.fields[idx].inline = !draft.fields[idx].inline;
        draft.notice = `Field #${idx + 1} diubah ke mode ${draft.fields[idx].inline ? 'Inline' : 'Baris Penuh'}.`;
        saveDraft(draft);
      }
      return interaction.update(buildStudioView(draft));
    }

    if (baseId === 'embed_field_up') {
      const idx = draft.selectedFieldIdx || 0;
      if (idx > 0 && draft.fields?.[idx]) {
        pushHistory(draft);
        [draft.fields[idx - 1], draft.fields[idx]] = [draft.fields[idx], draft.fields[idx - 1]];
        draft.selectedFieldIdx = idx - 1;
        draft.notice = `Field dipindahkan ke posisi #${idx}.`;
        saveDraft(draft);
      }
      return interaction.update(buildStudioView(draft));
    }

    if (baseId === 'embed_field_down') {
      const idx = draft.selectedFieldIdx || 0;
      if (draft.fields && idx < draft.fields.length - 1) {
        pushHistory(draft);
        [draft.fields[idx + 1], draft.fields[idx]] = [draft.fields[idx], draft.fields[idx + 1]];
        draft.selectedFieldIdx = idx + 1;
        draft.notice = `Field dipindahkan ke posisi #${idx + 2}.`;
        saveDraft(draft);
      }
      return interaction.update(buildStudioView(draft));
    }

    if (baseId === 'embed_field_delete') {
      const idx = draft.selectedFieldIdx || 0;
      if (draft.fields?.[idx]) {
        pushHistory(draft);
        const [removed] = draft.fields.splice(idx, 1);
        draft.selectedFieldIdx = Math.max(0, Math.min(idx, draft.fields.length - 1));
        if (draft.fields.length === 0) draft.view = 'studio';
        draft.notice = `Field "${removed.name.slice(0, 40)}" berhasil dihapus.`;
        saveDraft(draft);
      }
      return interaction.update(buildStudioView(draft));
    }

    if (baseId === 'embed_field_edit') {
      const idx = draft.selectedFieldIdx || 0;
      const target = draft.fields?.[idx];
      if (!target) {
        draft.view = 'studio';
        return interaction.update(buildStudioView(draft));
      }

      const modal = new ModalBuilder()
        .setCustomId('embed_modal_editfield')
        .setTitle(`Edit Field #${idx + 1}`);

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_field_name')
            .setLabel('Judul Field')
            .setStyle(TextInputStyle.Short)
            .setValue(target.name.slice(0, 256))
            .setMaxLength(256)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_field_value')
            .setLabel('Isi Field')
            .setStyle(TextInputStyle.Paragraph)
            .setValue(target.value.slice(0, 1024))
            .setMaxLength(1024)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_field_inline')
            .setLabel('Tampilan Inline? (ya / tidak)')
            .setStyle(TextInputStyle.Short)
            .setValue(target.inline ? 'ya' : 'tidak')
            .setRequired(false)
        )
      );
      return interaction.showModal(modal);
    }

    // 11. Masuk & Aksi Sub-View Preset Server (In-Place)
    if (baseId === 'embed_btn_manage_presets') {
      draft.view = 'presets';
      saveDraft(draft);
      return interaction.update(buildStudioView(draft));
    }

    if (baseId === 'embed_preset_load') {
      const preset = draft.selectedPresetName
        ? getGuildPreset(interaction.guildId, draft.selectedPresetName)
        : null;
      if (!preset) {
        draft.notice = 'Preset tidak ditemukan.';
        return interaction.update(buildStudioView(draft));
      }
      applyDataToDraft(draft, preset.data, true);
      draft.view = 'studio';
      draft.notice = `Preset server "${preset.name}" berhasil dimuat ke kanvas.`;
      saveDraft(draft);
      return interaction.update(buildStudioView(draft));
    }

    if (baseId === 'embed_preset_delete') {
      const name = draft.selectedPresetName;
      if (name && deleteGuildPreset(interaction.guildId, name)) {
        draft.selectedPresetName = null;
        draft.notice = `Preset server "${name}" berhasil dihapus.`;
      } else {
        draft.notice = 'Gagal menghapus preset.';
      }
      saveDraft(draft);
      return interaction.update(buildStudioView(draft));
    }

    // 12. Modal: Judul, URL Judul, Deskripsi & Pesan Luar
    if (baseId === 'embed_btn_text') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_text')
        .setTitle('Atur Judul & Deskripsi Embed');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_title')
            .setLabel('Judul Embed')
            .setStyle(TextInputStyle.Short)
            .setValue((draft.title || '').slice(0, 256))
            .setMaxLength(256)
            .setRequired(false)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_title_url')
            .setLabel('URL Tautan Judul (Opsional)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('https://...')
            .setValue(draft.titleUrl || '')
            .setRequired(false)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_desc')
            .setLabel('Deskripsi (Mendukung Markdown)')
            .setStyle(TextInputStyle.Paragraph)
            .setValue((draft.description || '').slice(0, 4000))
            .setMaxLength(4000)
            .setRequired(false)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_content')
            .setLabel('Pesan Luar Embed (Opsional)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Contoh: @everyone atau @Role')
            .setValue((draft.content || '').slice(0, 1000))
            .setRequired(false)
        )
      );
      return interaction.showModal(modal);
    }

    // 13. Modal: Warna Kustom
    if (baseId === 'embed_btn_color') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_color')
        .setTitle('Atur Warna Tepi Embed');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_color')
            .setLabel('Kode Hex atau Nama Warna')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Contoh: #5865F2, #2B2D31, emerald, crimson, gold')
            .setValue(draft.color || '#2B2D31')
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    // 14. Modal: Banner
    if (baseId === 'embed_btn_image') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_image')
        .setTitle('Banner Gambar / GIF');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_image')
            .setLabel('URL Gambar / Tenor / Kata Kunci')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Kosongkan untuk menghapus banner')
            .setValue(draft.image || '')
            .setRequired(false)
        )
      );
      return interaction.showModal(modal);
    }

    // 15. Modal: Thumbnail
    if (baseId === 'embed_btn_thumb') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_thumb')
        .setTitle('Thumbnail Pojok Kanan');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_thumb')
            .setLabel('URL Thumbnail / Tenor / Kata Kunci')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Kosongkan untuk menghapus thumbnail')
            .setValue(draft.thumbnail || '')
            .setRequired(false)
        )
      );
      return interaction.showModal(modal);
    }

    // 16. Modal: Tombol Link
    if (baseId === 'embed_btn_buttons') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_buttons')
        .setTitle('Tombol Tautan (Maksimal 5)');

      const existing = (draft.buttons || [])
        .map((b) => `${b.label} | ${b.url}${b.emoji ? ` | ${b.emoji}` : ''}`)
        .join('\n');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_buttons')
            .setLabel('Format per baris: Label | URL | Emoji')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('Website | https://contoh.id\nDokumentasi | https://docs.contoh.id')
            .setValue(existing)
            .setMaxLength(1000)
            .setRequired(false)
        )
      );
      return interaction.showModal(modal);
    }

    // 17. Modal: Author
    if (baseId === 'embed_btn_author') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_author')
        .setTitle('Atur Author Embed');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_author_name')
            .setLabel('Nama Author')
            .setStyle(TextInputStyle.Short)
            .setValue((draft.authorName || '').slice(0, 256))
            .setMaxLength(256)
            .setRequired(false)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_author_icon')
            .setLabel('URL Ikon Author (Opsional)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('https://...')
            .setValue(draft.authorIcon || '')
            .setRequired(false)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_author_url')
            .setLabel('URL Tautan Author (Opsional)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('https://...')
            .setValue(draft.authorUrl || '')
            .setRequired(false)
        )
      );
      return interaction.showModal(modal);
    }

    // 18. Modal: Footer
    if (baseId === 'embed_btn_footer') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_footer')
        .setTitle('Atur Footer Embed');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_footer_text')
            .setLabel('Teks Footer')
            .setStyle(TextInputStyle.Short)
            .setValue((draft.footerText || '').slice(0, 1000))
            .setMaxLength(1000)
            .setRequired(false)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_footer_icon')
            .setLabel('URL Ikon Footer (Opsional)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('https://...')
            .setValue(draft.footerIcon || '')
            .setRequired(false)
        )
      );
      return interaction.showModal(modal);
    }

    // 19. Modal: Muat Pesan Bot untuk Diedit Live
    if (baseId === 'embed_btn_load_msg') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_load_msg')
        .setTitle('Muat Pesan Bot untuk Diedit');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_msg_ref')
            .setLabel('Tautan Pesan Discord atau Message ID')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('https://discord.com/channels/.../... atau ID pesan di channel ini')
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    // 20. Modal: Tambah Field
    if (baseId === 'embed_btn_addfield') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_addfield')
        .setTitle('Tambah Field Embed');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_field_name')
            .setLabel('Judul Field')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Contoh: Jadwal Acara')
            .setMaxLength(256)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_field_value')
            .setLabel('Isi Field')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('Tulis isi kolom ini...')
            .setMaxLength(1024)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_field_inline')
            .setLabel('Tampilan Inline? (ya / tidak)')
            .setStyle(TextInputStyle.Short)
            .setValue('tidak')
            .setRequired(false)
        )
      );
      return interaction.showModal(modal);
    }

    // 21. Modal: Simpan Preset Server
    if (baseId === 'embed_btn_savepreset') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_savepreset')
        .setTitle('Simpan Sebagai Preset Server');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_preset_name')
            .setLabel('Nama Preset (huruf, angka, dash)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Contoh: pengumuman-mingguan')
            .setMaxLength(32)
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    // 22. Modal: Import JSON
    if (baseId === 'embed_btn_json') {
      const modal = new ModalBuilder()
        .setCustomId('embed_modal_json')
        .setTitle('Import JSON (Discohook / API)');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('input_embed_json')
            .setLabel('Tempelkan Kode JSON Embed')
            .setStyle(TextInputStyle.Paragraph)
            .setValue(exportDraftToJson(draft).slice(0, 3900))
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    // 23. Export JSON sebagai file .json unduhan
    if (baseId === 'embed_btn_export_json') {
      const jsonStr = exportDraftToJson(draft);
      const attachment = new AttachmentBuilder(Buffer.from(jsonStr, 'utf-8'), {
        name: `embed-export-${Date.now()}.json`,
      });
      return interaction.reply({
        content: 'File konfigurasi JSON embed (kompatibel dengan Discohook & Discord API):',
        files: [attachment],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 24. Pratinjau Akhir 1:1 (termasuk Tombol Link asli)
    if (baseId === 'embed_btn_preview_final') {
      const validation = validateEmbedPayload(draft);
      if (!validation.valid) {
        return interaction.reply({
          embeds: [BotEmbed.error('Validasi Gagal', validation.errors.join('\n'))],
          flags: MessageFlags.Ephemeral,
        });
      }
      const payload = await buildFinalMessage(draft);
      return interaction.reply({
        ...payload,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 25. Panduan
    if (baseId === 'embed_btn_guide') {
      return interaction.reply({
        ...buildEmbedGuide('overview'),
        flags: MessageFlags.Ephemeral,
      });
    }

    // 26. Reset Kanvas (tersimpan ke Undo stack agar aman)
    if (baseId === 'embed_btn_reset') {
      pushHistory(draft);
      const fresh = createDefaultDraft(interaction.guildId, interaction.user.id, draft.targetChannelId);
      draft.title = fresh.title;
      draft.titleUrl = null;
      draft.description = fresh.description;
      draft.color = fresh.color;
      draft.authorName = '';
      draft.authorIcon = null;
      draft.authorUrl = null;
      draft.thumbnail = null;
      draft.image = null;
      draft.footerText = '';
      draft.footerIcon = null;
      draft.timestamp = true;
      draft.fields = [];
      draft.buttons = [];
      draft.content = '';
      draft.editMessageId = null;
      draft.editChannelId = null;
      draft.view = 'studio';
      draft.notice = 'Kanvas direset. Klik Undo jika ingin mengembalikan desain sebelumnya.';
      saveDraft(draft);
      return interaction.update(buildStudioView(draft));
    }

    // 27. Tutup Studio
    if (baseId === 'embed_btn_close') {
      deleteDraft(interaction.guildId, interaction.user.id);
      return interaction.update({
        content: 'Embed Builder Studio ditutup dan draf dibersihkan.',
        embeds: [],
        components: [],
      });
    }

    // 28. Publikasikan / Simpan Perubahan
    if (baseId === 'embed_btn_publish') {
      if (draft.isPublishing) {
        return interaction.reply({
          content: 'Pengiriman sedang diproses, mohon tunggu sebentar.',
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      }

      const validation = validateEmbedPayload(draft);
      if (!validation.valid) {
        return interaction.reply({
          embeds: [BotEmbed.error('Embed Belum Valid', validation.errors.join('\n'))],
          flags: MessageFlags.Ephemeral,
        });
      }

      draft.isPublishing = true;

      const isEditing = Boolean(draft.editMessageId && draft.editChannelId);
      const targetChannelId = isEditing
        ? draft.editChannelId
        : draft.targetChannelId || interaction.channelId;

      const targetChannel =
        interaction.guild.channels.cache.get(targetChannelId) ||
        (await interaction.guild.channels.fetch(targetChannelId).catch(() => null));

      if (!targetChannel) {
        draft.isPublishing = false;
        return interaction.reply({
          embeds: [BotEmbed.error('Saluran Tidak Ditemukan', 'Saluran tujuan tidak valid atau sudah dihapus.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const permissions = targetChannel.permissionsFor(interaction.guild.members.me);
      if (!permissions?.has(PermissionFlagsBits.SendMessages) || !permissions?.has(PermissionFlagsBits.EmbedLinks)) {
        draft.isPublishing = false;
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Izin Tidak Cukup',
              `Bot memerlukan izin **Send Messages** dan **Embed Links** di ${targetChannel}.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferUpdate();

      try {
        const finalMessage = await buildFinalMessage(draft);

        if (isEditing) {
          const existingMsg = await targetChannel.messages.fetch(draft.editMessageId).catch(() => null);
          if (!existingMsg) {
            draft.isPublishing = false;
            return interaction.editReply({
              content: `Pesan dengan ID \`${draft.editMessageId}\` tidak ditemukan atau sudah dihapus.`,
            });
          }

          if (existingMsg.author.id !== interaction.client.user.id) {
            draft.isPublishing = false;
            return interaction.editReply({
              content: 'Bot hanya dapat mengedit pesan yang dikirim oleh bot ini sendiri.',
            });
          }

          await existingMsg.edit(finalMessage);
          deleteDraft(interaction.guildId, interaction.user.id);

          return interaction.editReply({
            content: `Pesan embed di ${targetChannel} berhasil diperbarui ([Buka Pesan](${existingMsg.url})).`,
            embeds: [],
            components: [],
          });
        }

        const sentMsg = await targetChannel.send(finalMessage);
        deleteDraft(interaction.guildId, interaction.user.id);

        return interaction.editReply({
          content: `Embed berhasil dipublikasikan ke ${targetChannel} ([Lihat Pesan](${sentMsg.url})).`,
          embeds: [],
          components: [],
        });
      } catch (err) {
        draft.isPublishing = false;
        draft.notice = `Gagal mengirim: ${err.message}`;
        return interaction.editReply(buildStudioView(draft));
      }
    }
  },
};
