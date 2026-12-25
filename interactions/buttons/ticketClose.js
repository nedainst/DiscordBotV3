const {
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getTicket, closeTicket } = require('../../utils/ticketManager.js');
const config = require('../../config.json');

module.exports = {
  customId: ['btn_ticket_close', 'btn_ticket_close_confirm', 'btn_ticket_close_cancel'],

  async execute(interaction) {
    const baseId = interaction.customId.split('|')[0];

    if (baseId === 'btn_ticket_close_cancel') {
      return interaction.update({
        content: '✅ Penutupan tiket dibatalkan.',
        embeds: [],
        components: [],
      });
    }

    const ticket = getTicket(interaction.channelId);
    if (!ticket) {
      return interaction.reply({
        content: '⚠️ Saluran ini bukan saluran tiket yang terdaftar atau tiket sudah kedaluwarsa.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (ticket.status === 'closed') {
      return interaction.reply({
        content: '⚠️ Tiket ini sudah ditutup sebelumnya.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Minta konfirmasi singkat agar tidak kepencet tutup secara tidak sengaja.
    if (baseId === 'btn_ticket_close') {
      const confirmRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('btn_ticket_close_confirm')
          .setLabel('Ya, Tutup Tiket')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('🔒'),
        new ButtonBuilder()
          .setCustomId('btn_ticket_close_cancel')
          .setLabel('Batal')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('❌')
      );

      return interaction.reply({
        content: '🔒 **Konfirmasi:** Yakin ingin menutup tiket ini? Saluran akan dikunci dan transkrip HTML akan diarsipkan otomatis.',
        components: [confirmRow],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.update({
      content: '⏳ Menutup tiket dan mengarsipkan transkrip...',
      components: [],
    }).catch(() => {});

    const res = await closeTicket(interaction.channel, interaction.user);
    if (!res.success) {
      return interaction.followUp({
        content: `❌ Gagal menutup tiket: ${res.error}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const transcriptResult = res.transcriptResult;

    const closeEmbed = new EmbedBuilder()
      .setColor(config.colors.danger || '#EF4444')
      .setTitle('🔒 Tiket Bantuan Ditutup')
      .setDescription(
        `Tiket telah resmi ditutup oleh ${interaction.user}.\n` +
        'Izin obrolan saluran telah dikunci dan transkrip HTML lengkap berhasil diarsipkan.'
      )
      .setFooter({ text: 'Gunakan tombol di bawah untuk mengunduh transkrip, membuka kembali, atau menghapus tiket.' })
      .setTimestamp();

    const actionButtons = [
      new ButtonBuilder()
        .setCustomId('btn_ticket_transcript')
        .setLabel('Unduh Transkrip')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('💾'),
      new ButtonBuilder()
        .setCustomId('btn_ticket_reopen')
        .setLabel('Buka Kembali')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🔓'),
      new ButtonBuilder()
        .setCustomId('btn_ticket_delete')
        .setLabel('Hapus Permanen')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🗑️'),
    ];

    if (transcriptResult?.webUrl) {
      actionButtons.unshift(
        new ButtonBuilder()
          .setLabel('Lihat Transkrip Web')
          .setStyle(ButtonStyle.Link)
          .setURL(transcriptResult.webUrl)
          .setEmoji('🌐')
      );
    }

    await interaction.channel.send({
      embeds: [closeEmbed],
      components: [new ActionRowBuilder().addComponents(actionButtons)],
    }).catch(() => {});

    const csatEmbed = new EmbedBuilder()
      .setColor(config.colors.primary || '#5865F2')
      .setTitle('⭐ Survei Kepuasan Pelayanan Staf')
      .setDescription(
        `Halo <@${ticket.userId}>!\n` +
        'Bagaimana penilaian Anda terhadap kecepatan dan keramahan staf kami dalam menangani tiket ini?'
      )
      .setFooter({ text: 'Pilih rating bintang di bawah untuk memberikan evaluasi' });

    const csatRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('btn_csat_1').setLabel('1 ⭐').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('btn_csat_2').setLabel('2 ⭐').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('btn_csat_3').setLabel('3 ⭐').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('btn_csat_4').setLabel('4 ⭐').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('btn_csat_5').setLabel('5 ⭐').setStyle(ButtonStyle.Success)
    );

    await interaction.channel.send({
      embeds: [csatEmbed],
      components: [csatRow],
    }).catch(() => {});
  },
};
