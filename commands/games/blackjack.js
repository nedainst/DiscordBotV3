const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const {
  createBlackjackGame,
  buildBlackjackEmbed,
  buildBlackjackComponents,
} = require('../../utils/games/blackjackGame.js');
const { getUserStats, formatCoins } = require('../../utils/gameManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('blackjack')
    .setDescription('Mainkan Blackjack 21 kartu kasino melawan Dealer Bot')
    .addIntegerOption((opt) =>
      opt.setName('taruhan').setDescription('Jumlah koin taruhan (minimal 10)').setMinValue(10).setMaxValue(50000).setRequired(false)
    ),

  async execute(interaction) {
    const bet = interaction.options.getInteger('taruhan') || 100;
    const userStats = getUserStats(interaction.guildId, interaction.user.id);

    if (userStats.coins < bet) {
      return interaction.reply({
        content: `❌ Saldo koin tidak mencukupi (${formatCoins(userStats.coins)}). Taruhan minimal: ${formatCoins(bet)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const game = createBlackjackGame(interaction.guildId, interaction.user.id, bet);
    const embed = buildBlackjackEmbed(game);
    const components = buildBlackjackComponents(game);

    return interaction.reply({
      embeds: [embed],
      components,
    });
  },
};
