const crypto = require('crypto');
const {
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { recordGame, formatCoins } = require('../gameManager.js');
const { renderHangmanBoard } = require('./gameRenderer.js');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const MAX_MISTAKES = 6;

const WORD_BANK = [
  // Teknologi & Komputer
  { word: 'SERVER', category: 'Teknologi' },
  { word: 'CODING', category: 'Teknologi' },
  { word: 'PYTHON', category: 'Teknologi' },
  { word: 'LAPTOP', category: 'Teknologi' },
  { word: 'ROUTER', category: 'Teknologi' },
  { word: 'GITHUB', category: 'Teknologi' },
  { word: 'BINARY', category: 'Teknologi' },
  { word: 'SYSTEM', category: 'Teknologi' },
  { word: 'SCRIPT', category: 'Teknologi' },
  { word: 'DOCKER', category: 'Teknologi' },
  // Gaming
  { word: 'ARCADE', category: 'Gaming' },
  { word: 'PLAYER', category: 'Gaming' },
  { word: 'SHIELD', category: 'Gaming' },
  { word: 'COMBAT', category: 'Gaming' },
  { word: 'QUESTS', category: 'Gaming' },
  { word: 'DRAGON', category: 'Gaming' },
  { word: 'SWORD', category: 'Gaming' },
  { word: 'SNIPER', category: 'Gaming' },
  { word: 'CLUTCH', category: 'Gaming' },
  { word: 'RANKED', category: 'Gaming' },
  // Alam & Ruang Angkasa
  { word: 'PLANET', category: 'Luar Angkasa' },
  { word: 'GALAXY', category: 'Luar Angkasa' },
  { word: 'METEOR', category: 'Luar Angkasa' },
  { word: 'SATURN', category: 'Luar Angkasa' },
  { word: 'NEBULA', category: 'Luar Angkasa' },
  { word: 'HUTAN', category: 'Alam' },
  { word: 'GUNUNG', category: 'Alam' },
  { word: 'PANTAI', category: 'Alam' },
  { word: 'PELANGI', category: 'Alam' },
  { word: 'BADAI', category: 'Alam' },
  // Hewan
  { word: 'HARIMAU', category: 'Hewan' },
  { word: 'ELANG', category: 'Hewan' },
  { word: 'PAUS', category: 'Hewan' },
  { word: 'PANDA', category: 'Hewan' },
  { word: 'RUBAH', category: 'Hewan' },
  { word: 'KUCING', category: 'Hewan' },
  { word: 'SERIGALA', category: 'Hewan' },
  // Makanan & Minuman
  { word: 'RENDANG', category: 'Kuliner' },
  { word: 'BAKSO', category: 'Kuliner' },
  { word: 'RAMEN', category: 'Kuliner' },
  { word: 'COKLAT', category: 'Kuliner' },
  { word: 'PIZZA', category: 'Kuliner' },
  { word: 'SUSHI', category: 'Kuliner' },
  { word: 'KOPI', category: 'Kuliner' },
  // Kata Umum
  { word: 'MUSIK', category: 'Hiburan' },
  { word: 'KOMIK', category: 'Hiburan' },
  { word: 'MISTERI', category: 'Hiburan' },
  { word: 'SAHABAT', category: 'Komunitas' },
  { word: 'RAHASIA', category: 'Komunitas' },
  { word: 'JUARA', category: 'Komunitas' },
];

const activeHangmans = new Map();

setInterval(() => {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, g] of activeHangmans.entries()) {
    if (g.createdAt < cutoff) activeHangmans.delete(id);
  }
}, 5 * 60 * 1000).unref();

function createHangmanGame(guildId, userId) {
  const id = crypto.randomBytes(4).toString('hex');
  const picked = WORD_BANK[crypto.randomInt(0, WORD_BANK.length)];
  const game = {
    id,
    guildId,
    userId,
    word: picked.word.toUpperCase(),
    category: picked.category,
    guessed: new Set(),
    mistakes: 0,
    maxMistakes: MAX_MISTAKES,
    hintUsed: false,
    status: 'playing', // 'playing' | 'won' | 'lost'
    reward: 0,
    createdAt: Date.now(),
  };
  activeHangmans.set(id, game);
  return game;
}

function getHangmanGame(id) {
  return activeHangmans.get(id) || null;
}

