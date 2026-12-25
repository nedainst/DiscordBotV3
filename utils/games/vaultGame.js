const crypto = require('crypto');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { recordGame, formatCoins } = require('../gameManager.js');
const { renderVaultBoard } = require('./gameRenderer.js');

const MAX_ATTEMPTS = 6;
const CODE_LEN = 4;

const activeVaults = new Map();

setInterval(() => {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, v] of activeVaults.entries()) {
    if (v.createdAt < cutoff) activeVaults.delete(id);
  }
}, 5 * 60 * 1000).unref();

function generateSecretCode() {
  const pool = ['1', '2', '3', '4', '5', '6'];
  const code = [];
  while (code.length < CODE_LEN) {
    const idx = crypto.randomInt(0, pool.length);
    code.push(pool.splice(idx, 1)[0]);
  }
  return code;
}

function evaluateGuess(secret, guess) {
  return guess.map((digit, i) => {
    if (digit === secret[i]) return '🟩';
    if (secret.includes(digit)) return '🟨';
    return '⬛';
  });
}

function createVaultGame(guildId, userId) {
  const id = crypto.randomBytes(4).toString('hex');
  const game = {
    id,
    guildId,
    userId,
    secret: generateSecretCode(),
    draft: [],
    history: [],
    status: 'playing',
    reward: 0,
    createdAt: Date.now(),
  };
  activeVaults.set(id, game);
  return game;
}

function getVaultGame(id) {
  return activeVaults.get(id) || null;
}

function inputVaultDigit(game, digit) {
  if (game.status !== 'playing' || game.draft.length >= CODE_LEN) return game;
  if (!game.draft.includes(digit)) {
    game.draft.push(digit);
  }
  return game;
}

function clearVaultDraft(game) {
  if (game.status !== 'playing') return game;
  game.draft = [];
  return game;
}

function submitVaultGuess(game) {
  if (game.status !== 'playing' || game.draft.length !== CODE_LEN) return game;

  const clues = evaluateGuess(game.secret, game.draft);
  const guessStr = game.draft.join(' ');
  game.history.push({ guessStr, clues: clues.join('') });
  game.draft = [];

  if (clues.every((c) => c === '🟩')) {
    game.status = 'won';
    const remaining = MAX_ATTEMPTS - game.history.length;
    game.reward = 150 + remaining * 90;
    recordGame(game.guildId, game.userId, 'vault', 'win', game.reward);
    activeVaults.delete(game.id);
  } else if (game.history.length >= MAX_ATTEMPTS) {
    game.status = 'lost';
    recordGame(game.guildId, game.userId, 'vault', 'loss', 0);
    activeVaults.delete(game.id);
  }

  return game;
}

function buildVaultEmbed(game) {
  const draftSlots = Array.from({ length: CODE_LEN }, (_, i) => (game.draft[i] ? `\`${game.draft[i]}\`` : '`?`')).join(' ');
  const historyText = game.history.length > 0
    ? game.history.map((h, i) => `**#${i + 1}**  \`${h.guessStr}\`  ➔  ${h.clues}`).join('\n')
    : '_Belum ada percobaan. Pilih 4 angka unik (1–6) lalu klik **Buka Brankas**!_';

  let color = '#F59E0B';
  let statusBanner = '';

  if (game.status === 'won') {
    color = '#10B981';
    statusBanner = `\n\n🔓 **BRANKAS TERBOBOL!** Kode \`${game.secret.join(' ')}\` terpecahkan dalam ${game.history.length} langkah! Hadiah: **+${formatCoins(game.reward)}**!`;
  } else if (game.status === 'lost') {
    color = '#EF4444';
    statusBanner = `\n\n🚨 **ALARM BERBUNYI!** Percobaan habis. Kode rahasia brankas adalah: \`${game.secret.join(' ')}\`.`;
  }

  return new EmbedBuilder()
    .setColor(color)
    .setTitle('🔐 Pembobol Brankas — Cipher Vault')
    .setDescription(
      `Pemain: <@${game.userId}> • Pilih **4 angka unik (1–6)** lalu klik **🔓 Buka Brankas**!${statusBanner}`
    )
    .setImage('attachment://vault-board.png')
    .setFooter({ text: '🟩 Benar & posisi pas • 🟨 Ada di kode, posisi salah • ⬛ Tidak ada' })
    .setTimestamp();
}

function buildVaultPayload(game) {
  return {
    embeds: [buildVaultEmbed(game)],
    files: [renderVaultBoard(game)],
    attachments: [],
    components: buildVaultComponents(game),
  };
}

function buildVaultComponents(game) {
  if (game.status !== 'playing') {
    return [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('vault_replay').setLabel('Bobol Brankas Baru').setStyle(ButtonStyle.Primary).setEmoji('🔄'),
        new ButtonBuilder().setCustomId('game_hub_back').setLabel('Kembali ke Arcade').setStyle(ButtonStyle.Secondary).setEmoji('🏠')
      ),
    ];
  }

  const rowDigits1 = new ActionRowBuilder().addComponents(
    ['1', '2', '3'].map((d) =>
      new ButtonBuilder()
        .setCustomId(`vault_digit|${game.id}|${d}`)
        .setLabel(d)
        .setStyle(game.draft.includes(d) ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setDisabled(game.draft.includes(d) || game.draft.length >= CODE_LEN)
    )
  );

  const rowDigits2 = new ActionRowBuilder().addComponents(
    ['4', '5', '6'].map((d) =>
      new ButtonBuilder()
        .setCustomId(`vault_digit|${game.id}|${d}`)
        .setLabel(d)
        .setStyle(game.draft.includes(d) ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setDisabled(game.draft.includes(d) || game.draft.length >= CODE_LEN)
    )
  );

  const rowActions = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vault_submit|${game.id}`)
      .setLabel('Buka Brankas')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🔓')
      .setDisabled(game.draft.length !== CODE_LEN),
    new ButtonBuilder()
      .setCustomId(`vault_clear|${game.id}`)
      .setLabel('Hapus Input')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🧹')
      .setDisabled(game.draft.length === 0),
    new ButtonBuilder()
      .setCustomId('game_hub_back')
      .setLabel('Arcade')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🏠')
  );

  return [rowDigits1, rowDigits2, rowActions];
}

module.exports = {
  createVaultGame,
  getVaultGame,
  inputVaultDigit,
  clearVaultDraft,
  submitVaultGuess,
  buildVaultEmbed,
  buildVaultComponents,
  buildVaultPayload,
};
