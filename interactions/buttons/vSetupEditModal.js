const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  customId: 'v_cfg_edit_modal',
  async execute(interaction) {
    const config = getServerConfig(interaction.guildId);

    const modal = new ModalBuilder()
      .setCustomId('v_setup_modal')
      .setTitle('Edit Tampilan Panel Voice');

    const titleInput = new TextInputBuilder()
      .setCustomId('txt_v_title')
      .setLabel('Judul Panel Voice')
      .setStyle(TextInputStyle.Short)
      .setValue(config.voicePanelTitle || '🎙️ Panel Pengaturan Voice Chat Pribadi')
      .setRequired(false)
      .setMaxLength(150);

    const descInput = new TextInputBuilder()
      .setCustomId('txt_v_desc')
      .setLabel('Deskripsi Panel Voice (Bisa Markdown)')
      .setStyle(TextInputStyle.Paragraph)
      .setValue(config.voicePanelDesc || 'Selamat datang di voice chat pribadi Anda! Panel pengaturan room ini bersifat rahasia dan hanya dapat diakses oleh pemilik.')
      .setRequired(false)
      .setMaxLength(2000);

    const footerInput = new TextInputBuilder()
      .setCustomId('txt_v_footer')
      .setLabel('Teks Footer')
      .setStyle(TextInputStyle.Short)
      .setValue(config.voicePanelFooter || 'Sistem Voice Chat Otomatis • Kendali Penuh Pemilik')
      .setRequired(false)
      .setMaxLength(100);

    const colorInput = new TextInputBuilder()
      .setCustomId('txt_v_color')
      .setLabel('Warna Aksen HEX (misal: #5865F2)')
      .setStyle(TextInputStyle.Short)
      .setValue(config.voicePanelColor || '#5865F2')
      .setRequired(false)
      .setMaxLength(7);

    modal.addComponents(
      new ActionRowBuilder().addComponents(titleInput),
      new ActionRowBuilder().addComponents(descInput),
      new ActionRowBuilder().addComponents(footerInput),
      new ActionRowBuilder().addComponents(colorInput)
    );

    return interaction.showModal(modal);
  },
};
