const { MessageFlags } = require('discord.js');
const {
  getTttGame,
  checkWinner,
  getBestBotMove,
  buildTttEmbed,
  buildTttComponents,
} = require('../../utils/games/tictactoeGame.js');
const { recordGame } = require('../../utils/gameManager.js');
const { renderTttBoard } = require('../../utils/games/gameRenderer.js');

function buildVisualTttPayload(game) {
  return {
    embeds: [buildTttEmbed(game).setImage('attachment://ttt-board.png')],
    files: [renderTttBoard(game)],
    attachments: [],
    components: buildTttComponents(game),
  };
}

module.exports = {
  customId: ['ttt_cell', 'ttt_action'],

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const actionType = parts[0];
    const gameId = parts[1];

    const game = getTttGame(gameId);
    if (!game) {
      return interaction.reply({
        content: '⚠️ Sesi permainan Tic-Tac-Toe ini telah kedaluwarsa atau selesai.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (game.status !== 'in_progress') {
      return interaction.reply({
        content: '⚠️ Permainan ini sudah berakhir.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Aksi 1: Menyerah (Surrender)
    if (actionType === 'ttt_action' && parts[2] === 'surrender') {
      const isPlayerX = interaction.user.id === game.playerX.id;
      const isPlayerO = interaction.user.id === game.playerO.id;

      if (!isPlayerX && !isPlayerO) {
        return interaction.reply({
          content: '⛔ Anda bukan pemain dalam sesi permainan ini!',
          flags: MessageFlags.Ephemeral,
        });
      }

      game.status = 'surrendered';
      game.winner = isPlayerX ? 'O' : 'X';

      const winnerPlayer = isPlayerX ? game.playerO : game.playerX;
      const loserPlayer = isPlayerX ? game.playerX : game.playerO;

      if (!winnerPlayer.isBot) {
        recordGame(game.guildId, winnerPlayer.id, 'tictactoe', 'win', game.bet);
      }
      recordGame(game.guildId, loserPlayer.id, 'tictactoe', 'loss', -game.bet);

      return interaction.update(buildVisualTttPayload(game));
    }

    // Aksi 2: Klik Kotak (Cell Click)
    if (actionType === 'ttt_cell') {
      const cellIndex = parseInt(parts[2], 10);
      const currentTurnPlayer = game.currentTurn === 'X' ? game.playerX : game.playerO;

      // Validasi giliran
      if (interaction.user.id !== currentTurnPlayer.id) {
        return interaction.reply({
          content: `⛔ Bukan giliran Anda! Sekarang adalah giliran <@${currentTurnPlayer.id}>.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (game.board[cellIndex] !== null) {
        return interaction.reply({
          content: '⚠️ Kotak ini sudah terisi, pilih kotak lain!',
          flags: MessageFlags.Ephemeral,
        });
      }

      // Tempatkan simbol pemain
      game.board[cellIndex] = game.currentTurn;

      // Cek apakah pemain ini menang
      const winCheck = checkWinner(game.board);
      if (winCheck) {
        if (winCheck.winner === 'draw') {
          game.status = 'draw';
          recordGame(game.guildId, game.playerX.id, 'tictactoe', 'draw', 0);
          if (!game.playerO.isBot) {
            recordGame(game.guildId, game.playerO.id, 'tictactoe', 'draw', 0);
          }
        } else {
          game.status = 'win';
          game.winner = winCheck.winner;
          game.winningCombo = winCheck.combo || [];

          const winner = game.winner === 'X' ? game.playerX : game.playerO;
          const loser = game.winner === 'X' ? game.playerO : game.playerX;

          if (!winner.isBot) recordGame(game.guildId, winner.id, 'tictactoe', 'win', game.bet);
          if (!loser.isBot) recordGame(game.guildId, loser.id, 'tictactoe', 'loss', -game.bet);
        }

        return interaction.update({
          embeds: [buildTttEmbed(game)],
          components: buildTttComponents(game),
        });
      }

      // Alihkan giliran ke lawan
      game.currentTurn = game.currentTurn === 'X' ? 'O' : 'X';

      // Jika lawan adalah Bot, jalankan langkah AI Bot secara otomatis
      if (game.playerO.isBot && game.currentTurn === 'O') {
        const botMove = getBestBotMove(game.board, 'O', 'X');
        if (botMove !== undefined && botMove !== null) {
          game.board[botMove] = 'O';

          const botWinCheck = checkWinner(game.board);
          if (botWinCheck) {
            if (botWinCheck.winner === 'draw') {
              game.status = 'draw';
              recordGame(game.guildId, game.playerX.id, 'tictactoe', 'draw', 0);
            } else {
              game.status = 'win';
              game.winner = 'O';
              game.winningCombo = botWinCheck.combo || [];
              recordGame(game.guildId, game.playerX.id, 'tictactoe', 'loss', -game.bet);
            }
          } else {
            game.currentTurn = 'X';
          }
        }
      }

      return interaction.update(buildVisualTttPayload(game));
    }
  },
};
