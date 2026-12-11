const { MessageFlags, EmbedBuilder } = require('discord.js');
const { buildMainSetupDashboard } = require('../../utils/mainSetupDashboard.js');

module.exports = {
  customId: ['setup_btn_refresh', 'setup_btn_guide'],

  async execute(interaction) {
    if (interaction.customId === 'setup_btn_refresh') {
      const dashboard = buildMainSetupDashboard(
        interaction.guildId,
        interaction.guild,
        interaction.client
      );

      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    if (interaction.customId === 'setup_btn_guide') {
      const guideEmbed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle('📖 Panduan Langkah Cepat Setup Server')
        .setDescription(
          'Berikut adalah alur rekomendasi untuk mengonfigurasi seluruh fitur server secara optimal:\n\n' +
          '**1️⃣ Pengamanan & Verifikasi Member**\n' +
          '> Aktifkan modul **Verifikasi** (`✅`) agar member baru wajib verifikasi sebelum melihat channel, serta nyalakan **Proteksi Keamanan** (`🛡️`) seperti Anti-Spam dan Anti-Invite.\n\n' +
          '**2️⃣ Sambutan Komunitas**\n' +
          '> Atur modul **Pesan Sambutan** (`👋`) dan **Pesan Perpisahan** (`🚪`) dengan kartu kanvas modern untuk menyambut member baru.\n\n' +
          '**3️⃣ Layanan Bantuan & Room Suara**\n' +
          '> Pasang **Sistem Tiket** (`🎫`) untuk pengaduan rahasia, serta aktifkan **Temp Voice VC** (`🎙️`) agar room suara dibuat otomatis saat member bergabung.\n\n' +
          '**4️⃣ Keterlibatan Anggota & Log Moderasi**\n' +
          '> Pasang **Kotak Kritik & Saran** (`💡`) dengan review staff terpadu, dan atur saluran **Log Aktivitas** (`📝`) untuk memantau semua pergerakan server.'
        )
        .setFooter({ text: 'Pilih modul dari menu dropdown di panel utama untuk mulai setup.' })
        .setTimestamp();

      return interaction.reply({
        embeds: [guideEmbed],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
