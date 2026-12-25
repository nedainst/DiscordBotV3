const { MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const captchaManager = require('../../utils/captchaManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'verify_btn_answer_image',

  async execute(interaction) {
    // 1. Cek lockout
    const lockout = captchaManager.isLocked(interaction.user.id);
    if (lockout.locked) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Akun Dibatasi Sementara',
            `Anda telah melebihi batas percobaan verifikasi.\nHarap tunggu **${lockout.remainingSec} detik** lagi!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Cek apakah sesi gambar / matematika masih aktif
    const session = captchaManager.getSession(interaction.user.id);
    if (!session || (session.type !== 'image' && session.type !== 'math')) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Sesi Kedaluwarsa',
            'Sesi verifikasi Anda telah habis waktunya. Silakan klik kembali tombol **"Mulai Verifikasi"** di panel utama!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const isMath = session.type === 'math';
    const modal = new ModalBuilder()
      .setCustomId(isMath ? 'verify_submit_modal' : 'verify_modal_answer_image')
      .setTitle(isMath ? '🧮 Masukkan Jawaban Matematika' : '🛡️ Masukkan Kode Captcha');

    const codeInput = new TextInputBuilder()
      .setCustomId(isMath ? 'captcha_code_input' : 'captcha_image_input')
      .setLabel(isMath ? 'Ketik hasil perhitungan pada gambar:' : 'Ketik 6 karakter pada gambar:')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder(isMath ? 'Contoh: 23' : 'Contoh: 7BK92P')
      .setRequired(true)
      .setMinLength(isMath ? 1 : 4)
      .setMaxLength(8);

    const surveyInput = new TextInputBuilder()
      .setCustomId('captcha_survey_input')
      .setLabel('Tujuan bergabung (Opsional):')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Contoh: Ngobrol santai, bermain game...')
      .setRequired(false)
      .setMaxLength(200);

    modal.addComponents(
      new ActionRowBuilder().addComponents(codeInput),
      new ActionRowBuilder().addComponents(surveyInput)
    );

    await interaction.showModal(modal);
  },
};
