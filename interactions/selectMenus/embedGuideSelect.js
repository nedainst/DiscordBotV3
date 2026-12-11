const { buildEmbedGuide } = require('../../utils/embedGuideBuilder.js');

module.exports = {
  customId: 'select_embed_guide',

  async execute(interaction) {
    const selectedVal = interaction.values?.[0] || 'guide_overview';
    const sectionKey = selectedVal.replace('guide_', '');

    const guidePayload = buildEmbedGuide(sectionKey);
    return interaction.update(guidePayload);
  },
};
