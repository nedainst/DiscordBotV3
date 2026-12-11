const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const { formatCoins, recordGame } = require('../gameManager.js');

const WIN_COMBOS = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // Baris
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // Kolom
  [0, 4, 8], [2, 4, 6],             // Diagonal
];

const activeGames = new Map();

function checkWinner(board) {
  for (const [a, b, c] of WIN_COMBOS) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], combo: [a, b, c] };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw' };
  }
  return null;
}

function getBestBotMove(board, botSymbol, playerSymbol) {
  // 1. Cek apakah bot bisa langsung menang
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) {
      board[i] = botSymbol;
      if (checkWinner(board)?.winner === botSymbol) {
        board[i] = null;
        return i;
      }
      board[i] = null;
    }
  }

  // 2. Blokir pemain jika pemain bisa menang dalam 1 langkah
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) {
      board[i] = playerSymbol;
      if (checkWinner(board)?.winner === playerSymbol) {
        board[i] = null;
        return i;
      }
      board[i] = null;
    }
  }

  // 3. Ambil titik tengah jika kosong
  if (board[4] === null) return 4;

  // 4. Ambil sudut acak
  const corners = [0, 2, 6, 8].filter((i) => board[i] === null);
  if (corners.length > 0) {
    return corners[Math.floor(Math.random() * corners.length)];
  }

  // 5. Ambil sembarang kotak yang tersisa
  const available = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) available.push(i);
  }
  return available[Math.floor(Math.random() * available.length)];
}

function createTttGame(playerX, playerO, guildId, bet = 50) {
  const gameId = `ttt_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const game = {
    id: gameId,
    guildId,
    board: Array(9).fill(null),
    playerX: playerX, // { id, username }
    playerO: playerO, // { id, username, isBot }
    currentTurn: 'X',
    bet,
    status: 'in_progress', // 'in_progress', 'win', 'draw', 'surrendered'
    winner: null,
    winningCombo: [],
    createdAt: Date.now(),
  };

  activeGames.set(gameId, game);
  // Auto cleanup game jika tidak aktif > 15 menit
  setTimeout(() => activeGames.delete(gameId), 15 * 60 * 1000);

  return game;
}

function getTttGame(gameId) {
  return activeGames.get(gameId) || null;
}

function buildTttComponents(game) {
  const rows = [];
  const isOver = game.status !== 'in_progress';

  for (let r = 0; r < 3; r++) {
    const actionRow = new ActionRowBuilder();
    for (let c = 0; c < 3; c++) {
      const idx = r * 3 + c;
      const cellVal = game.board[idx];

      const btn = new ButtonBuilder()
        .setCustomId(`ttt_cell|${game.id}|${idx}`)
        .setDisabled(isOver || cellVal !== null);

      if (cellVal === 'X') {
        btn.setEmoji('❌')
          .setStyle(game.winningCombo.includes(idx) ? ButtonStyle.Success : ButtonStyle.Danger);
      } else if (cellVal === 'O') {
        btn.setEmoji('⭕')
          .setStyle(game.winningCombo.includes(idx) ? ButtonStyle.Success : ButtonStyle.Primary);
      } else {
        btn.setEmoji('⬛')
          .setStyle(ButtonStyle.Secondary);
      }

      actionRow.addComponents(btn);
    }
    rows.push(actionRow);
  }

  // Row 4: Aksi Menyerah
  if (!isOver) {
    const controlRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`ttt_action|${game.id}|surrender`)
        .setLabel('Menyerah')
        .setEmoji('🏳️')
        .setStyle(ButtonStyle.Secondary)
    );
    rows.push(controlRow);
  }

  return rows;
}

function buildTttEmbed(game) {
  const isOver = game.status !== 'in_progress';
  const embed = new EmbedBuilder();

  const isVsBot = Boolean(game.playerO.isBot);
  const title = isVsBot
    ? `⚔️ Tic-Tac-Toe: <@${game.playerX.id}> vs 🤖 Bot`
    : `⚔️ Tic-Tac-Toe: <@${game.playerX.id}> vs <@${game.playerO.id}>`;

  if (game.status === 'in_progress') {
    const turnPlayer = game.currentTurn === 'X' ? game.playerX : game.playerO;
    const turnEmoji = game.currentTurn === 'X' ? '❌' : '⭕';

    embed
      .setColor('#38BDF8')
      .setTitle('⚔️ Arena Tic-Tac-Toe (XOX)')
      .setDescription(
        `${title}\n\n` +
        `🎯 **Giliran Saat Ini:** ${turnEmoji} <@${turnPlayer.id}>\n` +
        `💰 **Taruhan:** ${formatCoins(game.bet)}\n\n` +
        `*Klik kotak ⬛ pada papan di bawah untuk menempatkan simbol Anda.*`
      )
      .setFooter({ text: 'Waktu per giliran: 60 detik' });
  } else if (game.status === 'win') {
    const isX = game.winner === 'X';
    const winnerPlayer = isX ? game.playerX : game.playerO;
    const isBotWin = Boolean(winnerPlayer.isBot);

    embed
      .setColor('#10B981')
      .setTitle('🏆 Permainan Selesai — Kemenangan!')
      .setDescription(
        `${title}\n\n` +
        `🎉 Pemenang: **${isBotWin ? '🤖 Bot' : `<@${winnerPlayer.id}>`}** (${isX ? '❌' : '⭕'})!\n` +
        `💰 **Hadiah Pemenang:** ${formatCoins(game.bet * 2)}`
      )
      .setFooter({ text: 'Selamat kepada pemenang!' });
  } else if (game.status === 'draw') {
    embed
      .setColor('#F59E0B')
      .setTitle('🤝 Permainan Berakhir Seri (Draw)!')
      .setDescription(
        `${title}\n\n` +
        `Papan penuh dan tidak ada pemenang. Koin taruhan telah dikembalikan ke masing-masing pemain!`
      )
      .setFooter({ text: 'Pertandingan yang sangat sengit!' });
  } else if (game.status === 'surrendered') {
    const surrenderedBy = game.winner === 'X' ? game.playerO : game.playerX;
    const winnerPlayer = game.winner === 'X' ? game.playerX : game.playerO;

    embed
      .setColor('#EF4444')
      .setTitle('🏳️ Permainan Berakhir — Menyerah!')
      .setDescription(
        `<@${surrenderedBy.id}> menyerah dari permainan!\n\n` +
        `🏆 Pemenang: **<@${winnerPlayer.id}>** memenangkan ${formatCoins(game.bet * 2)}!`
      );
  }

  return embed;
}

module.exports = {
  createTttGame,
  getTttGame,
  checkWinner,
  getBestBotMove,
  buildTttComponents,
  buildTttEmbed,
  activeGames,
};
