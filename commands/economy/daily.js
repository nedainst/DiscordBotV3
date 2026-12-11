const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { claimDaily } = require('../../utils/economyManager.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('daily')
    .setDescription('Ambil hadiah koin harian Anda!'),

  async execute(interaction) {
    const reward = 500; // Reward tetap 500 koin
    const result = claimDaily(interaction.guildId, interaction.user.id, reward);

    if (!result.success) {
      const hours = Math.floor(result.remaining / (1000 * 60 * 60));
      const minutes = Math.floor((result.remaining % (1000 * 60 * 60)) / (1000 * 60));
      
      const errEmbed = new EmbedBuilder()
        .setColor(config.colors.danger)
        .setTitle('⏳ Waktu Belum Tiba!')
        .setDescription(`Anda sudah mengambil hadiah harian Anda hari ini.\nSilakan kembali lagi dalam **${hours} jam ${minutes} menit**.`)
        .setTimestamp();
      
      return interaction.reply({ embeds: [errEmbed] });
    }

    // Catat progres klaim harian untuk quest & streak
    try {
      const { recordProgress: recordQuestProgress } = require('../../utils/questManager.js');
      recordQuestProgress(interaction.guildId, interaction.user.id, 'daily', 1);
    } catch (_) {}

    const embed = new EmbedBuilder()
      .setColor(config.colors.success)
      .setTitle('🎁 Hadiah Harian Berhasil Diambil!')
      .setDescription(`Selamat! Anda mendapatkan **${reward} Koin** hari ini.\nTotal Saldo Anda sekarang: **${result.newBalance.toLocaleString()} Koin**.`)
      .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
      .setTimestamp();

    return interaction.reply({ embeds: [embed] });
  },
};
