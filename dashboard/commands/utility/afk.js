const { SlashCommandBuilder } = require('discord.js');
const { setAfk } = require('../../utils/afkManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('afk')
    .setDescription('Mengaktifkan status AFK (Away From Keyboard) saat Anda sedang tidak di Discord')
    .addStringOption((opt) =>
      opt
        .setName('alasan')
        .setDescription('Alasan Anda AFK (contoh: Belajar, Tidur, Makan)')
        .setRequired(false)
        .setMaxLength(150)
    ),

  async execute(interaction) {
    const reason = interaction.options.getString('alasan') || 'Sedang sibuk / tidak berada di tempat';

    setAfk(interaction.user.id, reason);

    return interaction.reply({
      embeds: [
        BotEmbed.info(
          '💤 Status AFK Aktif',
          `Hai **${interaction.user.displayName || interaction.user.username}**, status AFK Anda telah diaktifkan!\n\n` +
          `• **Alasan:** ${reason}\n` +
          `• **Waktu:** <t:${Math.floor(Date.now() / 1000)}:R>\n\n` +
          `*Jika ada yang me-mention Anda di chat, bot akan memberi tahu bahwa Anda sedang AFK. Cukup kirim pesan di server untuk mematikan status AFK secara otomatis.*`
        ),
      ],
    });
  },
};
