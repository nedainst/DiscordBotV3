const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  customId: 'ticket_cfg_edit_modal',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    const defaultDesc =
      `Selamat datang di layanan bantuan resmi **${interaction.guild.name}**!\n\n` +
      `Butuh bantuan dari tim moderator, ingin melaporkan pelanggaran, atau mengajukan kerjasama?\n` +
      `Silakan klik salah satu tombol di bawah ini. Anda akan diminta mengisi **formulir modal singkat**, lalu sistem akan membuatkan **ruang percakapan privat khusus** bersama staff kami.\n\n` +
      `> 🔒 *Percakapan di dalam tiket bersifat rahasia dan hanya dapat diakses oleh Anda dan tim Staff/Admin.*`;

    const modal = new ModalBuilder()
      .setCustomId('ticket_setup_modal')
      .setTitle('⚙️ Atur Tampilan Panel Tiket');

    const titleInput = new TextInputBuilder()
      .setCustomId('txt_ticket_title')
      .setLabel('Judul Panel Embed')
      .setStyle(TextInputStyle.Short)
      .setValue(serverConfig.ticketTitle || '📩 Pusat Layanan & Tiket Bantuan Server')
      .setRequired(true)
      .setMaxLength(150);

    const descInput = new TextInputBuilder()
      .setCustomId('txt_ticket_desc')
      .setLabel('Deskripsi Panel (Bisa Format Markdown)')
      .setStyle(TextInputStyle.Paragraph)
      .setValue(serverConfig.ticketDesc || defaultDesc)
      .setRequired(true)
      .setMaxLength(3000);

    const footerInput = new TextInputBuilder()
      .setCustomId('txt_ticket_footer')
      .setLabel('Teks Footer Embed (Opsional)')
      .setStyle(TextInputStyle.Short)
      .setValue(serverConfig.ticketFooter || `${interaction.guild.name} • Sistem Tiket Terpadu`)
      .setRequired(false)
      .setMaxLength(100);

    const colorInput = new TextInputBuilder()
      .setCustomId('txt_ticket_color')
      .setLabel('Kode Warna Hex Aksen (Contoh: #5865F2)')
      .setStyle(TextInputStyle.Short)
      .setValue(serverConfig.ticketColor || '#5865F2')
      .setRequired(false)
      .setMaxLength(7);

    modal.addComponents(
      new ActionRowBuilder().addComponents(titleInput),
      new ActionRowBuilder().addComponents(descInput),
      new ActionRowBuilder().addComponents(footerInput),
      new ActionRowBuilder().addComponents(colorInput)
    );

    await interaction.showModal(modal);
  },
};
