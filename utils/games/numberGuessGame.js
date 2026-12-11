const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require('discord.js');
const { formatCoins, recordGame } = require('../gameManager.js');

const activeGuessGames = new Map();

function createGuessGame(guildId, userId, bet = 50) {
  const gameId = `guess_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const targetNumber = Math.floor(Math.random() * 100) + 1;

  const game = {
    id: gameId,
    guildId,
    userId,
    targetNumber,
    bet,
    maxAttempts: 7,
    attemptsLeft: 7,
    guesses: [], // [{ number, hint }]
    status: 'in_progress', // 'in_progress', 'win', 'loss'
    createdAt: Date.now(),
  };

  activeGuessGames.set(gameId, game);
  setTimeout(() => activeGuessGames.delete(gameId), 15 * 60 * 1000);

  return game;
}

function getGuessGame(gameId) {
  return activeGuessGames.get(gameId) || null;
}

function processGuess(game, guessNum) {
  game.attemptsLeft -= 1;
  const target = game.targetNumber;

  let hint = '';
  if (guessNum === target) {
    game.status = 'win';
    hint = '🎯 Tepat Sekali!';
    const multiplier = Math.max(1, game.attemptsLeft + 1); // Lebih cepat menebak = hadiah lebih besar!
    const profit = game.bet * multiplier;
    recordGame(game.guildId, game.userId, 'tebakangka', 'win', profit);
  } else if (game.attemptsLeft <= 0) {
    game.status = 'loss';
    hint = `💀 Kesempatan Habis! Angka rahasia adalah **${target}**.`;
    recordGame(game.guildId, game.userId, 'tebakangka', 'loss', -game.bet);
  } else if (guessNum < target) {
    const diff = target - guessNum;
    hint = diff <= 5 ? '🔥 Sedikit lagi ke atas! (Jarak ≤ 5)' : '🔼 Terlalu Rendah! Coba angka lebih besar.';
  } else {
    const diff = guessNum - target;
    hint = diff <= 5 ? '🔥 Sedikit lagi ke bawah! (Jarak ≤ 5)' : '🔽 Terlalu Tinggi! Coba angka lebih kecil.';
  }

  game.guesses.push({ number: guessNum, hint });
  return game;
}

function buildGuessEmbed(game) {
  const isOver = game.status !== 'in_progress';
  const embed = new EmbedBuilder();

  let historyText = game.guesses.length === 0
    ? '*Belum ada tebakan. Klik tombol di bawah untuk memasukkan angka!*'
    : game.guesses
        .map((g, i) => `**#${i + 1}** Tebakan \`${g.number}\` ➔ ${g.hint}`)
        .join('\n');

  if (game.status === 'in_progress') {
    embed
      .setColor('#38BDF8')
      .setTitle('🔢 Tebak Angka Rahasia (1 — 100)')
      .setDescription(
        `Pemain: <@${game.userId}>\n` +
        `Taruhan: ${formatCoins(game.bet)}\n` +
        `Sisa Percobaan: **${game.attemptsLeft}** dari **${game.maxAttempts}** kesempatan\n\n` +
        `**📜 Riwayat Tebakan:**\n${historyText}\n\n` +
        `*Klik tombol **Masukkan Tebakan** di bawah ini!*`
      )
      .setFooter({ text: 'Tebak lebih cepat untuk multiplier koin lebih besar!' });
  } else if (game.status === 'win') {
    const multiplier = game.attemptsLeft + 2;
    embed
      .setColor('#10B981')
      .setTitle('🎉 TEBAKAN ANDA BENAR!')
      .setDescription(
        `Pemain: <@${game.userId}>\n\n` +
        `🎯 Angka Rahasia: **${game.targetNumber}**\n` +
        `Sisa Percobaan: **${game.attemptsLeft}** kesempatan tersisa!\n\n` +
        `**📜 Riwayat Tebakan:**\n${historyText}\n\n` +
        `💰 **Hadiah Kemenangan:** +${formatCoins(game.bet * multiplier)} (Bonus Kecepatan: **${multiplier}x**)!`
      )
      .setFooter({ text: 'Luar biasa! Insting tebakan Anda sangat tajam.' })
      .setTimestamp();
  } else if (game.status === 'loss') {
    embed
      .setColor('#EF4444')
      .setTitle('💀 KESEMPATAN ANDA HABIS!')
      .setDescription(
        `Pemain: <@${game.userId}>\n\n` +
        `🎯 Angka Rahasia yang benar adalah: **${game.targetNumber}**\n\n` +
        `**📜 Riwayat Tebakan:**\n${historyText}\n\n` +
        `💸 Anda kehilangan ${formatCoins(game.bet)}. Jangan menyerah, coba lagi!`
      )
      .setFooter({ text: 'Game Over' })
      .setTimestamp();
  }

  return embed;
}

function buildGuessComponents(game) {
  const isOver = game.status !== 'in_progress';
  const row = new ActionRowBuilder();

  if (!isOver) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`guess_modal_btn|${game.id}`)
        .setLabel('Masukkan Tebakan')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('🔢'),
      new ButtonBuilder()
        .setCustomId(`guess_giveup|${game.id}`)
        .setLabel('Menyerah')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🏳️')
    );
  } else {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`guess_again|${game.bet}`)
        .setLabel('Main Lagi')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🔄')
    );
  }

  return [row];
}

module.exports = {
  createGuessGame,
  getGuessGame,
  processGuess,
  buildGuessEmbed,
  buildGuessComponents,
  activeGuessGames,
};
