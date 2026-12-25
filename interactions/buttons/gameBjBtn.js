const { MessageFlags } = require('discord.js');
const {
  getBlackjackGame,
  calculateHand,
  standBlackjack,
  buildBlackjackEmbed,
  buildBlackjackComponents,
  createBlackjackGame,
} = require('../../utils/games/blackjackGame.js');
const { recordGame, getUserStats, formatCoins } = require('../../utils/gameManager.js');
const { renderBlackjackBoard } = require('../../utils/games/gameRenderer.js');

function buildVisualBjPayload(game) {
  return {
    embeds: [buildBlackjackEmbed(game).setImage('attachment://blackjack-board.png')],
    files: [renderBlackjackBoard(game, calculateHand)],
    attachments: [],
    components: buildBlackjackComponents(game),
  };
}

module.exports = {
  customId: ['bj_action', 'bj_again'],

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const action = parts[0];

    // Main Lagi
    if (action === 'bj_again') {
      const bet = parseInt(parts[1], 10) || 100;
      const stats = getUserStats(interaction.guildId, interaction.user.id);

      if (stats.coins < bet) {
        return interaction.reply({
          content: `❌ Koin Anda tidak mencukupi (${formatCoins(stats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const newGame = createBlackjackGame(interaction.guildId, interaction.user.id, bet);
      return interaction.update(buildVisualBjPayload(newGame));
    }

    const gameId = parts[1];
    const move = parts[2]; // 'hit', 'stand', 'double'

    const game = getBlackjackGame(gameId);
    if (!game) {
      return interaction.reply({
        content: '⚠️ Sesi Blackjack ini telah berakhir atau kedaluwarsa.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (interaction.user.id !== game.userId) {
      return interaction.reply({
        content: '⛔ Ini bukan meja permainan Anda!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (game.status !== 'in_progress') {
      return interaction.reply({
        content: '⚠️ Permainan ini sudah selesai.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // HIT: Ambil 1 kartu
    if (move === 'hit') {
      game.playerHand.push(game.deck.pop());
      const score = calculateHand(game.playerHand);

      if (score > 21) {
        game.status = 'player_bust';
        recordGame(game.guildId, game.userId, 'blackjack', 'loss', -game.bet);
      }

      return interaction.update(buildVisualBjPayload(game));
    }

    // STAND: Giliran Dealer
    if (move === 'stand') {
      standBlackjack(game);

      return interaction.update(buildVisualBjPayload(game));
    }

    // DOUBLE DOWN: Gandakan taruhan, ambil 1 kartu, lalu stand
    if (move === 'double') {
      const stats = getUserStats(game.guildId, game.userId);
      if (stats.coins < game.bet * 2) {
        return interaction.reply({
          content: `❌ Koin tidak mencukupi untuk Double Down! Butuh total ${formatCoins(game.bet * 2)}.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      game.bet *= 2;
      game.playerHand.push(game.deck.pop());
      const score = calculateHand(game.playerHand);

      if (score > 21) {
        game.status = 'player_bust';
        recordGame(game.guildId, game.userId, 'blackjack', 'loss', -game.bet);
      } else {
        standBlackjack(game);
      }

      return interaction.update(buildVisualBjPayload(game));
    }
  },
};
