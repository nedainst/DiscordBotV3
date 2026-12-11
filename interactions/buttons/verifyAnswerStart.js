const { MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const captchaManager = require('../../utils/captchaManager.js');

module.exports = {
  customId: 'verify_answer_start_btn',

  async execute(interaction) {
    const config = getServerConfig(interaction.guildId);

    if (!config.verifyRole) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Konfigurasi Belum Selesai',
            'Sistem verifikasi di server ini belum disetting oleh Admin.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const currentSession = captchaManager.getSession(interaction.user.id);
    if (!currentSession) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Sesi Kedaluwarsa',
            'Sesi verifikasi Anda telah habis waktunya. Silakan klik tombol **"Mulai Verifikasi"** kembali untuk mendapatkan kode baru!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const currentSessionCode = currentSession.code;

    // Bangun Modal Form
    const modal = new ModalBuilder()
      .setCustomId('verify_submit_modal')
      .setTitle('🛡️ Verifikasi Kode Keamanan');

    const captchaInput = new TextInputBuilder()
      .setCustomId('captcha_code_input')
      .setLabel(
        currentSession.type === 'math'
          ? `Berapa: ${currentSession.question} = ?`
          : `Ketik Kode: ${currentSessionCode}`
      )
      .setStyle(TextInputStyle.Short)
      .setPlaceholder(currentSession.type === 'math' ? 'Jawaban angka...' : `Ketik ${currentSessionCode} di sini...`)
      .setRequired(true)
      .setMinLength(1)
      .setMaxLength(8);

    const surveyInput = new TextInputBuilder()
      .setCustomId('captcha_survey_input')
      .setLabel('Tujuan bergabung (Opsional):')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Contoh: Ngobrol, bermain game, diskusi...')
      .setRequired(false)
      .setMaxLength(200);

    const row1 = new ActionRowBuilder().addComponents(captchaInput);
    const row2 = new ActionRowBuilder().addComponents(surveyInput);

    modal.addComponents(row1, row2);

    // Tampilkan modal ke layar member
    await interaction.showModal(modal);
  },
};
