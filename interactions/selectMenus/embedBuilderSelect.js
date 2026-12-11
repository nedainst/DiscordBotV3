const {
  getOrCreateDraft,
  saveDraft,
  buildStudioView,
  TEMPLATES,
} = require('../../utils/embedBuilderStudio.js');

module.exports = {
  customId: ['embed_select_template', 'embed_select_channel', 'embed_select_manage_field'],

  async execute(interaction) {
    const draft = getOrCreateDraft(interaction.guildId, interaction.user.id);
    const id = interaction.customId;

    // 1. Terapkan Template Preset Siap Pakai
    if (id === 'embed_select_template') {
      const templateKey = interaction.values?.[0];
      const template = TEMPLATES[templateKey];

      if (template && template.data) {
        draft.title = template.data.title;
        draft.titleUrl = template.data.titleUrl;
        draft.description = template.data.description;
        draft.color = template.data.color;
        draft.authorName = template.data.authorName;
        draft.authorIcon = template.data.authorIcon;
        draft.authorUrl = template.data.authorUrl;
        draft.thumbnail = template.data.thumbnail;
        draft.image = template.data.image;
        draft.footerText = template.data.footerText;
        draft.footerIcon = template.data.footerIcon;
        draft.timestamp = template.data.timestamp;
        draft.fields = JSON.parse(JSON.stringify(template.data.fields || []));
        draft.content = template.data.content || '';
        draft.buttons = JSON.parse(JSON.stringify(template.data.buttons || []));
        draft.notice = `Template "${template.label}" berhasil diterapkan!`;
        saveDraft(draft);
      }
    }

    // 2. Pilih Saluran Target Pengiriman
    if (id === 'embed_select_channel') {
      const selectedChannelId = interaction.values?.[0];
      if (selectedChannelId) {
        draft.targetChannelId = selectedChannelId;
        draft.notice = `Saluran pengiriman disetel ke: <#${selectedChannelId}>`;
        saveDraft(draft);
      }
    }

    // 3. Kelola / Hapus Field Spesifik
    if (id === 'embed_select_manage_field') {
      const selectedValue = interaction.values?.[0];
      if (selectedValue && selectedValue.startsWith('field_')) {
        const fieldIdx = parseInt(selectedValue.replace('field_', ''), 10);
        if (!isNaN(fieldIdx) && draft.fields && draft.fields[fieldIdx]) {
          const removed = draft.fields.splice(fieldIdx, 1);
          draft.notice = `Kolom Field "${removed[0]?.name || ''}" berhasil dihapus.`;
          saveDraft(draft);

          return interaction.reply({
            content: `🗑️ Kolom Field **"${removed[0]?.name}"** telah dihapus dari embed.`,
            ephemeral: true,
          });
        }
      }
    }

    const studioView = buildStudioView(draft);
    return interaction.update(studioView);
  },
};
