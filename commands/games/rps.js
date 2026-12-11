const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const {
  playRpsSolo,
  buildRpsSoloEmbed,
  buildRpsSoloComponents,
} = require('../../utils/games/rpsGame.js');
const { getUserStats, formatCoins } = require('../../utils/gameManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('rps')
    .setDescription('Suit Gunting Batu Kertas melawan Bot berhadiah koin')
    .addStringOption((opt) =>
      opt
        .setName('pilihan')
        .setDescription('Pilihan suit Anda')
        .setRequired(false)
        .addChoices(
          { name: '🪨 Batu', value: 'rock' },
          { name: '📄 Kertas', value: 'paper' },
          { name: '✂️ Gunting', value: 'scissors' }
        )
    )
    .addIntegerOption((opt) =>
      opt.setName('taruhan').setDescription('Jumlah koin taruhan (minimal 10)').setMinValue(10).setMaxValue(50000).setRequired(false)
    ),

  async execute(interaction) {
    const choice = interaction.options.getString('pilihan');
    const bet = interaction.options.getInteger('taruhan') || 50;
    const userStats = getUserStats(interaction.guildId, interaction.user.id);

    if (userStats.coins < bet) {
      return interaction.reply({
        content: `❌ Saldo koin tidak mencukupi (${formatCoins(userStats.coins)}). Taruhan: ${formatCoins(bet)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (choice) {
      const result = playRpsSolo(interaction.guildId, interaction.user.id, choice, bet);
      const embed = buildRpsSoloEmbed(result, interaction.user);
      const components = buildRpsSoloComponents(bet);
      return interaction.reply({ embeds: [embed], components });
    }

    const embed = new EmbedBuilder()
      .setColor('#38BDF8')
      .setTitle('✊ Suit — Gunting Batu Kertas')
      .setDescription(
        `Pemain: <@${interaction.user.id}>\n` +
        `Taruhan: ${formatCoins(bet)}\n\n` +
        `*Pilih salah satu tombol di bawah ini untuk mengadu pilihan dengan Bot!*`
      );
    const components = buildRpsSoloComponents(bet);
    return interaction.reply({ embeds: [embed], components });
  },
};
