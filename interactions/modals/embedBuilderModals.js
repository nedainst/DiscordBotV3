const {
  getOrCreateDraft,
  saveDraft,
  pushHistory,
  loadMessageIntoDraft,
  buildStudioView,
  resolveColor,
  resolveDirectMediaUrl,
  importJsonIntoDraft,
} = require('../../utils/embedBuilderStudio.js');
const { saveGuildPreset } = require('../../utils/embedPresetManager.js');
const { isValidHttpUrl, sanitizeButtonEmoji } = require('../../utils/embedValidator.js');

module.exports = {
  customId: [
    'embed_modal_text',
    'embed_modal_color',
    'embed_modal_image',
    'embed_modal_thumb',
    'embed_modal_buttons',
    'embed_modal_author',
    'embed_modal_footer',
    'embed_modal_addfield',
    'embed_modal_editfield',
    'embed_modal_load_msg',
    'embed_modal_savepreset',
    'embed_modal_json',
  ],

  async execute(interaction) {
    await interaction.deferUpdate().catch(() => {});
    const draft = getOrCreateDraft(interaction.guildId, interaction.user.id, interaction.channelId);
    const id = interaction.customId;

    // 1. Judul, URL Judul, Deskripsi & Pesan Luar
    if (id === 'embed_modal_text') {
      pushHistory(draft);
      const title = interaction.fields.getTextInputValue('input_embed_title')?.trim();
      const titleUrl = interaction.fields.getTextInputValue('input_embed_title_url')?.trim();
      const desc = interaction.fields.getTextInputValue('input_embed_desc')?.trim();
      const content = interaction.fields.getTextInputValue('input_embed_content')?.trim();

      draft.title = title || '';
      draft.titleUrl = titleUrl && isValidHttpUrl(titleUrl) ? titleUrl : null;
      draft.description = desc || '';
      draft.content = content || '';
      draft.notice =
        titleUrl && !isValidHttpUrl(titleUrl)
          ? 'Teks diperbarui, tetapi URL judul diabaikan karena tidak diawali http/https.'
          : 'Judul dan deskripsi diperbarui.';
      saveDraft(draft);
    }

    // 2. Warna Kustom
    if (id === 'embed_modal_color') {
      pushHistory(draft);
      const colorInput = interaction.fields.getTextInputValue('input_embed_color')?.trim();
      draft.color = resolveColor(colorInput);
      draft.notice = `Warna tepi diubah menjadi \`${draft.color}\`.`;
      saveDraft(draft);
    }

    // 3. Banner Gambar / GIF
    if (id === 'embed_modal_image') {
      pushHistory(draft);
      const imgUrl = interaction.fields.getTextInputValue('input_embed_image')?.trim();
      if (!imgUrl) {
        draft.image = null;
        draft.notice = 'Banner gambar dikosongkan.';
      } else {
        const resolved = await resolveDirectMediaUrl(imgUrl);
        if (resolved) {
          draft.image = resolved;
          draft.notice = 'Banner gambar/GIF diperbarui.';
        } else {
          draft.notice = 'URL atau kata kunci banner tidak valid. Perubahan media dibatalkan.';
        }
      }
      saveDraft(draft);
    }

    // 4. Thumbnail
    if (id === 'embed_modal_thumb') {
      pushHistory(draft);
      const thumbUrl = interaction.fields.getTextInputValue('input_embed_thumb')?.trim();
      if (!thumbUrl) {
        draft.thumbnail = null;
        draft.notice = 'Thumbnail dikosongkan.';
      } else {
        const resolved = await resolveDirectMediaUrl(thumbUrl);
        if (resolved) {
          draft.thumbnail = resolved;
          draft.notice = 'Thumbnail diperbarui.';
        } else {
          draft.notice = 'URL atau kata kunci thumbnail tidak valid.';
        }
      }
      saveDraft(draft);
    }

    // 5. Tombol Link (validasi URL & emoji ketat agar bebas error Discord API)
    if (id === 'embed_modal_buttons') {
      pushHistory(draft);
      const rawLines = interaction.fields.getTextInputValue('input_embed_buttons')?.trim();
      draft.buttons = [];
      let skipped = 0;

      if (rawLines) {
        const lines = rawLines.split('\n').filter((l) => l.trim().length > 0);
        for (const line of lines.slice(0, 5)) {
          const parts = line.split('|').map((p) => p.trim());
          const label = parts[0];
          const url = parts[1];
          const emoji = sanitizeButtonEmoji(parts[2]);

          if (label && isValidHttpUrl(url)) {
            draft.buttons.push({
              label: label.slice(0, 80),
              url: url.slice(0, 500),
              emoji,
            });
          } else {
            skipped += 1;
          }
        }
        draft.notice =
          skipped > 0
            ? `${draft.buttons.length} tombol dipasang (${skipped} baris diabaikan karena format/URL tidak valid).`
            : `${draft.buttons.length} tombol tautan berhasil dipasang.`;
      } else {
        draft.notice = 'Seluruh tombol tautan dibersihkan.';
      }
      saveDraft(draft);
    }

    // 6. Author
    if (id === 'embed_modal_author') {
      pushHistory(draft);
      const authorName = interaction.fields.getTextInputValue('input_embed_author_name')?.trim();
      const authorIcon = interaction.fields.getTextInputValue('input_embed_author_icon')?.trim();
      const authorUrl = interaction.fields.getTextInputValue('input_embed_author_url')?.trim();

      draft.authorName = authorName || '';
      draft.authorIcon = authorIcon ? await resolveDirectMediaUrl(authorIcon) : null;
      draft.authorUrl = authorUrl && isValidHttpUrl(authorUrl) ? authorUrl : null;
      draft.notice = 'Author embed diperbarui.';
      saveDraft(draft);
    }

    // 7. Footer
    if (id === 'embed_modal_footer') {
      pushHistory(draft);
      const footerText = interaction.fields.getTextInputValue('input_embed_footer_text')?.trim();
      const footerIcon = interaction.fields.getTextInputValue('input_embed_footer_icon')?.trim();

      draft.footerText = footerText || '';
      draft.footerIcon = footerIcon ? await resolveDirectMediaUrl(footerIcon) : null;
      draft.notice = 'Footer embed diperbarui.';
      saveDraft(draft);
    }

    // 8. Tambah Field Baru
    if (id === 'embed_modal_addfield') {
      const fieldName = interaction.fields.getTextInputValue('input_field_name')?.trim();
      const fieldValue = interaction.fields.getTextInputValue('input_field_value')?.trim();
      const inlineVal = interaction.fields.getTextInputValue('input_field_inline')?.toLowerCase().trim();

      if (!Array.isArray(draft.fields)) draft.fields = [];
      if (fieldName && fieldValue && draft.fields.length < 25) {
        pushHistory(draft);
        draft.fields.push({
          name: fieldName.slice(0, 256),
          value: fieldValue.slice(0, 1024),
          inline: ['ya', 'true', 'yes', '1'].includes(inlineVal),
        });
        draft.selectedFieldIdx = draft.fields.length - 1;
        draft.notice = `Field #${draft.fields.length} berhasil ditambahkan.`;
        saveDraft(draft);
      }
    }

    // 9. Edit Field Terpilih (In-Place)
    if (id === 'embed_modal_editfield') {
      const idx = draft.selectedFieldIdx || 0;
      if (draft.fields?.[idx]) {
        const fieldName = interaction.fields.getTextInputValue('input_field_name')?.trim();
        const fieldValue = interaction.fields.getTextInputValue('input_field_value')?.trim();
        const inlineVal = interaction.fields.getTextInputValue('input_field_inline')?.toLowerCase().trim();

        if (fieldName && fieldValue) {
          pushHistory(draft);
          draft.fields[idx] = {
            name: fieldName.slice(0, 256),
            value: fieldValue.slice(0, 1024),
            inline: ['ya', 'true', 'yes', '1'].includes(inlineVal),
          };
          draft.notice = `Field #${idx + 1} berhasil diperbarui.`;
          saveDraft(draft);
        }
      }
    }

    // 10. Muat Pesan Bot via Link atau Message ID (Edit Live)
    if (id === 'embed_modal_load_msg') {
      const rawRef = interaction.fields.getTextInputValue('input_msg_ref')?.trim() || '';
      let channelId = interaction.channelId;
      let messageId = null;

      const linkMatch = rawRef.match(/channels\/\d+\/(\d+)\/(\d+)/);
      if (linkMatch) {
        channelId = linkMatch[1];
        messageId = linkMatch[2];
      } else if (/^\d{17,20}$/.test(rawRef)) {
        messageId = rawRef;
      }

      if (!messageId) {
        draft.notice = 'Format tautan atau Message ID tidak valid.';
      } else {
        const targetChan =
          interaction.guild.channels.cache.get(channelId) ||
          (await interaction.guild.channels.fetch(channelId).catch(() => null));
        const targetMsg = targetChan ? await targetChan.messages.fetch(messageId).catch(() => null) : null;

        if (!targetMsg) {
          draft.notice = 'Pesan tidak ditemukan di saluran tersebut.';
        } else if (targetMsg.author.id !== interaction.client.user.id) {
          draft.notice = 'Hanya pesan embed milik bot ini yang dapat diedit.';
        } else {
          loadMessageIntoDraft(targetMsg, draft);
        }
      }
      saveDraft(draft);
    }

    // 11. Simpan Preset Server
    if (id === 'embed_modal_savepreset') {
      const presetName = interaction.fields.getTextInputValue('input_preset_name')?.trim();
      if (presetName) {
        const saved = saveGuildPreset(interaction.guildId, presetName, draft, interaction.user.tag);
        draft.selectedPresetName = saved.name;
        draft.notice = `Preset server "${saved.name}" berhasil disimpan.`;
        saveDraft(draft);
      }
    }

    // 12. Import JSON
    if (id === 'embed_modal_json') {
      const rawJson = interaction.fields.getTextInputValue('input_embed_json')?.trim();
      try {
        importJsonIntoDraft(rawJson, draft);
        draft.view = 'studio';
        draft.notice = 'JSON berhasil diimpor ke kanvas studio.';
      } catch (err) {
        draft.notice = `Gagal mengimpor JSON: ${err.message}`;
      }
    }

    return interaction.editReply(buildStudioView(draft));
  },
};
