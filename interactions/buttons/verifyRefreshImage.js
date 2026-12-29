const { AttachmentBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const captchaManager = require('../../utils/captchaManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const botConfig = require('../../config.json');

module.exports = {
  customId: 'verify_btn_refresh_image',

  async execute(interaction) {
    // 1. Cek lockout
    const lockout = captchaManager.isLocked(interaction.user.id);
    if (lockout.locked) {
      return interaction.update({
        embeds: [
          BotEmbed.error(
            'Akun Dibatasi Sementara',
            `Anda telah melebihi batas percobaan verifikasi.\nHarap tunggu **${lockout.remainingSec} detik** lagi!`
          ),
        ],
        files: [],
        components: [],
      });
    }

    // 1b. Batasi spam tombol Ganti Gambar (maksimal 3x per sesi)
    const refreshCheck = captchaManager.canRefresh(interaction.user.id, 3);
    if (!refreshCheck.allowed) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Batas Ganti Gambar Tercapai',
            'Anda sudah mengganti gambar captcha sebanyak **3 kali** pada sesi ini. Silakan jawab gambar yang tersedia atau tunggu sesi berakhir.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const config = getServerConfig(interaction.guildId);

    // Ambil sesi yang sedang berjalan untuk mempertahankan sisa percobaan
    const oldSession = captchaManager.getSession(interaction.user.id);
    const currentAttempts = oldSession ? oldSession.attempts || 0 : 0;
    const maxAttempts = config.verifyMaxAttempts || 3;

    // 2. Buat gambar baru
    const challenge = captchaManager.createImageSession(interaction.user.id, maxAttempts);
    if (!challenge.buffer) {
      return interaction.update({
        embeds: [BotEmbed.error('Kesalahan Sistem', 'Gagal memuat gambar captcha baru.')],
        files: [],
        components: [],
      });
    }

    // Pertahankan riwayat percobaan & hitungan refresh
    const newSession = captchaManager.getSession(interaction.user.id);
    if (newSession) {
      newSession.attempts = currentAttempts;
      newSession.refreshCount = refreshCheck.count;
    }

    const remainingAttempts = Math.max(1, maxAttempts - currentAttempts);
    const attachment = new AttachmentBuilder(challenge.buffer, { name: 'captcha.png' });

    const embed = new EmbedBuilder()
      .setColor(botConfig.colors?.primary || '#5865F2')
      .setTitle('🖼️ Gambar Captcha Baru Diperbarui')
      .setDescription(
        `Gambar baru telah berhasil dimuat untuk ${interaction.user}.\n\n` +
          `• Karakter **tidak membedakan** huruf besar/kecil.\n` +
          `• Klik tombol **📝 Jawab Captcha** untuk memasukkan 6 karakter yang tertera.`
      )
      .setImage('attachment://captcha.png')
      .setFooter({
        text: `Sisa percobaan: ${remainingAttempts} kali • Batas waktu: 5 menit`,
      })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('verify_btn_answer_image')
        .setLabel('Jawab Captcha')
        .setStyle(ButtonStyle.Success)
        .setEmoji('📝'),
      new ButtonBuilder()
        .setCustomId('verify_btn_refresh_image')
        .setLabel('Ganti Gambar')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🔄')
    );

    await interaction.update({
      embeds: [embed],
      files: [attachment],
      components: [row],
    });
  },
};
