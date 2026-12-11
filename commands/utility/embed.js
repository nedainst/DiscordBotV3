/**
 * Slash Command: /embed
 * Mengonversi tautan media sosial (Instagram, TikTok, X/Twitter, YouTube, Reddit)
 * menjadi Discord Embed yang informatif, rapi, dan konsisten.
 */

const { SlashCommandBuilder } = require('discord.js');
const { socialEmbedManager } = require('../../utils/socialEmbed/socialEmbedManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Tampilkan pratinjau embed postingan media sosial (YouTube, X, TikTok, Reddit, Instagram)')
    .addStringOption((opt) =>
      opt
        .setName('url')
        .setDescription('Tautan URL postingan media sosial yang ingin ditampilkan')
        .setRequired(true)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('private')
        .setDescription('Kirimkan embed hanya untuk Anda sendiri (pesan rahasia / ephemeral)')
        .setRequired(false)
    ),

  async execute(interaction) {
    return await socialEmbedManager.handleSlashCommand(interaction);
  },
};
