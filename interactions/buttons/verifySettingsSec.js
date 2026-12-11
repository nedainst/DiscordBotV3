const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  customId: 'verify_cfg_sec_modal',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    const modal = new ModalBuilder()
      .setCustomId('verify_sec_modal')
      .setTitle('Pengaturan Proteksi & DM Sambutan');

    const minAgeInput = new TextInputBuilder()
      .setCustomId('min_age_input')
      .setLabel('Minimal Usia Akun (Hari, 0 = Nonaktif)')
      .setStyle(TextInputStyle.Short)
      .setValue(String(serverConfig.verifyMinAccountAgeDays || 0))
      .setPlaceholder('Contoh: 0, 3, 7, 14...')
      .setRequired(true)
      .setMaxLength(3);

    const maxAttemptsInput = new TextInputBuilder()
      .setCustomId('max_attempts_input')
      .setLabel('Batas Percobaan Gagal Sebelum Lockout')
      .setStyle(TextInputStyle.Short)
      .setValue(String(serverConfig.verifyMaxAttempts || 3))
      .setPlaceholder('Contoh: 3 (1 sampai 5)')
      .setRequired(true)
      .setMaxLength(1);

    const dmWelcomeInput = new TextInputBuilder()
      .setCustomId('dm_welcome_input')
      .setLabel('Kirim DM Sambutan? (YA / TIDAK)')
      .setStyle(TextInputStyle.Short)
      .setValue(serverConfig.verifyDmWelcome ? 'YA' : 'TIDAK')
      .setPlaceholder('YA atau TIDAK')
      .setRequired(true)
      .setMaxLength(5);

    const dmMsgInput = new TextInputBuilder()
      .setCustomId('dm_msg_input')
      .setLabel('Pesan DM Sambutan ({user}, {server})')
      .setStyle(TextInputStyle.Paragraph)
      .setValue(serverConfig.verifyDmMessage || 'Selamat, kamu telah berhasil terverifikasi di server **{server}**! 🎉')
      .setPlaceholder('Pesan selamat datang via direct message...')
      .setRequired(false)
      .setMaxLength(500);

    modal.addComponents(
      new ActionRowBuilder().addComponents(minAgeInput),
      new ActionRowBuilder().addComponents(maxAttemptsInput),
      new ActionRowBuilder().addComponents(dmWelcomeInput),
      new ActionRowBuilder().addComponents(dmMsgInput)
    );

    await interaction.showModal(modal);
  },
};
