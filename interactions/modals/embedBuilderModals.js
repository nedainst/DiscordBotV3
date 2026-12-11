const {
  getOrCreateDraft,
  saveDraft,
  buildStudioView,
  resolveColor,
  resolveDirectMediaUrl,
  importJsonIntoDraft,
} = require('../../utils/embedBuilderStudio.js');
const { saveGuildPreset } = require('../../utils/embedPresetManager.js');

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
    'embed_modal_savepreset',
    'embed_modal_json',
  ],

  async execute(interaction) {
    await interaction.deferUpdate().catch(() => {});
    const draft = getOrCreateDraft(interaction.guildId, interaction.user.id);
    const id = interaction.customId;

    // 1. Teks, Judul, URL Judul, & Pesan Luar
    if (id === 'embed_modal_text') {
      const title = interaction.fields.getTextInputValue('input_embed_title')?.trim();
      const titleUrl = interaction.fields.getTextInputValue('input_embed_title_url')?.trim();
      const desc = interaction.fields.getTextInputValue('input_embed_desc')?.trim();
      const content = interaction.fields.getTextInputValue('input_embed_content')?.trim();

      draft.title = title || '';
      draft.titleUrl = titleUrl || null;
      draft.description = desc || '';
      draft.content = content || '';
      draft.notice = 'Judul dan deskripsi berhasil diperbarui!';
      saveDraft(draft);
    }

    // 2. Warna Tepi Embed
    if (id === 'embed_modal_color') {
      const colorInput = interaction.fields.getTextInputValue('input_embed_color')?.trim();
      draft.color = resolveColor(colorInput);
      draft.notice = `Warna tepi diubah menjadi: \`${draft.color}\``;
      saveDraft(draft);
    }

    // 3. Banner Foto / GIF Utama
    if (id === 'embed_modal_image') {
      const imgUrl = interaction.fields.getTextInputValue('input_embed_image')?.trim();
      if (!imgUrl) {
        draft.image = null;
        draft.notice = 'Banner gambar telah dikosongkan.';
      } else {
        const resolved = await resolveDirectMediaUrl(imgUrl);
        if (resolved) {
          draft.image = resolved;
          draft.notice = resolved.includes('tenor.com')
            ? 'Animasi Tenor GIF berhasil dipasang pada Banner!'
            : 'Banner gambar berhasil diperbarui!';
        } else {
          draft.image = null;
          draft.notice = '⚠️ Tautan gambar/GIF tidak valid. Coba ketik kata kunci contoh: "rules".';
        }
      }
      saveDraft(draft);
    }

    // 4. Thumbnail Foto / GIF Kanan Atas
    if (id === 'embed_modal_thumb') {
      const thumbUrl = interaction.fields.getTextInputValue('input_embed_thumb')?.trim();
      if (!thumbUrl) {
        draft.thumbnail = null;
        draft.notice = 'Thumbnail telah dikosongkan.';
      } else {
        const resolved = await resolveDirectMediaUrl(thumbUrl);
        if (resolved) {
          draft.thumbnail = resolved;
          draft.notice = resolved.includes('tenor.com')
            ? 'Animasi Tenor GIF berhasil dipasang pada Thumbnail!'
            : 'Thumbnail berhasil diperbarui!';
        } else {
          draft.thumbnail = null;
          draft.notice = '⚠️ Tautan thumbnail tidak valid atau kedaluwarsa.';
        }
      }
      saveDraft(draft);
    }

    // 5. Tombol Link (Buttons)
    if (id === 'embed_modal_buttons') {
      const rawLines = interaction.fields.getTextInputValue('input_embed_buttons')?.trim();
      draft.buttons = [];

      if (rawLines) {
        const lines = rawLines.split('\n').filter((l) => l.trim().length > 0);
        for (const line of lines.slice(0, 5)) {
          const parts = line.split('|').map((p) => p.trim());
          const label = parts[0];
          const url = parts[1];
          const emoji = parts[2] || null;

          if (label && url && url.startsWith('http')) {
            draft.buttons.push({
              label: label.slice(0, 80),
              url: url.slice(0, 500),
              emoji: emoji ? emoji.slice(0, 20) : null,
            });
          }
        }
        draft.notice = `Berhasil memasang ${draft.buttons.length} tombol link di bawah embed!`;
      } else {
        draft.notice = 'Semua tombol link telah dibersihkan.';
      }
      saveDraft(draft);
    }

    // 6. Author (Penulis)
    if (id === 'embed_modal_author') {
      const authorName = interaction.fields.getTextInputValue('input_embed_author_name')?.trim();
      const authorIcon = interaction.fields.getTextInputValue('input_embed_author_icon')?.trim();
      const authorUrl = interaction.fields.getTextInputValue('input_embed_author_url')?.trim();

      draft.authorName = authorName || '';
      draft.authorIcon = authorIcon ? await resolveDirectMediaUrl(authorIcon) : null;
      draft.authorUrl = authorUrl || null;
      draft.notice = 'Data Author (Penulis) berhasil diperbarui!';
      saveDraft(draft);
    }

    // 7. Footer & Waktu
    if (id === 'embed_modal_footer') {
      const footerText = interaction.fields.getTextInputValue('input_embed_footer_text')?.trim();
      const footerIcon = interaction.fields.getTextInputValue('input_embed_footer_icon')?.trim();
      const timeVal = interaction.fields.getTextInputValue('input_embed_timestamp')?.toLowerCase().trim();

      draft.footerText = footerText || '';
      draft.footerIcon = footerIcon ? await resolveDirectMediaUrl(footerIcon) : null;
      draft.timestamp = timeVal === 'ya' || timeVal === 'true' || timeVal === 'yes' || timeVal === '1';
      draft.notice = 'Footer & Waktu berhasil diperbarui!';
      saveDraft(draft);
    }

    // 8. Tambah Kolom Field
    if (id === 'embed_modal_addfield') {
      const fieldName = interaction.fields.getTextInputValue('input_field_name')?.trim();
      const fieldValue = interaction.fields.getTextInputValue('input_field_value')?.trim();
      const inlineVal = interaction.fields.getTextInputValue('input_field_inline')?.toLowerCase().trim();

      if (!draft.fields) draft.fields = [];
      if (fieldName && fieldValue && draft.fields.length < 25) {
        draft.fields.push({
          name: fieldName,
          value: fieldValue,
          inline: inlineVal === 'ya' || inlineVal === 'true' || inlineVal === 'yes' || inlineVal === '1',
        });
        draft.notice = `Kolom Field baru ke-${draft.fields.length} berhasil ditambahkan!`;
      }
      saveDraft(draft);
    }

    // 9. Simpan Preset Server
    if (id === 'embed_modal_savepreset') {
      const presetName = interaction.fields.getTextInputValue('input_preset_name')?.trim();
      if (presetName) {
        const saved = saveGuildPreset(interaction.guildId, presetName, draft, interaction.user.tag);
        draft.notice = `Preset berhasil disimpan ke server dengan nama: \`${saved.name}\`!`;
        saveDraft(draft);
      }
    }

    // 10. Import JSON
    if (id === 'embed_modal_json') {
      const rawJson = interaction.fields.getTextInputValue('input_embed_json')?.trim();
      try {
        importJsonIntoDraft(rawJson, draft);
        draft.notice = 'Format JSON berhasil diimpor ke dalam studio!';
      } catch (err) {
        draft.notice = `⚠️ Gagal mengimpor JSON: ${err.message}`;
      }
    }

    const studioView = buildStudioView(draft);
    return interaction.editReply(studioView);
  },
};
