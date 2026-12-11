const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const { getPanel } = require('../../utils/reactionRoleManager.js');

module.exports = {
  customId: 'rr_setup_edit_select',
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

    const roleId = interaction.values[0];
    const roleItem = panel.roles.find((r) => r.roleId === roleId);

    if (!roleItem) {
      return interaction.reply({
        content: '❌ Data role tidak ditemukan di dalam panel ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const guildRole = interaction.guild.roles.cache.get(roleId);
    const roleTitleName = guildRole ? guildRole.name : roleItem.roleName;

    // Buka Modal untuk kustomisasi / edit Role
    const modal = new ModalBuilder()
      .setCustomId(`rr_modal_edit_role|${panel.id}|${roleItem.roleId}`)
      .setTitle(`✏️ Edit Role @${roleTitleName.substring(0, 20)}`);

    const emojiInput = new TextInputBuilder()
      .setCustomId('emoji')
      .setLabel('Emoji (Unicode 🎮, custom <:tag:id>, nama)')
      .setStyle(TextInputStyle.Short)
      .setValue(roleItem.emoji || '✨')
      .setMaxLength(100)
      .setRequired(true);

    const labelInput = new TextInputBuilder()
      .setCustomId('label')
      .setLabel('Teks Label Tombol')
      .setStyle(TextInputStyle.Short)
      .setValue(roleItem.roleName || (guildRole ? guildRole.name : 'Role'))
      .setMaxLength(80)
      .setRequired(false);

    const styleInput = new TextInputBuilder()
      .setCustomId('style')
      .setLabel('Warna Tombol (Blurple / Green / Gray / Red)')
      .setStyle(TextInputStyle.Short)
      .setValue(roleItem.style || 'Primary')
      .setMaxLength(10)
      .setRequired(false);

    const descInput = new TextInputBuilder()
      .setCustomId('desc')
      .setLabel('Keterangan Singkat (untuk Mode Dropdown)')
      .setStyle(TextInputStyle.Short)
      .setValue(roleItem.description || '')
      .setMaxLength(100)
      .setRequired(false);

    modal.addComponents(
      new ActionRowBuilder().addComponents(emojiInput),
      new ActionRowBuilder().addComponents(labelInput),
      new ActionRowBuilder().addComponents(styleInput),
      new ActionRowBuilder().addComponents(descInput)
    );

    return interaction.showModal(modal);
  },
};
