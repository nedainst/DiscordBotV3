const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const { formatCoins, recordGame } = require('../gameManager.js');

const CHOICES = {
  rock: { label: 'Batu', emoji: '🪨', beats: 'scissors' },
  paper: { label: 'Kertas', emoji: '📄', beats: 'rock' },
  scissors: { label: 'Gunting', emoji: '✂️', beats: 'paper' },
};

const activeRpsPvP = new Map();

function playRpsSolo(guildId, userId, playerChoice, bet = 50) {
  const keys = Object.keys(CHOICES);
  const botChoiceKey = keys[Math.floor(Math.random() * keys.length)];

  const pChoice = CHOICES[playerChoice];
  const bChoice = CHOICES[botChoiceKey];

  let outcome = 'draw';
  let profit = 0;

  if (pChoice.beats === botChoiceKey) {
    outcome = 'win';
    profit = bet;
  } else if (bChoice.beats === playerChoice) {
    outcome = 'loss';
    profit = -bet;
  }

  recordGame(guildId, userId, 'rps', outcome, profit);

  return {
    playerChoice: pChoice,
    botChoice: bChoice,
    outcome,
    bet,
    profit,
  };
}

function createRpsPvP(challenger, opponent, guildId, bet = 100) {
  const gameId = `rps_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const game = {
    id: gameId,
    guildId,
    challenger, // { id, username }
    opponent,   // { id, username }
    bet,
    choices: {}, // { [userId]: 'rock' | 'paper' | 'scissors' }
    status: 'in_progress', // 'in_progress', 'finished'
    createdAt: Date.now(),
  };

  activeRpsPvP.set(gameId, game);
  setTimeout(() => activeRpsPvP.delete(gameId), 15 * 60 * 1000);
  return game;
}

function getRpsPvP(gameId) {
  return activeRpsPvP.get(gameId) || null;
}

function buildRpsSoloEmbed(result, user) {
  const isWin = result.outcome === 'win';
  const isDraw = result.outcome === 'draw';

  let embedColor = '#10B981';
  let statusText = `🎉 **ANDA MENANG!** ${result.playerChoice.emoji} mengalahkan ${result.botChoice.emoji} (+${formatCoins(result.profit)})!`;

  if (isDraw) {
    embedColor = '#F59E0B';
    statusText = `🤝 **SERI!** Anda dan Bot sama-sama memilih ${result.playerChoice.emoji}. Taruhan dikembalikan.`;
  } else if (!isWin) {
    embedColor = '#EF4444';
    statusText = `🔴 **BOT MENANG!** ${result.botChoice.emoji} mengalahkan ${result.playerChoice.emoji} (-${formatCoins(result.bet)}).`;
  }

  const embed = new EmbedBuilder()
    .setColor(embedColor)
    .setTitle('✊ Suit — Gunting Batu Kertas')
    .setDescription(
      `Pemain: <@${user.id}>\n` +
      `Taruhan: ${formatCoins(result.bet)}\n\n` +
      `👤 Pilihan Anda: ${result.playerChoice.emoji} **${result.playerChoice.label}**\n` +
      `🤖 Pilihan Bot: ${result.botChoice.emoji} **${result.botChoice.label}**\n\n` +
      `> ${statusText}`
    )
    .setFooter({ text: 'Klik tombol di bawah untuk menantang kembali!' })
    .setTimestamp();

  return embed;
}

function buildRpsSoloComponents(bet = 50) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`rps_play|rock|${bet}`)
      .setLabel('Batu')
      .setEmoji('🪨')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`rps_play|paper|${bet}`)
      .setLabel('Kertas')
      .setEmoji('📄')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`rps_play|scissors|${bet}`)
      .setLabel('Gunting')
      .setEmoji('✂️')
      .setStyle(ButtonStyle.Danger)
  );

  return [row];
}

module.exports = {
  CHOICES,
  playRpsSolo,
  createRpsPvP,
  getRpsPvP,
  buildRpsSoloEmbed,
  buildRpsSoloComponents,
  activeRpsPvP,
};
