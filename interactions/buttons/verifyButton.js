const {
  MessageFlags,
  ActionRowBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
  EmbedBuilder,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const captchaManager = require('../../utils/captchaManager.js');
const { VerifyManager } = require('../../utils/verifyManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const botConfig = require('../../config.json');

module.exports = {
  customId: 'verify_start_btn',

  async execute(interaction) {
    const config = getServerConfig(interaction.guildId);

    // 1. Cek prasyarat (Role ada, belum verified, tidak kena lockout, usia akun mencukupi)
    const check = VerifyManager.checkPreconditions(interaction, config);
    if (!check.allowed) {
      return interaction.reply({
        embeds: [check.embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    const resolved = VerifyManager.resolveEffectiveMode(config, check.trust, check.raidActive);
    const currentMode = resolved.mode;

    // ========================================================
    // MODE 1: ⚡ 1-Klik Langsung (Tanpa Tantangan)
    // ========================================================
    if (currentMode === 'direct') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const result = await VerifyManager.applyVerification(interaction, config, { method: 'direct' });
        let roleNotice = `Role <@&${config.verifyRole}> telah berhasil diberikan ke akun Anda.`;
        if (result.roleRemoved) {
          roleNotice += `\nRole unverified <@&${result.roleRemoved.id}> telah dicabut.`;
        }

        const replyPayload = {
          embeds: [
            BotEmbed.success(
              'Verifikasi Berhasil!',
              `Selamat datang di **${interaction.guild.name}**!\n\n${roleNotice}\nAnda sekarang memiliki akses penuh ke seluruh channel.`
            ),
          ],
        };

        if (result.starterRolesRow) {
          replyPayload.components = [result.starterRolesRow];
        }

        return interaction.editReply(replyPayload);
      } catch (err) {
        console.error('[DIRECT VERIFY ERROR]', err);
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Gagal Memberikan Role',
              'Bot tidak dapat memberikan role verifikasi. Pastikan posisi role bot berada **di atas** role verifikasi!'
            ),
          ],
        });
      }
    }

    // ========================================================
    // MODE: 📜 Persetujuan Rules Interaktif
    // ========================================================
    if (currentMode === 'rules') {
      const defaultRules =
        `1. Hormati Sesama: Dilarang melakukan pelecehan, diskriminasi, atau ujaran kebencian.\n` +
        `2. Dilarang Spam: Dilarang spam pesan, tag berlebih, atau membagikan link invite server lain.\n` +
        `3. Sesuai Topik: Gunakan saluran obrolan sesuai dengan topik dan peruntukannya.\n` +
        `4. Patuhi Discord ToS: Wajib menaati Discord Terms of Service & Community Guidelines.`;

      const rulesText = config.verifyRulesContent || defaultRules;

      const embed = new EmbedBuilder()
        .setColor(botConfig.colors?.primary || '#5865F2')
        .setTitle(`📜 Lembar Persetujuan Peraturan • ${interaction.guild.name}`)
        .setDescription(
          `Halo ${interaction.user}, sebelum mendapatkan akses penuh ke server, silakan baca dan setujui peraturan komunitas di bawah ini:\n\n` +
          `\`\`\`markdown\n${rulesText}\n\`\`\`\n` +
          `Dengan mengklik tombol **"Saya Setuju & Patuhi Peraturan"**, Anda menyatakan siap mematuhi tata tertib server **${interaction.guild.name}**.`
        )
        .setFooter({ text: 'Pelanggaran peraturan dapat berakibat teguran, timeout, hingga ban.' })
        .setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('v_rules_agree')
          .setLabel('Saya Setuju & Patuhi Peraturan')
          .setStyle(ButtonStyle.Success)
          .setEmoji('✅'),
        new ButtonBuilder()
          .setCustomId('v_rules_decline')
          .setLabel('Tolak / Batal')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('❌')
      );

      return interaction.reply({
        embeds: [embed],
        components: [row],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ========================================================
    // MODE: ✍️ Pendaftaran Wawancara / Review Staf
    // ========================================================
    if (currentMode === 'manual') {
      const modal = new ModalBuilder()
        .setCustomId('v_manual_intake_modal')
        .setTitle('✍️ Formulir Pendaftaran Member');

      const inputName = new TextInputBuilder()
        .setCustomId('intake_name')
        .setLabel('Nama Lengkap / Nickname Anda:')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Nama atau panggilan Anda di komunitas')
        .setRequired(true)
        .setMaxLength(50);

      const inputAge = new TextInputBuilder()
        .setCustomId('intake_age')
        .setLabel('Usia Anda / Rentang Umur:')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: 18 tahun / Dewasa')
        .setRequired(true)
        .setMaxLength(20);

      const inputReason = new TextInputBuilder()
        .setCustomId('intake_reason')
        .setLabel('Tujuan & Alasan Ingin Bergabung:')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Jelaskan mengapa Anda ingin bergabung dan apa yang Anda cari di server ini...')
        .setRequired(true)
        .setMinLength(15)
        .setMaxLength(500);

      modal.addComponents(
        new ActionRowBuilder().addComponents(inputName),
        new ActionRowBuilder().addComponents(inputAge),
        new ActionRowBuilder().addComponents(inputReason)
      );

      return interaction.showModal(modal);
    }

    // ========================================================
    // MODE 2: 🖼️ Canvas Image Captcha (Tinggi / Anti-Bot Mutakhir)
    // ========================================================
    if (currentMode === 'image') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const challenge = captchaManager.createImageSession(interaction.user.id, config.verifyMaxAttempts);
      if (!challenge.buffer) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Kesalahan Sistem', 'Gagal membuat gambar captcha. Silakan hubungi admin server.')],
        });
      }

      const attachment = new AttachmentBuilder(challenge.buffer, { name: 'captcha.png' });

      const embed = new EmbedBuilder()
        .setColor(botConfig.colors?.primary || '#5865F2')
        .setTitle('🖼️ Verifikasi Kode Gambar Captcha')
        .setDescription(
          `Hai ${interaction.user}, untuk menjaga keamanan komunitas server dari serangan akun bot, silakan baca 6 karakter pada gambar di bawah:\n\n` +
            `• Karakter **tidak membedakan** huruf besar/kecil.\n` +
            `• Jika gambar buram atau sulit dibaca, tekan tombol **🔄 Ganti Gambar**.`
        )
        .setImage('attachment://captcha.png')
        .setFooter({
          text: `Sisa percobaan: ${config.verifyMaxAttempts} kali • Batas waktu: 5 menit`,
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

      return interaction.editReply({
        embeds: [embed],
        files: [attachment],
        components: [row],
      });
    }

    // ========================================================
    // MODE 3: 🎯 Emoji Match Picker (Mudah & Ramah Ponsel)
    // ========================================================
    if (currentMode === 'emoji') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const challenge = captchaManager.createEmojiSession(interaction.user.id, config.verifyMaxAttempts);

      const embed = new EmbedBuilder()
        .setColor(botConfig.colors?.primary || '#5865F2')
        .setTitle('🎯 Verifikasi Simbol (Emoji Match)')
        .setDescription(
          `Hai ${interaction.user}, untuk membuktikan bahwa Anda adalah manusia, silakan klik tombol di bawah yang memiliki simbol:\n\n` +
            `👉 **${challenge.targetLabel}** (${challenge.targetEmoji})\n\n` +
            `_Cukup 1 klik pada tombol yang tepat untuk langsung membuka akses server!_`
        )
        .setFooter({
          text: `Sisa percobaan: ${config.verifyMaxAttempts} kali • Batas waktu: 5 menit`,
        })
        .setTimestamp();

      const buttons = challenge.options.map((opt) =>
        new ButtonBuilder()
          .setCustomId(`verify_btn_emoji|${opt.key}`)
          .setLabel(opt.label)
          .setEmoji(opt.emoji)
          .setStyle(ButtonStyle.Secondary)
      );

      const row = new ActionRowBuilder().addComponents(buttons);

      return interaction.editReply({
        embeds: [embed],
        components: [row],
      });
    }

    // ========================================================
    // MODE 4: ➕ Hitungan Matematika Sederhana
    // ========================================================
    if (currentMode === 'math') {
      const mathSession = captchaManager.createMathSession(interaction.user.id, config.verifyMaxAttempts);

      const modal = new ModalBuilder()
        .setCustomId('verify_submit_modal')
        .setTitle(`🛡️ Hitung: ${mathSession.question}`);

      const captchaInput = new TextInputBuilder()
        .setCustomId('captcha_code_input')
        .setLabel(`Hitung: ${mathSession.question} = ?`)
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Ketik angka jawaban di sini...')
        .setRequired(true)
        .setMinLength(1)
        .setMaxLength(6);

      const surveyInput = new TextInputBuilder()
        .setCustomId('captcha_survey_input')
        .setLabel('Tujuan bergabung (Opsional):')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Contoh: Ngobrol santai, bermain game, diskusi...')
        .setRequired(false)
        .setMaxLength(200);

      modal.addComponents(
        new ActionRowBuilder().addComponents(captchaInput),
        new ActionRowBuilder().addComponents(surveyInput)
      );

      return interaction.showModal(modal);
    }

    // ========================================================
    // MODE 5: 🔤 Kode Teks Acak (Alfanumerik)
    // ========================================================
    const textCode = captchaManager.createSession(interaction.user.id, config.verifyMaxAttempts);

    const modal = new ModalBuilder()
      .setCustomId('verify_submit_modal')
      .setTitle(`🛡️ Verifikasi Kode Keamanan`);

    const captchaInput = new TextInputBuilder()
      .setCustomId('captcha_code_input')
      .setLabel(`Ketik kode berikut: ${textCode}`)
      .setStyle(TextInputStyle.Short)
      .setPlaceholder(`Ketik ${textCode} di sini...`)
      .setRequired(true)
      .setMinLength(textCode.length)
      .setMaxLength(textCode.length);

    const surveyInput = new TextInputBuilder()
      .setCustomId('captcha_survey_input')
      .setLabel('Tujuan bergabung (Opsional):')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Contoh: Ngobrol santai, bermain game, diskusi...')
      .setRequired(false)
      .setMaxLength(200);

    modal.addComponents(
      new ActionRowBuilder().addComponents(captchaInput),
      new ActionRowBuilder().addComponents(surveyInput)
    );

    return interaction.showModal(modal);
  },
};
