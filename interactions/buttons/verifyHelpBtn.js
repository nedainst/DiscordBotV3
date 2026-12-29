const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const { CLEAN_MODE_NAMES } = require('../../utils/verifyDashboard.js');
const captchaManager = require('../../utils/captchaManager.js');
const { isRaidModeActive } = require('../../utils/security/antiRaidGuard.js');

const MODE_GUIDE = {
  image: {
    steps: (btn) => [
      `1. Tekan tombol **${btn}** (atau **Mulai Verifikasi** di bawah).`,
      '2. Baca kode yang tampil pada gambar, lalu masukkan pada kolom jawaban.',
      '3. Setelah cocok, seluruh saluran server langsung terbuka otomatis.',
    ],
    tips: [
      'Gambar sulit dibaca? Tekan **Ganti Gambar** untuk memuat kode baru.',
      'Perhatikan karakter yang mirip (misalnya angka `0` dengan huruf `O`, atau `1` dengan `I`).',
      'Jika sesi berakhir (5 menit), cukup tekan kembali tombol verifikasi.',
    ],
    hasChallenge: true,
  },
  emoji: {
    steps: (btn) => [
      `1. Tekan tombol **${btn}** untuk memunculkan pilihan emoji.`,
      '2. Pilih emoji yang sesuai dengan petunjuk dalam satu kali ketuk.',
      '3. Seluruh saluran server akan terbuka otomatis setelah berhasil.',
    ],
    tips: [
      'Pastikan memilih emoji yang persis sama dengan instruksi pada pesan.',
      'Jika sesi berakhir (5 menit), cukup tekan kembali tombol verifikasi.',
    ],
    hasChallenge: true,
  },
  math: {
    steps: (btn) => [
      `1. Tekan tombol **${btn}** untuk menampilkan soal hitungan singkat.`,
      '2. Masukkan hasil angka yang benar pada kolom jawaban.',
      '3. Seluruh saluran server akan terbuka otomatis setelah jawaban benar.',
    ],
    tips: [
      'Ketik hanya angkanya saja tanpa spasi atau simbol tambahan.',
      'Jika sesi berakhir (5 menit), cukup tekan kembali tombol verifikasi.',
    ],
    hasChallenge: true,
  },
  text: {
    steps: (btn) => [
      `1. Tekan tombol **${btn}** untuk mendapatkan kode keamanan singkat.`,
      '2. Ketik ulang kode tersebut pada kolom yang muncul.',
      '3. Seluruh saluran server akan terbuka otomatis setelah kode cocok.',
    ],
    tips: [
      'Pastikan tidak ada spasi tambahan di awal atau akhir kode.',
      'Jika sesi berakhir (5 menit), cukup tekan kembali tombol verifikasi.',
    ],
    hasChallenge: true,
  },
  direct: {
    steps: (btn) => [
      `1. Tekan tombol **${btn}** satu kali.`,
      '2. Tidak perlu memasukkan kode — akses penuh server langsung diberikan otomatis.',
    ],
    tips: [
      'Jika tombol tidak merespons, tutup lalu buka ulang saluran verifikasi atau muat ulang aplikasi Discord.',
    ],
    hasChallenge: false,
  },
  rules: {
    steps: (btn) => [
      `1. Tekan tombol **${btn}** untuk membaca ringkasan aturan server.`,
      '2. Setelah selesai membaca, tekan tombol persetujuan yang tersedia.',
      '3. Akses seluruh saluran server akan terbuka otomatis.',
    ],
    tips: [
      'Pastikan Anda menekan tombol konfirmasi setuju agar role akses dapat diberikan.',
    ],
    hasChallenge: false,
  },
  manual: {
    steps: (btn) => [
      `1. Tekan tombol **${btn}** dan lengkapi formulir pendaftaran singkat.`,
      '2. Pengajuan Anda akan masuk ke antrean peninjauan staf server.',
      '3. Akses server terbuka otomatis setelah staf menyetujui pengajuan Anda.',
    ],
    tips: [
      'Isi formulir dengan jelas agar proses peninjauan staf lebih cepat.',
      'Mohon tunggu hasil peninjauan tanpa mengirim formulir berulang kali.',
    ],
    hasChallenge: false,
  },
};

