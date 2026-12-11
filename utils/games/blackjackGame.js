const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const { formatCoins, recordGame, updateCoins } = require('../gameManager.js');

const SUITS = [
  { name: 'Spades', emoji: '♠️' },
  { name: 'Hearts', emoji: '♥️' },
  { name: 'Diamonds', emoji: '♦️' },
  { name: 'Clubs', emoji: '♣️' },
];

const VALUES = [
  { label: 'A', value: 11 },
  { label: '2', value: 2 },
  { label: '3', value: 3 },
  { label: '4', value: 4 },
  { label: '5', value: 5 },
  { label: '6', value: 6 },
  { label: '7', value: 7 },
  { label: '8', value: 8 },
  { label: '9', value: 9 },
  { label: '10', value: 10 },
  { label: 'J', value: 10 },
  { label: 'Q', value: 10 },
  { label: 'K', value: 10 },
];

const activeBjGames = new Map();

function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const val of VALUES) {
      deck.push({
        label: val.label,
        value: val.value,
        suit: suit.emoji,
        display: `\`[${val.label}${suit.emoji}]\``,
      });
    }
  }
  // Shuffle Fisher-Yates
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function calculateHand(hand) {
  let score = 0;
  let aceCount = 0;

  for (const card of hand) {
    score += card.value;
    if (card.label === 'A') aceCount++;
  }

  while (score > 21 && aceCount > 0) {
    score -= 10;
    aceCount--;
  }

  return score;
}

function createBlackjackGame(guildId, userId, bet = 100) {
  const gameId = `bj_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const deck = createDeck();

  const playerHand = [deck.pop(), deck.pop()];
  const dealerHand = [deck.pop(), deck.pop()];

  const game = {
    id: gameId,
    guildId,
    userId,
    bet,
    deck,
    playerHand,
    dealerHand,
    status: 'in_progress', // 'in_progress', 'player_bust', 'dealer_bust', 'player_win', 'dealer_win', 'push', 'blackjack'
    createdAt: Date.now(),
  };

  const playerScore = calculateHand(playerHand);
  const dealerScore = calculateHand(dealerHand);

  // Cek Natural Blackjack instan
  if (playerScore === 21 || dealerScore === 21) {
    if (playerScore === 21 && dealerScore === 21) {
      game.status = 'push';
    } else if (playerScore === 21) {
      game.status = 'blackjack';
      const reward = Math.floor(bet * 1.5);
      recordGame(guildId, userId, 'blackjack', 'win', reward);
    } else {
      game.status = 'dealer_win';
      recordGame(guildId, userId, 'blackjack', 'loss', -bet);
    }
  }

  activeBjGames.set(gameId, game);
  setTimeout(() => activeBjGames.delete(gameId), 15 * 60 * 1000);

  return game;
}

function getBlackjackGame(gameId) {
  return activeBjGames.get(gameId) || null;
}

function standBlackjack(game) {
  const playerScore = calculateHand(game.playerHand);
  let dealerScore = calculateHand(game.dealerHand);

  // Dealer harus menarik kartu hingga minimal 17
  while (dealerScore < 17 && game.deck.length > 0) {
    game.dealerHand.push(game.deck.pop());
    dealerScore = calculateHand(game.dealerHand);
  }

  if (dealerScore > 21) {
    game.status = 'dealer_bust';
    recordGame(game.guildId, game.userId, 'blackjack', 'win', game.bet);
  } else if (playerScore > dealerScore) {
    game.status = 'player_win';
    recordGame(game.guildId, game.userId, 'blackjack', 'win', game.bet);
  } else if (dealerScore > playerScore) {
    game.status = 'dealer_win';
    recordGame(game.guildId, game.userId, 'blackjack', 'loss', -game.bet);
  } else {
    game.status = 'push';
    recordGame(game.guildId, game.userId, 'blackjack', 'draw', 0);
  }

  return game;
}

function buildBlackjackEmbed(game) {
  const isOver = game.status !== 'in_progress';
  const playerScore = calculateHand(game.playerHand);
  const dealerScore = calculateHand(game.dealerHand);

  const playerCardStr = game.playerHand.map((c) => c.display).join(' ');
  const dealerCardStr = isOver
    ? game.dealerHand.map((c) => c.display).join(' ')
    : `${game.dealerHand[0].display} \`[🎴 ??]\``;

  const displayDealerScore = isOver ? `${dealerScore}` : `? (${game.dealerHand[0].value}+)`;

  const embed = new EmbedBuilder();

  let statusText = '💡 Klik **Hit** untuk menambah kartu, atau **Stand** jika sudah cukup.';
  let embedColor = '#38BDF8';

  if (game.status === 'blackjack') {
    statusText = `🎉 **BLACKJACK ALAMI!** Anda menang besar dengan rasio 3:2 (+${formatCoins(Math.floor(game.bet * 1.5))})!`;
    embedColor = '#10B981';
  } else if (game.status === 'player_win') {
    statusText = `🎉 **ANDA MENANG!** Skor Anda (${playerScore}) lebih tinggi dari Dealer (+${formatCoins(game.bet)})!`;
    embedColor = '#10B981';
  } else if (game.status === 'dealer_bust') {
    statusText = `🎉 **DEALER BUST (>21)!** Dealer melebihi 21, Anda menang (+${formatCoins(game.bet)})!`;
    embedColor = '#10B981';
  } else if (game.status === 'player_bust') {
    statusText = `💥 **BUST (>21)!** Kartu Anda melebihi 21. Dealer menang (-${formatCoins(game.bet)}).`;
    embedColor = '#EF4444';
  } else if (game.status === 'dealer_win') {
    statusText = `🔴 **DEALER MENANG!** Skor Dealer (${dealerScore}) mengungguli Anda (-${formatCoins(game.bet)}).`;
    embedColor = '#EF4444';
  } else if (game.status === 'push') {
    statusText = `🤝 **SERI (PUSH)!** Skor imbang ${playerScore}. Koin taruhan Anda dikembalikan penuh.`;
    embedColor = '#F59E0B';
  }

  embed
    .setColor(embedColor)
    .setTitle('🃏 Casino Royale — Blackjack 21')
    .setDescription(
      `Pemain: <@${game.userId}>\n` +
      `Taruhan: ${formatCoins(game.bet)}\n\n` +
      `**🤖 Kartu Dealer:** [Total: **${displayDealerScore}**]\n${dealerCardStr}\n\n` +
      `**👤 Kartu Anda:** [Total: **${playerScore}**]\n${playerCardStr}\n\n` +
      `> ${statusText}`
    )
    .setFooter({ text: 'Tujuan: Dekati angka 21 tanpa melebihinya.' })
    .setTimestamp();

  return embed;
}

function buildBlackjackComponents(game) {
  const isOver = game.status !== 'in_progress';
  const row = new ActionRowBuilder();

  if (!isOver) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`bj_action|${game.id}|hit`)
        .setLabel('Ambil Kartu (Hit)')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('🃏'),
      new ButtonBuilder()
        .setCustomId(`bj_action|${game.id}|stand`)
        .setLabel('Cukup (Stand)')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🛑'),
      new ButtonBuilder()
        .setCustomId(`bj_action|${game.id}|double`)
        .setLabel('Double Down')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('💰')
        .setDisabled(game.playerHand.length !== 2)
    );
  } else {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`bj_again|${game.bet}`)
        .setLabel('Main Lagi')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🔄')
    );
  }

  return [row];
}

module.exports = {
  createBlackjackGame,
  getBlackjackGame,
  calculateHand,
  standBlackjack,
  buildBlackjackEmbed,
  buildBlackjackComponents,
  activeBjGames,
};
