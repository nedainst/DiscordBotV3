const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const {
  createTttGame,
  buildTttEmbed,
  buildTttComponents,
} = require('../../utils/games/tictactoeGame.js');
const { getUserStats, formatCoins } = require('../../utils/gameManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tictactoe')
    .setDescription('Mainkan Tic-Tac-Toe (XOX 3x3) melawan Bot atau teman')
    .addUserOption((opt) =>
      opt.setName('lawan').setDescription('Pilih teman untuk ditantang (kosongkan untuk lawan Bot)').setRequired(false)
    )
    .addIntegerOption((opt) =>
      opt.setName('taruhan').setDescription('Jumlah koin taruhan (minimal 10)').setMinValue(10).setMaxValue(50000).setRequired(false)
    ),

  async execute(interaction) {
    const bet = interaction.options.getInteger('taruhan') || 50;
    const userStats = getUserStats(interaction.guildId, interaction.user.id);

    if (userStats.coins < bet) {
      return interaction.reply({
        content: `❌ Saldo koin Anda tidak mencukupi! Anda memiliki ${formatCoins(userStats.coins)}, taruhan yang diminta: ${formatCoins(bet)}. Gunakan \`/game daily\` untuk mengambil koin gratis!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const opponent = interaction.options.getUser('lawan');
    const isVsBot = !opponent || opponent.id === interaction.client.user.id || opponent.bot;

    const playerX = { id: interaction.user.id, username: interaction.user.username };
    const playerO = isVsBot
      ? { id: interaction.client.user.id, username: 'Bot AI', isBot: true }
      : { id: opponent.id, username: opponent.username, isBot: false };

    const game = createTttGame(playerX, playerO, interaction.guildId, bet);
    const embed = buildTttEmbed(game);
    const components = buildTttComponents(game);

    return interaction.reply({
      embeds: [embed],
      components,
    });
  },
};