module.exports = {
  customId: 'verify_help_btn',

  async execute(interaction) {
    const cfg = getServerConfig(interaction.guildId);
    const guild = interaction.guild;
    const isVerified = Boolean(cfg.verifyRole && interaction.member?.roles?.cache?.has(cfg.verifyRole));

    if (isVerified) {
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor('#22C55E')
            .setAuthor({ name: guild.name, iconURL: guild.iconURL({ dynamic: true }) || undefined })
            .setTitle('Akun Sudah Terverifikasi')
            .setDescription(
              `Anda sudah terverifikasi dan memiliki akses <@&${cfg.verifyRole}> di **${guild.name}**.\n` +
              'Tidak ada langkah tambahan yang perlu dilakukan.'
            ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const mode = cfg.verifyMode || 'image';
    const guide = MODE_GUIDE[mode] || MODE_GUIDE.image;
    const modeName = CLEAN_MODE_NAMES[mode] || 'Image Captcha';
    const btnText = cfg.verifyButtonText || 'Verifikasi';
    const minAge = cfg.verifyMinAccountAgeDays || 0;
    const maxAttempts = cfg.verifyMaxAttempts || 3;
    const lockout = captchaManager.isLocked(interaction.user.id);
    const raidActive = isRaidModeActive(interaction.guildId);

    const accountAgeDays = Math.floor((Date.now() - interaction.user.createdTimestamp) / (1000 * 60 * 60 * 24));
    const isUnderAge = minAge > 0 && accountAgeDays < minAge;
    const isConfigured = Boolean(cfg.verifyRole);

    let introText;
    let statusLabel;
    let canStartNow = true;

    if (!isConfigured) {
      introText = 'Sistem verifikasi sedang dalam penyesuaian oleh admin server. Silakan hubungi staf yang sedang aktif.';
      statusLabel = 'Menunggu konfigurasi admin';
      canStartNow = false;
    } else if (lockout.locked) {
      const unlockUnix = Math.floor(Date.now() / 1000) + lockout.remainingSec;
      introText = `Akses verifikasi Anda sedang jeda sementara karena beberapa percobaan sebelumnya belum tepat. Anda dapat mencoba kembali <t:${unlockUnix}:R>.`;
      statusLabel = `Jeda sementara (tersedia <t:${unlockUnix}:R>)`;
      canStartNow = false;
    } else if (isUnderAge) {
      const remainingDays = Math.max(1, minAge - accountAgeDays);
      introText = `Server **${guild.name}** menerapkan syarat usia akun Discord minimal **${minAge} hari** untuk menjaga keamanan komunitas. Akun Anda dapat diverifikasi kembali dalam sekitar **${remainingDays} hari**.`;
      statusLabel = `Usia akun belum mencukupi (${accountAgeDays}/${minAge} hari)`;
      canStartNow = false;
    } else {
      introText = `Ikuti panduan singkat berikut untuk menyelesaikan verifikasi dan membuka akses penuh di **${guild.name}**.`;
      statusLabel = raidActive ? 'Siap diverifikasi (pengawasan keamanan aktif)' : 'Siap diverifikasi';
    }

    const statusLines = [
      `**Status Anda:** ${statusLabel}`,
      `**Metode Aktif:** \`${modeName}\``,
      cfg.verifyRole ? `**Akses Diberikan:** <@&${cfg.verifyRole}>` : null,
      guide.hasChallenge ? `**Batas Percobaan:** Maksimal \`${maxAttempts} kali salah\` (jeda 5 menit jika tercapai)` : null,
      minAge > 0 ? `**Syarat Usia Akun:** Minimal \`${minAge} hari\` (akun Anda: \`${accountAgeDays} hari\`)` : null,
    ].filter(Boolean);

    const tipLines = [
      ...guide.tips.map((t) => `- ${t}`),
      '- Masih mengalami kendala? Hubungi admin atau moderator yang sedang aktif di server ini.',
    ];

    const embed = new EmbedBuilder()
      .setColor(canStartNow ? '#2B2D31' : '#F59E0B')
      .setAuthor({
        name: guild.name,
        iconURL: guild.iconURL({ dynamic: true }) || undefined,
      })
      .setTitle('Panduan & Bantuan Verifikasi')
      .setDescription(introText)
      .addFields(
        {
          name: 'Cara Verifikasi',
          value: guide.steps(btnText).join('\n'),
          inline: false,
        },
        {
          name: 'Informasi & Status Anda',
          value: statusLines.join('\n'),
          inline: false,
        },
        {
          name: 'Jika Mengalami Kendala',
          value: tipLines.join('\n'),
          inline: false,
        }
      )
      .setFooter({ text: 'Pesan bantuan ini hanya terlihat oleh Anda.' });

    const components = [];
    if (canStartNow) {
      components.push(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('verify_start_btn')
            .setLabel('Mulai Verifikasi Sekarang')
            .setStyle(ButtonStyle.Success)
        )
      );
    }

    return interaction.reply({
      embeds: [embed],
      components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
