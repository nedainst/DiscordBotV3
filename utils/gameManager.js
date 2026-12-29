const fs = require('fs');
const path = require('path');
const economyManager = require('./economyManager.js');

const STATS_FILE = path.join(__dirname, '..', 'data', 'gameStats.json');

let cachedStats = null;
let saveTimer = null;

function loadGameStats() {
  if (cachedStats !== null) return cachedStats;
  try {
    if (!fs.existsSync(STATS_FILE)) {
      fs.writeFileSync(STATS_FILE, JSON.stringify({}, null, 2), 'utf-8');
      cachedStats = {};
    } else {
      const raw = fs.readFileSync(STATS_FILE, 'utf-8');
      cachedStats = JSON.parse(raw || '{}');
    }
  } catch (err) {
    console.error('[GAME STATS LOAD ERROR]', err);
    cachedStats = {};
  }
  return cachedStats;
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      await fs.promises.writeFile(STATS_FILE, JSON.stringify(cachedStats, null, 2), 'utf-8');
    } catch (err) {
      console.error('[GAME STATS SAVE ERROR]', err);
    }
  }, 400);
}

function flushGameStatsSync() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (cachedStats === null) return;
  try {
    fs.writeFileSync(STATS_FILE, JSON.stringify(cachedStats, null, 2), 'utf-8');
  } catch (err) {
    console.error('[GAME STATS FLUSH ERROR]', err.message);
  }
}

function getUserStats(guildId, userId) {
  const store = loadGameStats();
  if (!store[guildId]) store[guildId] = {};
  if (!store[guildId][userId]) {
    store[guildId][userId] = {
      userId,
      coins: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      streak: 0,
      highestStreak: 0,
      games: {
        tictactoe: { wins: 0, played: 0 },
        blackjack: { wins: 0, played: 0 },
        slot: { wins: 0, played: 0 },
        rps: { wins: 0, played: 0 },
        trivia: { wins: 0, played: 0 },
        tebakangka: { wins: 0, played: 0 },
        coinflip: { wins: 0, played: 0 },
      },
    };
    scheduleSave();
  }

  // Always mirror live unified wallet balance from economyManager
  const ecoUser = economyManager.getUser(guildId, userId);
  store[guildId][userId].coins = ecoUser.balance;
  return store[guildId][userId];
}

function updateCoins(guildId, userId, delta, type = null, description = '') {
  const amount = Math.trunc(Number(delta) || 0);
  const stats = getUserStats(guildId, userId);
  if (amount === 0) return stats.coins;

  const txType = type || (amount > 0 ? 'GAME_WIN' : 'GAME_BET');
  const desc = description || (amount > 0 ? 'Hadiah koin dari Arcade / Hiburan' : 'Penggunaan koin di Arcade / Hiburan');
  const res = economyManager.modifyBalance({
    guildId,
    userId,
    amount,
    type: txType,
    description: desc,
  });

  stats.coins = res.wallet;
  return res.wallet;
}

function claimDaily(guildId, userId) {
  // Unified 24h daily cooldown shared with /eco daily
  const res = economyManager.claimDaily(guildId, userId, 500);
  if (res.success) {
    const stats = getUserStats(guildId, userId);
    stats.coins = res.newBalance;
  }
  return res;
}

