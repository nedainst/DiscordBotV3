const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  customId: 'verify_cfg_edit_text',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    const defaultTitle = `🛡️ Verifikasi Keamanan • ${interaction.guild.name}`;
    const defaultDesc =
      `Selamat datang di server **${interaction.guild.name}**!\n\n` +
      `Untuk menjaga keamanan komunitas dari spam dan serangan akun bot, silakan lakukan verifikasi singkat untuk membuka akses ke seluruh channel server.\n\n` +
      `**📌 Langkah Verifikasi:**\n` +
      `1. Klik tombol di bawah ini.\n` +
      `2. Selesaikan verifikasi yang muncul.\n` +
      `3. Akses server akan otomatis diberikan!`;

    const modal = new ModalBuilder()
      .setCustomId('verify_settings_modal')
      .setTitle('Kustomisasi Teks Panel Verifikasi');

    const titleInput = new TextInputBuilder()
      .setCustomId('panel_title')
      .setLabel('Judul Panel Embed')
      .setStyle(TextInputStyle.Short)
      .setValue(serverConfig.verifyTitle || defaultTitle)
      .setRequired(true)
      .setMaxLength(256);

    const descInput = new TextInputBuilder()
      .setCustomId('panel_desc')
      .setLabel('Deskripsi Panel (Bisa Format Markdown)')
      .setStyle(TextInputStyle.Paragraph)
      .setValue(serverConfig.verifyDesc || defaultDesc)
      .setRequired(true)
      .setMaxLength(4000);

    const buttonInput = new TextInputBuilder()
      .setCustomId('button_label')
      .setLabel('Teks Tombol Verifikasi')
      .setStyle(TextInputStyle.Short)
      .setValue(serverConfig.verifyButtonText || 'Mulai Verifikasi')
      .setRequired(true)
      .setMaxLength(80);

    const footerInput = new TextInputBuilder()
      .setCustomId('panel_footer')
      .setLabel('Footer Embed Panel')
      .setStyle(TextInputStyle.Short)
      .setValue(serverConfig.verifyFooter || `${interaction.guild.name} • Sistem Keamanan Terpadu`)
      .setRequired(false)
      .setMaxLength(150);

    const colorInput = new TextInputBuilder()
      .setCustomId('panel_color')
      .setLabel('Warna Aksen Embed (Hex Code)')
      .setStyle(TextInputStyle.Short)
      .setValue(serverConfig.verifyColor || '#5865F2')
      .setPlaceholder('#5865F2')
      .setRequired(false)
      .setMaxLength(7);

    modal.addComponents(
      new ActionRowBuilder().addComponents(titleInput),
      new ActionRowBuilder().addComponents(descInput),
      new ActionRowBuilder().addComponents(buttonInput),
      new ActionRowBuilder().addComponents(footerInput),
      new ActionRowBuilder().addComponents(colorInput)
    );

    await interaction.showModal(modal);
  },
};
