const {
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  ActionRowBuilder,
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
  customId: ['rr_req_action', 'rr_req_role_select', 'rr_black_role_select'],
  async execute(interaction, client) {
    const parts = interaction.customId.split('|');
    const action = parts[0];
    const panelId = parts[1];

    const panel = getPanel(panelId);
    if (!panel) {
      return interaction.reply({
        content: '⚠️ Draf panel ini tidak ditemukan atau telah kedaluwarsa.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1. Menu Pilihan Tindakan (Required vs Blacklist vs Clear)
    if (action === 'rr_req_action') {
      const selected = interaction.values[0];

      if (selected === 'set_required') {
        const roleMenu = new RoleSelectMenuBuilder()
          .setCustomId(`rr_req_role_select|${panel.id}`)
          .setPlaceholder('🛡️ Pilih role prasyarat (wajib dimiliki)...')
          .setMinValues(1)
          .setMaxValues(5);

        return interaction.update({
          content: '🛡️ **Pilih role yang WAJIB dimiliki member** untuk dapat mengambil role dari panel ini (bisa pilih hingga 5 role):',
          components: [new ActionRowBuilder().addComponents(roleMenu)],
        });
      }

      if (selected === 'set_black') {
        const roleMenu = new RoleSelectMenuBuilder()
          .setCustomId(`rr_black_role_select|${panel.id}`)
          .setPlaceholder('🚫 Pilih role terlarang (blacklist)...')
          .setMinValues(1)
          .setMaxValues(5);

        return interaction.update({
          content: '🚫 **Pilih role yang DILARANG** mengambil role dari panel ini (bisa pilih hingga 5 role):',
          components: [new ActionRowBuilder().addComponents(roleMenu)],
        });
      }

      if (selected === 'clear_all') {
        updatePanel(panelId, {
          requiredRoles: [],
          blacklistedRoles: [],
        });

        if (panel.status === 'active' && panel.messageId) {
          await syncLivePanelMessage(panelId, interaction.guild, client).catch(() => {});
        }

        const updatedPanel = getPanel(panelId);
        const { studioEmbed, previewEmbed, components } = buildStudioDashboard(
          updatedPanel,
          interaction.guild
        );

        return interaction.update({
          content: '✅ Seluruh persyaratan dan larangan role telah dihapus dari panel ini.',
          embeds: [studioEmbed, previewEmbed],
          components,
        });
      }
    }

    // 2. Simpan Role Prasyarat (Required Roles)
    if (action === 'rr_req_role_select') {
      const selectedRoleIds = interaction.values || [];
      updatePanel(panelId, { requiredRoles: selectedRoleIds });

      if (panel.status === 'active' && panel.messageId) {
        await syncLivePanelMessage(panelId, interaction.guild, client).catch(() => {});
      }

      const updatedPanel = getPanel(panelId);
      const { studioEmbed, previewEmbed, components } = buildStudioDashboard(
        updatedPanel,
        interaction.guild
      );

      const names = selectedRoleIds.map((id) => `<@&${id}>`).join(', ');
      return interaction.update({
        content: `✅ Role prasyarat berhasil disimpan: ${names}`,
        embeds: [studioEmbed, previewEmbed],
        components,
      });
    }

    // 3. Simpan Role Terlarang (Blacklisted Roles)
    if (action === 'rr_black_role_select') {
      const selectedRoleIds = interaction.values || [];
      updatePanel(panelId, { blacklistedRoles: selectedRoleIds });

      if (panel.status === 'active' && panel.messageId) {
        await syncLivePanelMessage(panelId, interaction.guild, client).catch(() => {});
      }

      const updatedPanel = getPanel(panelId);
      const { studioEmbed, previewEmbed, components } = buildStudioDashboard(
        updatedPanel,
        interaction.guild
      );

      const names = selectedRoleIds.map((id) => `<@&${id}>`).join(', ');
      return interaction.update({
        content: `✅ Role terlarang (blacklist) berhasil disimpan: ${names}`,
        embeds: [studioEmbed, previewEmbed],
        components,
      });
    }
  },
};
