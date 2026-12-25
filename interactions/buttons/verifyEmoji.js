const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const captchaManager = require('../../utils/captchaManager.js');
const { VerifyManager } = require('../../utils/verifyManager.js');
const { LogManager } = require('../../utils/logManager.js');
const { renderVerifiedPassCard } = require('../../utils/verifyVisualRenderer.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const botConfig = require('../../config.json');

module.exports = {
  customId: 'verify_btn_emoji',

  async execute(interaction) {
    const config = getServerConfig(interaction.guildId);
    const chosenKey = interaction.customId.split('|')[1];

    // 1. Cek lockout
    const lockout = captchaManager.isLocked(interaction.user.id);
    if (lockout.locked) {
      return interaction.update({
        embeds: [
          BotEmbed.error(
            'Akun Dibatasi Sementara',
            `Anda telah melebihi batas percobaan verifikasi.\nHarap tunggu **${lockout.remainingSec} detik** lagi sebelum dapat mencoba kembali.`
          ),
        ],
        components: [],
      });
    }

    // 2. Validasi pilihan emoji
    const validation = captchaManager.validateEmoji(interaction.user.id, chosenKey);

    if (!validation.valid) {
      if (validation.reason === 'EXPIRED') {
        return interaction.update({
          embeds: [
            BotEmbed.warning(
              'Sesi Kedaluwarsa',
              'Sesi verifikasi simbol Anda telah berakhir. Silakan klik kembali tombol **"Mulai Verifikasi"** di panel utama server!'
            ),
          ],
          components: [],
        });
      }

      // Jawaban salah -> Catat percobaan
      const maxAttempts = config.verifyMaxAttempts || 3;
      const attemptRes = captchaManager.recordFailedAttempt(interaction.user.id, maxAttempts);

      if (attemptRes.locked) {
        await LogManager.logVerifyFailed(interaction.guild, interaction.user, {
          method: '🎯 Emoji Match Picker',
          reason: 'Batas Percobaan Habis (Terkunci)',
          details: `Pengguna gagal mencocokkan simbol sebanyak ${maxAttempts} kali berturut-turut. Akun dibatasi selama 5 menit.`,
        }).catch(() => {});

        return interaction.update({
          embeds: [
            BotEmbed.error(
              'Terlalu Banyak Percobaan Salah',
              `Anda telah salah memilih simbol sebanyak **${maxAttempts} kali**.\n\n` +
                `⏳ Demi keamanan server, akun Anda dibatasi sementara selama **${attemptRes.lockMinutes || 5} menit**.`
            ),
          ],
          components: [],
        });
      }

      // Log percobaan gagal (belum terkunci)
      await LogManager.logVerifyFailed(interaction.guild, interaction.user, {
        method: '🎯 Emoji Match Picker',
        reason: 'Pilihan Simbol Salah',
        details: `Salah memilih simbol (Dipilih: \`${chosenKey}\`, Seharusnya: \`${validation.expected}\`). Sisa percobaan: ${attemptRes.remainingAttempts}x.`,
      }).catch(() => {});

      // Buat tantangan baru dan perbarui tombol
      const newChallenge = captchaManager.createEmojiSession(interaction.user.id, maxAttempts);
      const newSession = captchaManager.getSession(interaction.user.id);
      if (newSession) {
        newSession.attempts = attemptRes.attempts;
      }

      const retryEmbed = new EmbedBuilder()
        .setColor(botConfig.colors?.warning || '#F59E0B')
        .setTitle('⚠️ Simbol Yang Dipilih Kurang Tepat')
        .setDescription(
          `Pilihan Anda sebelumnya tidak cocok. Sisa kesempatan: **${attemptRes.remainingAttempts} kali**.\n\n` +
            `Silakan amati baik-baik dan klik tombol simbol berikut:\n\n` +
            `👉 **${newChallenge.targetLabel}** (${newChallenge.targetEmoji})`
        )
        .setFooter({
          text: `Percobaan ${attemptRes.attempts + 1} dari ${maxAttempts} kali`,
        })
        .setTimestamp();

      const newButtons = newChallenge.options.map((opt) =>
        new ButtonBuilder()
          .setCustomId(`verify_btn_emoji|${opt.key}`)
          .setLabel(opt.label)
          .setEmoji(opt.emoji)
          .setStyle(ButtonStyle.Secondary)
      );

      return interaction.update({
        embeds: [retryEmbed],
        components: [new ActionRowBuilder().addComponents(newButtons)],
      });
    }

    // 3. Jika Pilihan Benar -> Berikan Akses & Role
    try {
      const result = await VerifyManager.applyVerification(interaction, config, { method: 'emoji' });

      let roleNotice = `Role <@&${config.verifyRole}> telah berhasil ditambahkan ke profil Anda.`;
      if (result.roleRemoved) {
        roleNotice += `\nRole unverified <@&${result.roleRemoved.id}> telah dicabut secara otomatis.`;
      }

      const passBuffer = renderVerifiedPassCard({
        username: interaction.user.username,
        serverName: interaction.guild.name,
      });
      const passFile = new AttachmentBuilder(passBuffer, { name: 'verified-pass.png' });

      return interaction.update({
        embeds: [
          BotEmbed.success(
            'Verifikasi Berhasil!',
            `Selamat datang di **${interaction.guild.name}**!\n\n${roleNotice}\nAnda sekarang sudah dapat berinteraksi di seluruh channel server.`
          ).setImage('attachment://verified-pass.png'),
        ],
        files: [passFile],
        components: [],
      });
    } catch (err) {
      console.error('[EMOJI VERIFY ROLE ERROR]', err);
      return interaction.update({
        embeds: [
          BotEmbed.error(
            'Izin Bot Tidak Cukup',
            'Bot tidak memiliki izin untuk memberikan role verifikasi. Pastikan posisi role bot berada **di atas** role verifikasi!'
          ),
        ],
        components: [],
      });
    }
  },
};