function recordGame(guildId, userId, gameName, result, coinDelta = 0) {
  const user = getUserStats(guildId, userId);

  if (coinDelta !== 0) {
    const type = coinDelta > 0 ? 'GAME_WIN' : 'GAME_BET';
    const label = String(gameName || 'arcade').toUpperCase();
    const desc =
      result === 'win'
        ? `Menang ${label}`
        : result === 'loss'
          ? `Taruhan ${label}`
          : `Hasil seri ${label}`;
    user.coins = updateCoins(guildId, userId, coinDelta, type, desc);
  }

  if (!user.games[gameName]) {
    user.games[gameName] = { wins: 0, played: 0 };
  }
  user.games[gameName].played = (user.games[gameName].played || 0) + 1;

  if (result === 'win') {
    user.wins = (user.wins || 0) + 1;
    user.games[gameName].wins = (user.games[gameName].wins || 0) + 1;
    user.streak = (user.streak || 0) + 1;
    if (user.streak > (user.highestStreak || 0)) {
      user.highestStreak = user.streak;
    }
  } else if (result === 'loss') {
    user.losses = (user.losses || 0) + 1;
    user.streak = 0;
  } else if (result === 'draw') {
    user.draws = (user.draws || 0) + 1;
  }

  scheduleSave();

  try {
    const { recordProgress } = require('./questManager.js');
    recordProgress(guildId, userId, 'games', 1);
  } catch (_) {}

  try {
    const { awardEcosystemXp } = require('./levelManager.js');
    const gameXp = result === 'win' ? 25 : result === 'draw' ? 12 : 8;
    awardEcosystemXp({
      guildId,
      userId,
      amount: gameXp,
      source: 'games',
      throttleMs: 15000,
    }).catch(() => {});
  } catch (_) {}

  return user;
}

function getLeaderboard(guildId, type = 'coins', limit = 10) {
  const store = loadGameStats();
  const statsMap = store[guildId] || {};

  if (type === 'wins') {
    const guildUsers = Object.values(statsMap).map((u) => ({
      ...u,
      coins: economyManager.getUser(guildId, u.userId).balance,
    }));
    guildUsers.sort((a, b) => (b.wins || 0) - (a.wins || 0));
    return guildUsers.slice(0, limit);
  }

  // Unified coin leaderboard matching /eco leaderboard
  const ecoTop = economyManager.getLeaderboard(guildId, limit, 'total');
  return ecoTop.map((row) => {
    const st = statsMap[row.userId] || { wins: 0, losses: 0, draws: 0 };
    return {
      userId: row.userId,
      coins: row.total,
      wallet: row.wallet,
      bank: row.bank,
      wins: st.wins || 0,
      losses: st.losses || 0,
      draws: st.draws || 0,
    };
  });
}

function checkGameChannelAccess(interaction) {
  if (!interaction.guildId) return { allowed: true };
  const { getServerConfig } = require('../config/database.js');
  const serverConfig = getServerConfig(interaction.guildId);

  if (serverConfig.gameEnabled === false) {
    return {
      allowed: false,
      message: '❌ Fitur mini-game saat ini dinonaktifkan oleh Administrator server.',
    };
  }

  const gameChannels = serverConfig.gameChannels || [];
  if (gameChannels.length > 0 && !gameChannels.includes(interaction.channelId)) {
    const channelMentions = gameChannels.map((id) => `<#${id}>`).join(', ');
    return {
      allowed: false,
      message:
        '⛔ **Saluran Game Khusus Diaktifkan!**\n' +
        'Perintah game hanya diperbolehkan dijalankan di saluran khusus berikut:\n' +
        `➔ ${channelMentions}\n\n` +
        '*Silakan beralih ke salah satu saluran di atas untuk bermain mini-game.*',
    };
  }

  return { allowed: true };
}

function formatCoins(amount) {
  return `🪙 **${(amount || 0).toLocaleString('id-ID')}** Koin`;
}

function recordWin(guildId, userId, gameName, coinReward = 0) {
  return recordGame(guildId, userId, gameName, 'win', Math.abs(coinReward || 0));
}

function recordLoss(guildId, userId, gameName, coinPenalty = 0) {
  return recordGame(guildId, userId, gameName, 'loss', -Math.abs(coinPenalty || 0));
}

module.exports = {
  getUserStats,
  updateCoins,
  claimDaily,
  recordGame,
  recordWin,
  recordLoss,
  getLeaderboard,
  formatCoins,
  checkGameChannelAccess,
  flushGameStatsSync,
};
