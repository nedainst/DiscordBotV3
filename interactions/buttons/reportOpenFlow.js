const {
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  UserSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const config = require('../../config.json');

/**
 * Multi-Step Interactive Report Flow
 * Step 1: Pilih target user via UserSelectMenu
 * Step 2: Pilih kategori via StringSelectMenu
 * Step 3: Modal untuk detail & bukti (hanya teks murni)
 */
module.exports = {
  customId: [
    'btn_report_start_flow',
    'report_open_flow',
    'btn_report_cancel_flow',
  ],

  async execute(interaction) {
    if (interaction.customId === 'btn_report_cancel_flow') {
      return interaction.update({
        content: '❌ Proses pelaporan dibatalkan.',
        embeds: [],
        components: [],
      });
    }

    // Step 1: Tampilkan embed dengan User Select + Category Select
    const embed = new EmbedBuilder()
      .setColor(config.colors.danger || '#ED4245')
      .setTitle('🚨 Formulir Laporan Pelanggaran — Langkah 1')
      .setDescription(
        `Silakan pilih **member yang ingin dilaporkan** dan **kategori pelanggaran** dari menu dropdown di bawah.\n\n` +
        `> 🔒 *Laporan Anda bersifat rahasia dan hanya dapat dilihat oleh tim staff/moderator.*\n` +
        `> 💡 *Setelah memilih, klik tombol **Lanjut ke Detail** untuk mengisi keterangan.*`
      )
      .addFields(
        { name: '👤 Target Terlapor', value: '`Belum dipilih — Pilih dari dropdown di bawah`', inline: true },
        { name: '⚖️ Kategori Pelanggaran', value: '`Belum dipilih — Pilih dari dropdown di bawah`', inline: true }
      )
      .setFooter({ text: 'Formulir Laporan Interaktif • Langkah 1 dari 2' })
      .setTimestamp();

    // Row 1: User Select Menu
    const userSelect = new UserSelectMenuBuilder()
      .setCustomId('report_flow_select_user')
      .setPlaceholder('👤 Pilih member yang ingin dilaporkan...')
      .setMinValues(1)
      .setMaxValues(1);

    // Row 2: Category Select Menu
    const categorySelect = new StringSelectMenuBuilder()
      .setCustomId('report_flow_select_category')
      .setPlaceholder('⚖️ Pilih kategori pelanggaran...')
      .addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel('Spam / Promosi Ilegal / DM Promo')
          .setValue('spam')
          .setDescription('Penyebaran spam, iklan, atau promosi tanpa izin')
          .setEmoji('📢'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Pelecehan / Toxic / Bullying')
          .setValue('harassment')
          .setDescription('Kata kasar, intimidasi, atau pelecehan verbal')
          .setEmoji('🤬'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Penipuan / Phishing / Scam')
          .setValue('scam')
          .setDescription('Percobaan penipuan, link phishing, atau akun palsu')
          .setEmoji('🚨'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Konten NSFW / SARA')
          .setValue('nsfw')
          .setDescription('Konten tidak senonoh, pornografi, atau SARA')
          .setEmoji('🔞'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Pelanggaran Aturan Server')
          .setValue('rules')
          .setDescription('Melanggar peraturan atau ketentuan server')
          .setEmoji('📜'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Pelanggaran Lainnya')
          .setValue('other')
          .setDescription('Jenis pelanggaran di luar kategori di atas')
          .setEmoji('❓')
      );

    // Row 3: Action Buttons
    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('report_flow_btn_next')
        .setLabel('Lanjut ke Detail & Bukti')
        .setStyle(ButtonStyle.Success)
        .setEmoji('📝')
        .setDisabled(true), // Disabled sampai user & category terpilih
      new ButtonBuilder()
        .setCustomId('btn_report_cancel_flow')
        .setLabel('Batalkan')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('❌')
    );

    return interaction.reply({
      embeds: [embed],
      components: [
        new ActionRowBuilder().addComponents(userSelect),
        new ActionRowBuilder().addComponents(categorySelect),
        actionRow,
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
