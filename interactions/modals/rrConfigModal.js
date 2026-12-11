const { MessageFlags } = require('discord.js');
const {
  getPanel,
  updatePanel,
  buildStudioDashboard,
  syncLivePanelMessage,
} = require('../../utils/reactionRoleManager.js');

module.exports = {
  customId: 'rr_modal_cfg',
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

    const title = interaction.fields.getTextInputValue('title')?.trim() || panel.title;
    const desc = interaction.fields.getTextInputValue('desc')?.trim() || panel.description;
    let color = interaction.fields.getTextInputValue('color')?.trim() || panel.color;

    // Respons instan dalam hitungan milidetik agar tidak terkena timeout Discord 3 detik
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // Validasi hex color
    if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
      color = panel.color || '#5865F2';
    }

    updatePanel(panelId, {
      title,
      description: desc,
      color,
    });

    if (panel.status === 'active' && panel.messageId) {
      await syncLivePanelMessage(panelId, interaction.guild, client);
    }

    const updatedPanel = getPanel(panelId);
    const { studioEmbed, previewEmbed, components } = buildStudioDashboard(
      updatedPanel,
      interaction.guild
    );

    const syncNote = panel.status === 'active' ? ' dan disinkronkan ke pesan Discord' : '';
    return interaction.editReply({
      content: `✅ Pengaturan judul, deskripsi, dan warna berhasil diperbarui${syncNote}!`,
      embeds: [studioEmbed, previewEmbed],
      components,
    });
  },
};