function checkWinCondition(game) {
  const allRevealed = game.word.split('').every((ch) => game.guessed.has(ch));
  if (allRevealed) {
    game.status = 'won';
    const base = 180 + (game.maxMistakes - game.mistakes) * 30;
    game.reward = Math.max(80, game.hintUsed ? base - 40 : base);
    recordGame(game.guildId, game.userId, 'hangman', 'win', game.reward);
    activeHangmans.delete(game.id);
    return;
  }
  if (game.mistakes >= game.maxMistakes) {
    game.status = 'lost';
    game.reward = 0;
    recordGame(game.guildId, game.userId, 'hangman', 'loss', 0);
    activeHangmans.delete(game.id);
  }
}

function guessHangmanLetter(game, rawLetter) {
  if (game.status !== 'playing') return game;
  const letter = String(rawLetter || '').toUpperCase();
  if (!/^[A-Z]$/.test(letter) || game.guessed.has(letter)) return game;

  game.guessed.add(letter);
  if (!game.word.includes(letter)) {
    game.mistakes += 1;
  }
  checkWinCondition(game);
  return game;
}

function useHangmanHint(game) {
  if (game.status !== 'playing' || game.hintUsed) return null;
  const remaining = [...new Set(game.word.split('').filter((ch) => !game.guessed.has(ch)))];
  if (remaining.length === 0) return null;

  const picked = remaining[crypto.randomInt(0, remaining.length)];
  game.hintUsed = true;
  game.guessed.add(picked);
  checkWinCondition(game);
  return picked;
}

function buildHangmanEmbed(game) {
  let color = '#10B981';
  let desc = `Pemain: <@${game.userId}> • Kategori: **\`${game.category}\`**`;

  if (game.status === 'won') {
    color = '#22C55E';
    desc += `\n🎉 **SELAMAT!** Kamu berhasil menebak kata **\`${game.word}\`** dan meraih **+${formatCoins(game.reward)}**!`;
  } else if (game.status === 'lost') {
    color = '#EF4444';
    desc += `\n💀 **GAME OVER!** Kata rahasianya adalah **\`${game.word}\`**.`;
  }

  return new EmbedBuilder()
    .setColor(color)
    .setTitle('🪢 Hangman')
    .setDescription(desc)
    .setImage('attachment://hangman-board.png')
    .setFooter({ text: `Kategori: ${game.category} • Kesalahan: ${game.mistakes}/${game.maxMistakes}` })
    .setTimestamp();
}

function buildHangmanComponents(game) {
  if (game.status !== 'playing') {
    return [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('hangman_replay')
          .setLabel('Main Lagi')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🔄'),
        new ButtonBuilder()
          .setCustomId('game_hub_back')
          .setLabel('Kembali ke Arcade')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('🏠')
      ),
    ];
  }

  const unused = ALPHABET.filter((ch) => !game.guessed.has(ch));
  const rows = [];

  // Discord select menu max is 25 options: once >= 1 letter is guessed, all remaining fit in 1 dropdown (A-Z).
  if (unused.length <= 25) {
    rows.push(
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`hangman_letter|${game.id}|all`)
          .setPlaceholder('Guess a letter (A-Z)...')
          .addOptions(
            unused.map((ch) =>
              new StringSelectMenuOptionBuilder().setLabel(`Huruf ${ch}`).setValue(ch)
            )
          )
      )
    );
  } else {
    const firstHalf = unused.slice(0, 13);
    const secondHalf = unused.slice(13);
    rows.push(
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`hangman_letter|${game.id}|am`)
          .setPlaceholder('Guess a letter (A-M)...')
          .addOptions(firstHalf.map((ch) => new StringSelectMenuOptionBuilder().setLabel(`Huruf ${ch}`).setValue(ch)))
      ),
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`hangman_letter|${game.id}|nz`)
          .setPlaceholder('Guess a letter (N-Z)...')
          .addOptions(secondHalf.map((ch) => new StringSelectMenuOptionBuilder().setLabel(`Huruf ${ch}`).setValue(ch)))
      )
    );
  }

  rows.push(
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`hangman_hint|${game.id}`)
        .setLabel(game.hintUsed ? 'Petunjuk Terpakai' : 'Buka 1 Huruf (Hint)')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('💡')
        .setDisabled(game.hintUsed),
      new ButtonBuilder()
        .setCustomId('game_hub_back')
        .setLabel('Arcade')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🏠')
    )
  );

  return rows;
}

function buildHangmanPayload(game) {
  return {
    embeds: [buildHangmanEmbed(game)],
    files: [renderHangmanBoard(game)],
    attachments: [],
    components: buildHangmanComponents(game),
  };
}

module.exports = {
  createHangmanGame,
  getHangmanGame,
  guessHangmanLetter,
  useHangmanHint,
  buildHangmanEmbed,
  buildHangmanComponents,
  buildHangmanPayload,
};
