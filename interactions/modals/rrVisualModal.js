const {
  MessageFlags,
  EmbedBuilder,
} = require('discord.js');
const {
  getPanel,
  updatePanel,
  buildStudioDashboard,
  syncLivePanelMessage,
} = require('../../utils/reactionRoleManager.js');

module.exports = {
  customId: 'rr_modal_visual',
  async execute(interaction, client) {
    const parts = interaction.customId.split('|');
    const panelId = parts[1];

    const panel = getPanel(panelId);
    if (!panel) {
      return interaction.reply({
        content: '⚠️ Draf panel ini tidak ditemukan atau telah kedaluwarsa.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const rawImageUrl = interaction.fields.getTextInputValue('imageUrl')?.trim() || '';
    const rawThumbUrl = interaction.fields.getTextInputValue('thumbnailUrl')?.trim() || '';

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // Validasi format URL jika diisi
    let imageUrl = null;
    if (rawImageUrl) {
      if (/^https?:\/\/.+/i.test(rawImageUrl)) {
        imageUrl = rawImageUrl;
      } else {
        return interaction.editReply({
          content: '❌ URL Banner tidak valid! Pastikan diawali dengan `http://` atau `https://`.',
        });
      }
    }

    let thumbnailUrl = null;
    if (rawThumbUrl) {
      if (/^https?:\/\/.+/i.test(rawThumbUrl)) {
        thumbnailUrl = rawThumbUrl;
      } else {
        return interaction.editReply({
          content: '❌ URL Thumbnail tidak valid! Pastikan diawali dengan `http://` atau `https://`.',
        });
      }
    }

    updatePanel(panelId, {
      imageUrl,
      thumbnailUrl,
    });

    if (panel.status === 'active' && panel.messageId) {
      await syncLivePanelMessage(panelId, interaction.guild, client).catch(() => {});
    }

    const updatedPanel = getPanel(panelId);
    const { studioEmbed, previewEmbed, components } = buildStudioDashboard(
      updatedPanel,
      interaction.guild
    );

    const syncNote = panel.status === 'active' ? ' dan disinkronkan ke pesan Discord' : '';
    return interaction.editReply({
      content: `✅ Pengaturan visual banner & thumbnail berhasil diperbarui${syncNote}!`,
      embeds: [studioEmbed, previewEmbed],
      components,
    });
  },
};
