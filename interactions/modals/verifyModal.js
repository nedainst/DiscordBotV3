const { MessageFlags, AttachmentBuilder } = require('discord.js');
const { renderVerifiedPassCard } = require('../../utils/verifyVisualRenderer.js');
const { getServerConfig } = require('../../config/database.js');
const captchaManager = require('../../utils/captchaManager.js');
const { VerifyManager } = require('../../utils/verifyManager.js');
const { LogManager } = require('../../utils/logManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'verify_submit_modal',

  async execute(interaction) {
    // 1. Defer segera dalam milidetik pertama agar terhindar dari batas waktu 3 detik Discord
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const serverConfig = getServerConfig(interaction.guildId);
    const verifyRoleId = serverConfig.verifyRole;

    if (!verifyRoleId) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Konfigurasi Error', 'Role verifikasi belum terdaftar di server ini.')],
      });
    }

    // 2. Cek lockout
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

    const userInput = interaction.fields.getTextInputValue('captcha_code_input');
    const surveyNotes = interaction.fields.getTextInputValue('captcha_survey_input') || 'Tidak mengisi';

    // 3. Validasi Captcha (Teks atau Matematika)
    const validation = captchaManager.validate(interaction.user.id, userInput);

    if (!validation.valid) {
      if (validation.reason === 'EXPIRED') {
        return interaction.editReply({
          embeds: [
            BotEmbed.warning(
              'Sesi Kedaluwarsa',
              'Sesi verifikasi Anda telah habis waktunya. Silakan klik tombol **"Mulai Verifikasi"** kembali untuk mendapatkan soal/kode baru!'
            ),
          ],
        });
      }

      const maxAttempts = serverConfig.verifyMaxAttempts || 3;
      const attemptRes = captchaManager.recordFailedAttempt(interaction.user.id, maxAttempts);

      if (attemptRes.locked) {
        await LogManager.logVerifyFailed(interaction.guild, interaction.user, {
          method: serverConfig.verifyMode === 'math' ? '➕ Hitungan Matematika' : '🔤 Kode Teks Acak',
          reason: 'Batas Percobaan Habis (Terkunci)',
          details: `Pengguna salah menjawab sebanyak ${maxAttempts} kali berturut-turut. Akun dibatasi 5 menit.`,
        }).catch(() => {});

        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Terlalu Banyak Percobaan Salah',
              `Anda telah salah menjawab sebanyak **${maxAttempts} kali**.\n\n` +
                `⏳ Akun Anda dibatasi sementara selama **${attemptRes.lockMinutes || 5} menit**.`
            ),
          ],
        });
      }

      // Kirim log percobaan salah ke channel log audit verifikasi
      await LogManager.logVerifyFailed(interaction.guild, interaction.user, {
        method: serverConfig.verifyMode === 'math' ? '➕ Hitungan Matematika' : '🔤 Kode Teks Acak',
        reason: 'Jawaban / Kode Salah',
        details: `Input: \`${userInput}\`, Seharusnya: \`${validation.expected}\`. Sisa kesempatan: ${attemptRes.remainingAttempts}x.`,
      }).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Jawaban / Kode Salah',
            `Jawaban yang Anda ketik (\`${userInput}\`) tidak sesuai.\n\n` +
              `• Sisa kesempatan: **${attemptRes.remainingAttempts} kali**\n` +
              `• Silakan klik tombol verifikasi di panel utama lagi untuk mencoba ulang.`
          ),
        ],
      });
    }

    // 4. Jika Captcha Berhasil -> Eksekusi Verifikasi
    try {
      const result = await VerifyManager.applyVerification(interaction, serverConfig, {
        method: serverConfig.verifyMode === 'math' ? 'math' : 'text',
        surveyNotes,
      });

      let roleNotice = `Role <@&${verifyRoleId}> telah berhasil diberikan ke akun Anda.`;
      if (result.roleRemoved) {
        roleNotice += `\nRole unverified <@&${result.roleRemoved.id}> telah dicabut secara otomatis.`;
      }

      const passBuf = renderVerifiedPassCard({
        username: interaction.member?.displayName || interaction.user.username,
        serverName: interaction.guild.name,
      });
      const passFile = new AttachmentBuilder(passBuf, { name: 'verified-pass.png' });

      const successEmbed = BotEmbed.success(
        'Verifikasi Berhasil!',
        `Selamat datang di **${interaction.guild.name}**!\n\n${roleNotice}\nAnda sekarang memiliki akses ke seluruh channel server.`
      ).setImage('attachment://verified-pass.png');

      const successPayload = {
        embeds: [successEmbed],
        files: [passFile],
      };

      if (result.starterRolesRow) {
        successPayload.components = [result.starterRolesRow];
      }

      return interaction.editReply(successPayload);
    } catch (error) {
      console.error('[VERIFY ERROR]', error);
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Izin Bot Tidak Cukup',
            'Bot tidak memiliki izin untuk memberikan role tersebut. Pastikan posisi role bot berada **di atas** role verifikasi di pengaturan server!'
          ),
        ],
      });
    }
  },
};
