const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  UserSelectMenuBuilder,
  MessageFlags,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'ticket_open_btn',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const category = parts[1] || 'general';

    let modalTitle = '🎫 Buat Tiket Bantuan';
    let subjectPlaceholder = 'Contoh: Pertanyaan seputar role / bot / server';
    let descPlaceholder = 'Jelaskan apa yang bisa kami bantu secara detail...';

    if (category === 'report') {
      const userSelect = new UserSelectMenuBuilder()
        .setCustomId('ticket_flow_report_user')
        .setPlaceholder('Pilih Pengguna yang akan dilaporkan...')
        .setMinValues(1)
        .setMaxValues(1);

      return interaction.reply({
        embeds: [BotEmbed.info('🚨 Pelaporan Pelanggaran', 'Silakan pilih pengguna (member) di server ini yang ingin Anda laporkan sebelum mengisi detail pengaduan.')],
        components: [new ActionRowBuilder().addComponents(userSelect)],
        flags: MessageFlags.Ephemeral,
      });
    } else if (category === 'partner') {
      modalTitle = '🤝 Pengajuan Kerjasama';
      subjectPlaceholder = 'Contoh: Partnership server / sponsorship event';
      descPlaceholder = 'Jelaskan profil server/proyek Anda dan bentuk kerjasama yang diharapkan...';
    }

    const modal = new ModalBuilder()
      .setCustomId(`ticket_create_modal|${category}`)
      .setTitle(modalTitle);

    const subjectInput = new TextInputBuilder()
      .setCustomId('ticket_subject')
      .setLabel('Subjek / Topik Masalah')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder(subjectPlaceholder)
      .setRequired(true)
      .setMinLength(3)
      .setMaxLength(100);

    const descInput = new TextInputBuilder()
      .setCustomId('ticket_description')
      .setLabel('Detail Keterangan & Keluhan')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder(descPlaceholder)
      .setRequired(true)
      .setMinLength(10)
      .setMaxLength(1000);

    modal.addComponents(
      new ActionRowBuilder().addComponents(subjectInput),
      new ActionRowBuilder().addComponents(descInput)
    );

    return interaction.showModal(modal);
  },
};
