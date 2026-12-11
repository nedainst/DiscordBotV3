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
  customId: 'btn_ticket_close',

  async execute(interaction) {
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

    await interaction.deferUpdate().catch(() => {});

    const res = await closeTicket(interaction.channel, interaction.user);
    if (!res.success) {
      return interaction.followUp({
        content: `❌ Gagal menutup tiket: ${res.error}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const transcriptResult = res.transcriptResult;

    // Kirim Embed Penutupan & Tombol Aksi
    const closeEmbed = new EmbedBuilder()
      .setColor(config.colors.danger)
      .setTitle('🔒 Tiket Bantuan Ditutup')
      .setDescription(
        `Tiket telah resmi ditutup oleh ${interaction.user}.\n` +
        `Izin obrolan saluran telah dikunci.\n` +
        `Transkrip HTML lengkap telah berhasil diarsipkan secara otomatis.`
      )
      .setFooter({ text: 'Gunakan tombol di bawah untuk mengunduh transkrip, membuka kembali, atau menghapus channel tiket.' })
      .setTimestamp();

    const actionButtons = [
      new ButtonBuilder()
        .setCustomId('btn_ticket_transcript')
        .setLabel('Unduh Transkrip HTML')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('💾'),
      new ButtonBuilder()
        .setCustomId('btn_ticket_reopen')
        .setLabel('Buka Kembali Tiket')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🔓'),
      new ButtonBuilder()
        .setCustomId('btn_ticket_delete')
        .setLabel('Hapus Tiket Permanen')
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

    const actionRow = new ActionRowBuilder().addComponents(actionButtons);

    await interaction.channel.send({
      embeds: [closeEmbed],
      components: [actionRow],
    }).catch(() => {});

    // Kirim Komponen Survei CSAT (Kepuasan Layanan)
    const csatEmbed = new EmbedBuilder()
      .setColor(config.colors.primary)
      .setTitle('⭐ Survei Kepuasan Pelayanan Staf')
      .setDescription(
        `Halo <@${ticket.userId}>!\n` +
        `Bagaimana kepuasan Anda terhadap kecepatan dan keramahan staf kami dalam melayani tiket ini?\n` +
        `Silakan pilih rating bintang di bawah untuk memberikan evaluasi:`
      )
      .setFooter({ text: 'Klik bintang untuk mengisi ulasan • Evaluasi Anda sangat berarti!' });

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
