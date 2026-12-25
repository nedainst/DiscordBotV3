const crypto = require('crypto');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { recordGame, formatCoins } = require('../gameManager.js');

const activeReactions = new Map();

function createReactionGame(guildId, userId) {
  const id = crypto.randomBytes(4).toString('hex');
  const game = {
    id,
    guildId,
    userId,
    phase: 'waiting', // 'waiting' | 'ready' | 'done'
    readyAt: 0,
    reactionMs: null,
    falseStart: false,
    reward: 0,
    timer: null,
    createdAt: Date.now(),
  };
  activeReactions.set(id, game);
  return game;
}

function getReactionGame(id) {
  return activeReactions.get(id) || null;
}

function armReactionTimer(game, onReadyCallback) {
  const delayMs = crypto.randomInt(1800, 4600);
  game.timer = setTimeout(async () => {
    if (game.phase !== 'waiting') return;
    game.phase = 'ready';
    game.readyAt = Date.now();
    await onReadyCallback(game).catch(() => {});
  }, delayMs);
  if (typeof game.timer.unref === 'function') game.timer.unref();
}

function triggerReactionClick(game) {
  if (game.phase === 'done') return game;
  if (game.timer) {
    clearTimeout(game.timer);
    game.timer = null;
  }

  if (game.phase === 'waiting') {
    game.phase = 'done';
    game.falseStart = true;
    game.reward = 0;
    recordGame(game.guildId, game.userId, 'reaction', 'loss', 0);
    activeReactions.delete(game.id);
    return game;
  }

  game.phase = 'done';
  game.reactionMs = Math.max(50, Date.now() - game.readyAt);

  if (game.reactionMs <= 450) {
    game.reward = 300;
    recordGame(game.guildId, game.userId, 'reaction', 'win', game.reward);
  } else if (game.reactionMs <= 750) {
    game.reward = 180;
    recordGame(game.guildId, game.userId, 'reaction', 'win', game.reward);
  } else if (game.reactionMs <= 1200) {
    game.reward = 100;
    recordGame(game.guildId, game.userId, 'reaction', 'win', game.reward);
  } else {
    game.reward = 0;
    recordGame(game.guildId, game.userId, 'reaction', 'loss', 0);
  }

  activeReactions.delete(game.id);
  return game;
}

function buildReactionEmbed(game) {
  if (game.phase === 'waiting') {
    return new EmbedBuilder()
      .setColor('#EF4444')
      .setTitle('⚡ Refleks Kilat — Quick Draw Duel')
      .setDescription(
        `Pemain: <@${game.userId}>\n\n` +
        '🔴 **BERSIAP... JANGAN KLIK DULU!**\n' +
        'Tunggu tombol berubah menjadi **🟢 TEMBAK SEKARANG!**, lalu klik secepat mungkin!'
      )
      .setFooter({ text: 'Klik terlalu cepat = False Start (Kalah)!' });
  }

  if (game.phase === 'ready') {
    return new EmbedBuilder()
      .setColor('#10B981')
      .setTitle('⚡ Refleks Kilat — 🟢 TEMBAK SEKARANG!')
      .setDescription(
        `Pemain: <@${game.userId}>\n\n` +
        '🟢 **SINYAL HIJAU! KLIK TOMBOL DI BAWAH SEKARANG JUGA!**'
      )
      .setFooter({ text: 'Timer milidetik sedang berjalan!' });
  }

  if (game.falseStart) {
    return new EmbedBuilder()
      .setColor('#EF4444')
      .setTitle('⚡ Refleks Kilat — 💀 FALSE START!')
      .setDescription(
        `Pemain: <@${game.userId}>\n\n` +
        'Kamu terlalu cepat menarik pelatuk sebelum sinyal **HIJAU** muncul! Coba lagi dengan lebih tenang.'
      )
      .setFooter({ text: 'Tahan emosimu sampai tombol menyala hijau!' });
  }

  const tierLabel = game.reactionMs <= 450
    ? '⚡ GODLIKE REFLEX!'
    : game.reactionMs <= 750
      ? '🔥 REFLEKS CEPAT!'
      : game.reactionMs <= 1200
        ? '✅ LUMAYAN!'
        : '🐢 TERLALU LAMBAT (> 1200ms)';

  return new EmbedBuilder()
    .setColor(game.reward > 0 ? '#10B981' : '#F59E0B')
    .setTitle(`⚡ Refleks Kilat — ${tierLabel}`)
    .setDescription(
      `Pemain: <@${game.userId}>\n\n` +
      `• ⏱️ **Waktu Reaksi:** **\`${game.reactionMs} ms\`**\n` +
      `• 💰 **Hadiah:** ${game.reward > 0 ? `**+${formatCoins(game.reward)}**` : '`0 Koin (Coba di bawah 1200ms!)`'}`
    )
    .setFooter({ text: 'Klik Main Lagi untuk pecahkan rekor milidetikmu!' })
    .setTimestamp();
}

function buildReactionComponents(game) {
  if (game.phase === 'done') {
    return [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('react_replay').setLabel('Main Lagi').setStyle(ButtonStyle.Primary).setEmoji('🔄'),
        new ButtonBuilder().setCustomId('game_hub_back').setLabel('Kembali ke Arcade').setStyle(ButtonStyle.Secondary).setEmoji('🏠')
      ),
    ];
  }

  const isReady = game.phase === 'ready';
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`react_shoot|${game.id}`)
        .setLabel(isReady ? 'TEMBAK SEKARANG!' : 'Tunggu Hijau...')
        .setStyle(isReady ? ButtonStyle.Success : ButtonStyle.Danger)
        .setEmoji(isReady ? '🟢' : '🔴')
    ),
  ];
}

module.exports = {
  createReactionGame,
  getReactionGame,
  armReactionTimer,
  triggerReactionClick,
  buildReactionEmbed,
  buildReactionComponents,
};
