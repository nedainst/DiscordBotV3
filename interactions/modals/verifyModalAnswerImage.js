const { MessageFlags, AttachmentBuilder } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const captchaManager = require('../../utils/captchaManager.js');
const { VerifyManager } = require('../../utils/verifyManager.js');
const { LogManager } = require('../../utils/logManager.js');
const { renderVerifiedPassCard } = require('../../utils/verifyVisualRenderer.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'verify_modal_answer_image',

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const config = getServerConfig(interaction.guildId);
    const userInput = interaction.fields.getTextInputValue('captcha_image_input');
    const surveyNotes = interaction.fields.getTextInputValue('captcha_survey_input') || 'Tidak mengisi';

    // 1. Cek lockout
    const lockout = captchaManager.isLocked(interaction.user.id);
    if (lockout.locked) {
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Akun Dibatasi Sementara',
            `Anda telah melebihi batas percobaan verifikasi.\nHarap tunggu **${lockout.remainingSec} detik** lagi!`
          ),
        ],
      });
    }

    // 2. Validasi input terhadap kode gambar
    const validation = captchaManager.validate(interaction.user.id, userInput);

    if (!validation.valid) {
      if (validation.reason === 'EXPIRED') {
        return interaction.editReply({
          embeds: [
            BotEmbed.warning(
              'Sesi Kedaluwarsa',
              'Sesi gambar captcha Anda telah habis waktunya. Silakan klik kembali tombol **"Mulai Verifikasi"** untuk memuat gambar baru!'
            ),
          ],
        });
      }

      // Catat kegagalan
      const maxAttempts = config.verifyMaxAttempts || 3;
      const attemptRes = captchaManager.recordFailedAttempt(interaction.user.id, maxAttempts);

      if (attemptRes.locked) {
        await LogManager.logVerifyFailed(interaction.guild, interaction.user, {
          method: '🖼️ Canvas Image Captcha',
          reason: 'Batas Percobaan Habis (Terkunci)',
          details: `Pengguna salah memasukkan kode sebanyak ${maxAttempts} kali berturut-turut. Akun dibatasi 5 menit.`,
        }).catch(() => {});

        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Terlalu Banyak Percobaan Salah',
              `Anda telah salah memasukkan kode sebanyak **${maxAttempts} kali**.\n\n` +
                `⏳ Demi menjaga keamanan server, akun Anda dibatasi sementara selama **${attemptRes.lockMinutes || 5} menit**.`
            ),
          ],
        });
      }

      // Log percobaan gagal (belum terkunci)
      await LogManager.logVerifyFailed(interaction.guild, interaction.user, {
        method: '🖼️ Canvas Image Captcha',
        reason: 'Kode Gambar Salah',
        details: `Input: \`${userInput}\`, Seharusnya: \`${validation.expected}\`. Sisa kesempatan: ${attemptRes.remainingAttempts}x.`,
      }).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Kode Gambar Salah',
            `Kode yang Anda ketik (\`${userInput}\`) tidak sesuai dengan gambar captcha.\n\n` +
              `• Sisa kesempatan: **${attemptRes.remainingAttempts} kali**\n` +
              `• Anda dapat menekan tombol **🔄 Ganti Gambar** pada pesan sebelumnya jika tulisan kurang terbaca.`
          ),
        ],
      });
    }

    // 3. Jika Kode Benar -> Eksekusi Verifikasi
    try {
      const result = await VerifyManager.applyVerification(interaction, config, {
        method: 'image',
        surveyNotes,
      });

      let roleNotice = `Role <@&${config.verifyRole}> telah berhasil ditambahkan ke profil Anda.`;
      if (result.roleRemoved) {
        roleNotice += `\nRole unverified <@&${result.roleRemoved.id}> telah dicabut secara otomatis.`;
      }

      const passBuffer = renderVerifiedPassCard({
        username: interaction.user.username,
        serverName: interaction.guild.name,
      });
      const passFile = new AttachmentBuilder(passBuffer, { name: 'verified-pass.png' });

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Verifikasi Berhasil!',
            `Selamat datang di **${interaction.guild.name}**!\n\n${roleNotice}\nAnda sekarang sudah dapat berinteraksi di seluruh channel server.`
          ).setImage('attachment://verified-pass.png'),
        ],
        files: [passFile],
      });
    } catch (err) {
      console.error('[IMAGE CAPTCHA VERIFY ROLE ERROR]', err);
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Izin Bot Tidak Cukup',
            'Bot tidak memiliki izin untuk memberikan role verifikasi. Pastikan posisi role bot berada **di atas** role verifikasi!'
          ),
        ],
      });
    }
  },
};
