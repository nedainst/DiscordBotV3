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

    // 2. Cek apakah sesi gambar masih aktif
    const session = captchaManager.getSession(interaction.user.id);
    if (!session || session.type !== 'image') {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Sesi Kedaluwarsa',
            'Sesi gambar captcha Anda telah habis waktunya. Silakan klik kembali tombol **"Mulai Verifikasi"** di panel utama!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 3. Tampilkan Modal Form
    const modal = new ModalBuilder()
      .setCustomId('verify_modal_answer_image')
      .setTitle('🛡️ Masukkan Kode Captcha');

    const codeInput = new TextInputBuilder()
      .setCustomId('captcha_image_input')
      .setLabel('Ketik 6 karakter pada gambar:')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Contoh: 7BK92P')
      .setRequired(true)
      .setMinLength(4)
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
