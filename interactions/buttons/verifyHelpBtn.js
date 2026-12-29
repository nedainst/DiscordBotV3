const { EmbedBuilder, MessageFlags } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const { MODE_DESCRIPTIONS } = require('../../utils/verifyDashboard.js');
const captchaManager = require('../../utils/captchaManager.js');

module.exports = {
  customId: 'verify_help_btn',

  async execute(interaction) {
    const cfg = getServerConfig(interaction.guildId);
    const isVerified = Boolean(cfg.verifyRole && interaction.member?.roles?.cache?.has(cfg.verifyRole));

    if (isVerified) {
      return interaction.reply({
        embeds: [
          new EmbedBuilder()
            .setColor('#22C55E')
            .setTitle('Akun Sudah Terverifikasi')
            .setDescription(`Anda sudah memiliki akses penuh (<@&${cfg.verifyRole}>) di **${interaction.guild.name}**.`),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const lockout = captchaManager.isLocked(interaction.user.id);
    const mode = cfg.verifyMode || 'image';
    const modeDesc = MODE_DESCRIPTIONS[mode] || MODE_DESCRIPTIONS.image;
    const minAge = cfg.verifyMinAccountAgeDays || 0;

    const lines = [
      `**Metode Aktif:** ${modeDesc}`,
      minAge > 0 ? `**Syarat Usia Akun:** Minimal \`${minAge} hari\` sejak pembuatan akun Discord.` : null,
      lockout.locked
        ? `**Status Anda:** Terkunci sementara karena beberapa kali salah — coba lagi dalam \`${lockout.remainingSec} detik\`.`
        : '**Status Anda:** Siap diverifikasi. Klik tombol **Verifikasi** di panel utama.',
      '',
      '**Kendala Umum:**',
      '• Jika gambar captcha sulit terbaca, klik tombol **Ganti Gambar** pada pesan captcha.',
      '• Jika sesi kedaluwarsa (5 menit), cukup tekan kembali tombol **Verifikasi**.',
      '• Masih terkendala? Hubungi admin atau moderator yang sedang aktif.',
    ].filter((l) => l !== null);

    const embed = new EmbedBuilder()
      .setColor('#2B2D31')
      .setTitle('Bantuan Verifikasi')
      .setDescription(lines.join('\n'))
      .setFooter({ text: interaction.guild.name });

    return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
