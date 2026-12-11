const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const { getPanel } = require('../../utils/reactionRoleManager.js');

module.exports = {
  customId: 'rr_setup_role_select',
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
    const role = interaction.guild.roles.cache.get(roleId);

    if (!role) {
      return interaction.reply({
        content: '❌ Role yang dipilih tidak ditemukan.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const botMember = interaction.guild.members.me;

    // Proteksi Hierarki
    if (role.position >= botMember.roles.highest.position) {
      return interaction.reply({
        content: `⚠️ Role **${role.name}** berada di atas atau sejajar dengan posisi role bot! Pindahkan posisi role bot lebih tinggi di server settings agar bot dapat membagikannya.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // Proteksi Managed Role
    if (role.managed) {
      return interaction.reply({
        content: `⚠️ Role **${role.name}** adalah role integrasi otomatis dan tidak dapat dibagikan.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // Buka Modal untuk kustomisasi Emoji & Teks Tombol
    const modal = new ModalBuilder()
      .setCustomId(`rr_modal_add|${panel.id}|${role.id}`)
      .setTitle(`✨ Kustomisasi Role @${role.name.substring(0, 20)}`);

    const emojiInput = new TextInputBuilder()
      .setCustomId('emoji')
      .setLabel('Emoji (Unicode 🎮, custom <:vip:123..>, nama)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Contoh: 🎮 atau <:custom:123456789> atau nama emoji server')
      .setValue('✨')
      .setMaxLength(100)
      .setRequired(true);

    const labelInput = new TextInputBuilder()
      .setCustomId('label')
      .setLabel('Teks Label Tombol (Kosongkan = Nama Role)')
      .setStyle(TextInputStyle.Short)
      .setValue(role.name)
      .setMaxLength(80)
      .setRequired(false);

    const styleInput = new TextInputBuilder()
      .setCustomId('style')
      .setLabel('Warna Tombol (Blurple / Green / Gray / Red)')
      .setStyle(TextInputStyle.Short)
      .setValue('Blurple')
      .setMaxLength(10)
      .setRequired(false);

    const descInput = new TextInputBuilder()
      .setCustomId('desc')
      .setLabel('Keterangan Singkat (untuk Mode Dropdown)')
      .setStyle(TextInputStyle.Short)
      .setValue(`Dapatkan akses role @${role.name}`)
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
