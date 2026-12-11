const { MessageFlags } = require('discord.js');
const {
  getPanel,
  removeRoleFromPanel,
  buildStudioDashboard,
  syncLivePanelMessage,
} = require('../../utils/reactionRoleManager.js');

module.exports = {
  customId: 'rr_setup_rem_select',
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

    const roleIdToRemove = interaction.values[0];
    removeRoleFromPanel(panelId, roleIdToRemove);

    await interaction.deferUpdate();

    if (panel.status === 'active' && panel.messageId) {
      await syncLivePanelMessage(panelId, interaction.guild, client);
    }

    const updatedPanel = getPanel(panelId);
    const { studioEmbed, previewEmbed, components } = buildStudioDashboard(
      updatedPanel,
      interaction.guild
    );

    const syncNote = panel.status === 'active' ? ' dan pesan Discord langsung diperbarui' : '';
    return interaction.editReply({
      content: `✅ Role <@&${roleIdToRemove}> berhasil dihapus dari panel${syncNote}! Silakan cek pratinjau terbaru di atas.`,
      embeds: [studioEmbed, previewEmbed],
      components,
    });
  },
};
