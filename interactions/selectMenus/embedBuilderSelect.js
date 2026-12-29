const {
  getOrCreateDraft,
  saveDraft,
  pushHistory,
  applyDataToDraft,
  buildStudioView,
  resolveColor,
  TEMPLATES,
} = require('../../utils/embedBuilderStudio.js');
const { getGuildPreset } = require('../../utils/embedPresetManager.js');

module.exports = {
  customId: [
    'embed_select_template',
    'embed_select_color',
    'embed_select_channel',
    'embed_select_quick_field',
    'embed_select_field_item',
    'embed_select_preset_item',
    'embed_select_manage_field',
  ],

  async execute(interaction) {
    const draft = getOrCreateDraft(interaction.guildId, interaction.user.id, interaction.channelId);
    const id = interaction.customId;
    const selectedValue = interaction.values?.[0];

    // 1. Terapkan Template Bawaan atau Preset Server
    if (id === 'embed_select_template' && selectedValue) {
      if (selectedValue.startsWith('preset:')) {
        const presetName = selectedValue.slice('preset:'.length);
        const preset = getGuildPreset(interaction.guildId, presetName);
        if (preset?.data) {
          applyDataToDraft(draft, preset.data, true);
          draft.notice = `Preset server "${preset.name}" berhasil diterapkan.`;
          saveDraft(draft);
        }
      } else {
        const template = TEMPLATES[selectedValue];
        if (template?.data) {
          applyDataToDraft(draft, template.data, true);
          draft.notice = `Template "${template.label}" diterapkan. Klik Undo jika ingin kembali.`;
          saveDraft(draft);
        }
      }
    }

    // 2. Pilih Warna Cepat (1-Klik)
    if (id === 'embed_select_color' && selectedValue) {
      pushHistory(draft);
      draft.color = resolveColor(selectedValue);
      draft.notice = `Warna tepi diubah menjadi \`${draft.color}\`.`;
      saveDraft(draft);
    }

    // 3. Pilih Saluran Tujuan Pengiriman
    if (id === 'embed_select_channel' && selectedValue) {
      draft.targetChannelId = selectedValue;
      draft.notice = `Saluran target diatur ke <#${selectedValue}>.`;
      saveDraft(draft);
    }

    // 4. Quick-Select Field dari Tab Struktur -> langsung buka Field Manager pada field tersebut
    if (id === 'embed_select_quick_field' && selectedValue !== undefined) {
      const idx = parseInt(selectedValue, 10);
      if (!Number.isNaN(idx) && draft.fields?.[idx]) {
        draft.selectedFieldIdx = idx;
        draft.view = 'fields';
        saveDraft(draft);
      }
    }

    // 5. Ganti Field Terpilih di dalam Field Manager
    if (id === 'embed_select_field_item' && selectedValue !== undefined) {
      const idx = parseInt(selectedValue, 10);
      if (!Number.isNaN(idx) && draft.fields?.[idx]) {
        draft.selectedFieldIdx = idx;
        saveDraft(draft);
      }
    }

    // 6. Ganti Preset Terpilih di dalam Preset Manager
    if (id === 'embed_select_preset_item' && selectedValue) {
      draft.selectedPresetName = selectedValue;
      saveDraft(draft);
    }

    // 7. Backward-compatibility untuk menu hapus field lama
    if (id === 'embed_select_manage_field' && selectedValue?.startsWith('field_')) {
      const idx = parseInt(selectedValue.replace('field_', ''), 10);
      if (!Number.isNaN(idx) && draft.fields?.[idx]) {
        pushHistory(draft);
        const [removed] = draft.fields.splice(idx, 1);
        draft.notice = `Field "${removed.name}" berhasil dihapus.`;
        saveDraft(draft);
      }
    }

    return interaction.update(buildStudioView(draft));
  },
};
