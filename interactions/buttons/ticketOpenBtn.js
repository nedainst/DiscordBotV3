const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  UserSelectMenuBuilder,
  MessageFlags,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

const MODAL_META = {
  general: {
    title: '🎫 Buat Tiket Bantuan Umum',
    subjectPh: 'Contoh: Pertanyaan seputar role / server / acara',
    descPh: 'Jelaskan apa yang bisa kami bantu secara detail...',
  },
  partner: {
    title: '🤝 Pengajuan Kerjasama',
    subjectPh: 'Contoh: Partnership server / sponsorship event',
    descPh: 'Jelaskan profil server/proyek Anda dan bentuk kerjasama yang diharapkan...',
  },
  appeal: {
    title: '⚖️ Pengajuan Banding Sanksi',
    subjectPh: 'Contoh: Banding Warn / Timeout',
    descPh: 'Jelaskan kronologi dan alasan mengapa sanksi perlu ditinjau ulang...',
  },
  bug: {
    title: '🐛 Lapor Bug / Kendala Teknis',
    subjectPh: 'Contoh: Command / fitur tidak merespons',
    descPh: 'Jelaskan langkah kejadian, channel tempat terjadi, dan pesan error jika ada...',
  },
};

function openTicketFlow(interaction, category) {
  if (category === 'report') {
    const userSelect = new UserSelectMenuBuilder()
      .setCustomId('ticket_flow_report_user')
      .setPlaceholder('Pilih member yang ingin dilaporkan...')
      .setMinValues(1)
      .setMaxValues(1);

    return interaction.reply({
      embeds: [BotEmbed.info('🚨 Pelaporan Pelanggaran', 'Pilih pengguna di server ini yang ingin Anda laporkan sebelum mengisi detail pengaduan.')],
      components: [new ActionRowBuilder().addComponents(userSelect)],
      flags: MessageFlags.Ephemeral,
    });
  }

  const meta = MODAL_META[category] || MODAL_META.general;
  const modal = new ModalBuilder()
    .setCustomId(`ticket_create_modal|${category}`)
    .setTitle(meta.title);

  const subjectInput = new TextInputBuilder()
    .setCustomId('ticket_subject')
    .setLabel('Subjek / Topik Masalah')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder(meta.subjectPh)
    .setRequired(true)
    .setMinLength(3)
    .setMaxLength(100);

  const descInput = new TextInputBuilder()
    .setCustomId('ticket_description')
    .setLabel('Detail Keterangan & Keluhan')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder(meta.descPh)
    .setRequired(true)
    .setMinLength(10)
    .setMaxLength(1000);

  modal.addComponents(
    new ActionRowBuilder().addComponents(subjectInput),
    new ActionRowBuilder().addComponents(descInput)
  );

  return interaction.showModal(modal);
}

module.exports = {
  customId: 'ticket_open_btn',
  openTicketFlow,

  async execute(interaction) {
    const category = interaction.customId.split('|')[1] || 'general';
    return openTicketFlow(interaction, category);
  },
};
