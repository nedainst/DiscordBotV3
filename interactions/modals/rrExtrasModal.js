const {
  MessageFlags,
} = require('discord.js');
const {
  getPanel,
  updatePanel,
  buildStudioDashboard,
  syncLivePanelMessage,
} = require('../../utils/reactionRoleManager.js');

module.exports = {
  customId: 'rr_modal_extras',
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

    const maxSelectInput = interaction.fields.getTextInputValue('maxSelect')?.trim() || '';
    const dmNotifyInput = interaction.fields.getTextInputValue('dmNotify')?.trim().toLowerCase() || '';
    const showCounterInput = interaction.fields.getTextInputValue('showCounter')?.trim().toLowerCase() || '';
    const customFooterInput = interaction.fields.getTextInputValue('customFooter')?.trim() || '';
    let allowResetInput = '';
    try {
      allowResetInput = interaction.fields.getTextInputValue('allowReset')?.trim().toLowerCase() || '';
    } catch (_) {}

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // Parse maxSelect
    let maxSelect = null;
    if (maxSelectInput && !['0', 'bebas', 'none', '-'].includes(maxSelectInput)) {
      const parsed = parseInt(maxSelectInput, 10);
      if (!isNaN(parsed) && parsed > 0) {
        maxSelect = Math.min(25, parsed);
      }
    }

    // Parse dmNotify
    let dmNotify = panel.dmNotify;
    if (['ya', 'yes', 'aktif', '1', 'true', 'on'].includes(dmNotifyInput)) {
      dmNotify = true;
    } else if (['tidak', 'no', 'nonaktif', '0', 'false', 'off'].includes(dmNotifyInput)) {
      dmNotify = false;
    }

    // Parse showCounter
    let showMemberCount = panel.showMemberCount;
    if (['ya', 'yes', 'aktif', '1', 'true', 'on'].includes(showCounterInput)) {
      showMemberCount = true;
    } else if (['tidak', 'no', 'nonaktif', '0', 'false', 'off'].includes(showCounterInput)) {
      showMemberCount = false;
    }

    // Parse allowReset
    let allowResetButton = panel.allowResetButton !== undefined ? panel.allowResetButton : true;
    if (['ya', 'yes', 'aktif', '1', 'true', 'on'].includes(allowResetInput)) {
      allowResetButton = true;
    } else if (['tidak', 'no', 'nonaktif', '0', 'false', 'off'].includes(allowResetInput)) {
      allowResetButton = false;
    }

    updatePanel(panelId, {
      maxSelect,
      dmNotify,
      showMemberCount,
      allowResetButton,
      customFooter: customFooterInput || null,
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
      content: `✅ Opsi ekstra (limit pemilihan, notifikasi DM, counter anggota, footer) berhasil diperbarui${syncNote}!`,
      embeds: [studioEmbed, previewEmbed],
      components,
    });
  },
};
