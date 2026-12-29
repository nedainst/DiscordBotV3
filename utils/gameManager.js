const fs = require('fs');
const path = require('path');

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

function getUserStats(guildId, userId) {
  const store = loadGameStats();
  if (!store[guildId]) store[guildId] = {};
  if (!store[guildId][userId]) {
    store[guildId][userId] = {
      userId,
      coins: 1000, // Saldo awal untuk member baru
      wins: 0,
      losses: 0,
      draws: 0,
      streak: 0,
      highestStreak: 0,
      lastDaily: 0,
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
  return store[guildId][userId];
}

function updateCoins(guildId, userId, delta) {
  const user = getUserStats(guildId, userId);
  user.coins = Math.max(0, (user.coins || 0) + delta);
  scheduleSave();
  return user.coins;
}

function claimDaily(guildId, userId) {
  const user = getUserStats(guildId, userId);
  const now = Date.now();
  const COOLDOWN = 24 * 60 * 60 * 1000; // 24 jam

  if (now - (user.lastDaily || 0) < COOLDOWN) {
    const nextClaimTime = (user.lastDaily || 0) + COOLDOWN;
    return {
      success: false,
      nextClaimTime,
      remainingMs: nextClaimTime - now,
    };
  }

  const DAILY_REWARD = 500;
  user.coins = (user.coins || 0) + DAILY_REWARD;
  user.lastDaily = now;
  scheduleSave();

  return {
    success: true,
    reward: DAILY_REWARD,
    newBalance: user.coins,
  };
}

function recordGame(guildId, userId, gameName, result, coinDelta = 0) {
  const user = getUserStats(guildId, userId);

  if (coinDelta !== 0) {
    user.coins = Math.max(0, (user.coins || 0) + coinDelta);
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

  // Catat progres minigame untuk quest & lencana prestasi
  try {
    const { recordProgress } = require('./questManager.js');
    recordProgress(guildId, userId, 'games', 1);
  } catch (_) {}

  return user;
}

function getLeaderboard(guildId, type = 'coins', limit = 10) {
  const store = loadGameStats();
  const guildUsers = Object.values(store[guildId] || {});

  if (type === 'wins') {
    guildUsers.sort((a, b) => (b.wins || 0) - (a.wins || 0));
  } else {
    guildUsers.sort((a, b) => (b.coins || 0) - (a.coins || 0));
  }

  return guildUsers.slice(0, limit);
}

function checkGameChannelAccess(interaction) {
  if (!interaction.guildId) return { allowed: true };
  const { getServerConfig } = require('../config/database.js');
  const serverConfig = getServerConfig(interaction.guildId);

  // Jika game dinonaktifkan secara global di server
  if (serverConfig.gameEnabled === false) {
    return {
      allowed: false,
      message: '❌ Fitur mini-game saat ini dinonaktifkan oleh Administrator server.',
    };
  }

  // Jika saluran khusus didaftarkan
  const gameChannels = serverConfig.gameChannels || [];
  if (gameChannels.length > 0) {
    if (!gameChannels.includes(interaction.channelId)) {
      const channelMentions = gameChannels.map((id) => `<#${id}>`).join(', ');
      return {
        allowed: false,
        message:
          `⛔ **Saluran Game Khusus Diaktifkan!**\n` +
          `Perintah game hanya diperbolehkan dijalankan di saluran khusus berikut:\n` +
          `➔ ${channelMentions}\n\n` +
          `*Silakan beralih ke salah satu saluran di atas untuk bermain mini-game.*`,
      };
    }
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
};
