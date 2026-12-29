const fs = require('fs');
const path = require('path');
const { addBalance, getUser: getEconomyUser } = require('./economyManager.js');
const { addXp, getUserData: getLevelData, getLevelProgress, getRankTier } = require('./levelManager.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const QUESTS_FILE = path.join(DATA_DIR, 'quests.json');
const QUESTS_BAK = path.join(DATA_DIR, 'quests.json.bak');

// In-Memory Storage Cache
let questsCache = null;
let saveTimer = null;

/**
 * Katalog Badges / Prestasi Server
 */
const BADGES_CATALOG = {
  newbie: {
    id: 'newbie',
    name: 'Langkah Awal',
    emoji: '🌱',
    desc: 'Selesaikan quest harian pertamamu',
    category: 'general',
    rarity: 'Common',
    color: '#10B981',
  },
  streak_3: {
    id: 'streak_3',
    name: 'Percikan Semangat',
    emoji: '🔥',
    desc: 'Capai streak aktif 3 hari berturut-turut',
    category: 'streak',
    rarity: 'Uncommon',
    color: '#F59E0B',
  },
  streak_7: {
    id: 'streak_7',
    name: 'Mingguan Membara',
    emoji: '⚡',
    desc: 'Capai streak aktif 7 hari berturut-turut',
    category: 'streak',
    rarity: 'Rare',
    color: '#8B5CF6',
  },
  streak_14: {
    id: 'streak_14',
    name: 'Warga Teladan',
    emoji: '🌟',
    desc: 'Capai streak aktif 14 hari berturut-turut',
    category: 'streak',
    rarity: 'Epic',
    color: '#EC4899',
  },
  streak_30: {
    id: 'streak_30',
    name: 'Legenda Server',
    emoji: '👑',
    desc: 'Capai streak aktif 30 hari berturut-turut',
    category: 'streak',
    rarity: 'Legendary',
    color: '#F59E0B',
  },
  chat_50: {
    id: 'chat_50',
    name: 'Pembicara Hangat',
    emoji: '💬',
    desc: 'Kirim total 50 pesan obrolan di server',
    category: 'chat',
    rarity: 'Common',
    color: '#3B82F6',
  },
  chat_200: {
    id: 'chat_200',
    name: 'Jiwa Komunitas',
    emoji: '🗣️',
    desc: 'Kirim total 200 pesan obrolan di server',
    category: 'chat',
    rarity: 'Rare',
    color: '#6366F1',
  },
  voice_30: {
    id: 'voice_30',
    name: 'Pendengar Santai',
    emoji: '🎧',
    desc: 'Habiskan total 30 menit mengobrol di voice chat',
    category: 'voice',
    rarity: 'Common',
    color: '#14B8A6',
  },
  voice_120: {
    id: 'voice_120',
    name: 'Bintang Podcast',
    emoji: '🎙️',
    desc: 'Habiskan total 120 menit mengobrol di voice chat',
    category: 'voice',
    rarity: 'Rare',
    color: '#06B6D4',
  },
  gamer_5: {
    id: 'gamer_5',
    name: 'Jiwa Pemain',
    emoji: '🎲',
    desc: 'Mainkan total 5 mini-game di server',
    category: 'games',
    rarity: 'Common',
    color: '#F97316',
  },
  gamer_25: {
    id: 'gamer_25',
    name: 'Master Arcade',
    emoji: '🎰',
    desc: 'Mainkan total 25 mini-game di server',
    category: 'games',
    rarity: 'Rare',
    color: '#EF4444',
  },
  react_20: {
    id: 'react_20',
    name: 'Ekspresif',
    emoji: '✨',
    desc: 'Berikan total 20 reaksi emoji pada pesan',
    category: 'reaction',
    rarity: 'Common',
    color: '#A855F7',
  },
  all_clear_3: {
    id: 'all_clear_3',
    name: 'Rajin Berburu',
    emoji: '🎖️',
    desc: 'Selesaikan semua misi harian 3 kali',
    category: 'general',
    rarity: 'Rare',
    color: '#3B82F6',
  },
  all_clear_7: {
    id: 'all_clear_7',
    name: 'Pemburu Sempurna',
    emoji: '🏆',
    desc: 'Selesaikan semua misi harian 7 kali',
    category: 'general',
    rarity: 'Epic',
    color: '#EAB308',
  },
  wealthy: {
    id: 'wealthy',
    name: 'Dompet Tebal',
    emoji: '💰',
    desc: 'Miliki saldo mencapai 5.000 Koin',
    category: 'economy',
    rarity: 'Uncommon',
    color: '#10B981',
  },
  tycoon: {
    id: 'tycoon',
    name: 'Konglomerat',
    emoji: '💎',
    desc: 'Miliki saldo mencapai 25.000 Koin',
    category: 'economy',
    rarity: 'Legendary',
    color: '#38BDF8',
  },
};

/**
 * Daftar Template Misi Harian yang Diacak
 */
const QUEST_TEMPLATES = [
  // Kategori Obrolan / Chat
  {
    id: 'chat_15',
    type: 'chat',
    title: 'Kirim 15 Pesan Chat',
    desc: 'Aktif mengobrol di channel teks server',
    target: 15,
    rewardXp: 120,
    rewardCoins: 200,
    emoji: '💬',
  },
  {
    id: 'chat_30',
    type: 'chat',
    title: 'Kirim 30 Pesan Chat',
    desc: 'Ramaikan obrolan komunitas server',
    target: 30,
    rewardXp: 220,
    rewardCoins: 350,
    emoji: '🗣️',
  },
  // Kategori Minigames & Hiburan
  {
    id: 'games_1',
    type: 'games',
    title: 'Mainkan 1 Mini-Game',
    desc: 'Coba minigame server (Blackjack, Slot, RPS, TTT, dll.)',
    target: 1,
    rewardXp: 100,
    rewardCoins: 180,
    emoji: '🎲',
  },
  {
    id: 'games_3',
    type: 'games',
    title: 'Mainkan 3 Mini-Game',
    desc: 'Uji keberuntungan di arena mini-game server',
    target: 3,
    rewardXp: 200,
    rewardCoins: 320,
    emoji: '🎰',
  },
  // Kategori Voice Room
  {
    id: 'voice_10',
    type: 'voice',
    title: 'Nongkrong 10 Menit di Voice',
    desc: 'Bergabung di saluran suara minimal 10 menit',
    target: 10,
    rewardXp: 150,
    rewardCoins: 250,
    emoji: '🎧',
  },
  {
    id: 'voice_20',
    type: 'voice',
    title: 'Mengobrol 20 Menit di Voice',
    desc: 'Habiskan waktu bersama teman di voice channel',
    target: 20,
    rewardXp: 250,
    rewardCoins: 400,
    emoji: '🎙️',
  },
  // Kategori Reaksi & Sosial
  {
    id: 'react_5',
    type: 'reaction',
    title: 'Beri 5 Reaksi Emoji',
    desc: 'Berikan reaksi emoji pada pesan obrolan teman',
    target: 5,
    rewardXp: 100,
    rewardCoins: 150,
    emoji: '✨',
  },
  // Kategori Ekonomi Harian
  {
    id: 'daily_1',
    type: 'daily',
    title: 'Klaim Hadiah Harian',
    desc: 'Gunakan perintah /daily untuk klaim koin harian',
    target: 1,
    rewardXp: 80,
    rewardCoins: 120,
    emoji: '🎁',
  },
];

function ensureDataStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(QUESTS_FILE)) {
    fs.writeFileSync(QUESTS_FILE, JSON.stringify({}, null, 2), 'utf-8');
  }
}

function loadQuests() {
  ensureDataStorage();
  if (questsCache === null) {
    try {
      const raw = fs.readFileSync(QUESTS_FILE, 'utf-8');
      if (!raw.trim() && fs.existsSync(QUESTS_BAK)) {
        questsCache = JSON.parse(fs.readFileSync(QUESTS_BAK, 'utf-8') || '{}');
      } else {
        questsCache = JSON.parse(raw || '{}');
      }
    } catch (e) {
      if (fs.existsSync(QUESTS_BAK)) {
        try {
          questsCache = JSON.parse(fs.readFileSync(QUESTS_BAK, 'utf-8') || '{}');
        } catch (_) {
          questsCache = {};
        }
      } else {
        questsCache = {};
      }
    }
  }
  return questsCache;
}

loadQuests();

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      const dataStr = JSON.stringify(questsCache, null, 2);
      await fs.promises.writeFile(QUESTS_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(QUESTS_BAK, dataStr, 'utf-8').catch(() => {});
    } catch (err) {
      console.error('[QUEST STORAGE ERROR] Gagal menulis quests.json:', err);
    }
  }, 400);
}

/**
 * Mendapatkan tanggal UTC saat ini dalam format YYYY-MM-DD
 */
function getTodayDateString() {
  const now = new Date();
  return now.toISOString().split('T')[0];
}

/**
 * Mendapatkan timestamp batas akhir hari ini (00:00 UTC esok hari)
 */
function getNextResetTimestamp() {
  const now = new Date();
  const tomorrow = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return Math.floor(tomorrow.getTime() / 1000);
}

/**
 * Menghasilkan 3 misi harian seimbang untuk member
 */
function generateDailyQuests(seed) {
  // Kelompokkan misi berdasarkan tipe
  const chatPool = QUEST_TEMPLATES.filter((q) => q.type === 'chat');
  const gamePool = QUEST_TEMPLATES.filter((q) => q.type === 'games');
  const otherPool = QUEST_TEMPLATES.filter((q) => q.type !== 'chat' && q.type !== 'games');

  // Simple pseudo-random selector based on string hash
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  const posHash = Math.abs(hash);

  const q1 = chatPool[posHash % chatPool.length];
  const q2 = gamePool[(posHash >> 2) % gamePool.length];
  const q3 = otherPool[(posHash >> 4) % otherPool.length];

  return [q1, q2, q3].map((template) => ({
    id: template.id,
    type: template.type,
    title: template.title,
    desc: template.desc,
    emoji: template.emoji,
    target: template.target,
    progress: 0,
    rewardXp: template.rewardXp,
    rewardCoins: template.rewardCoins,
    claimed: false,
  }));
}

/**
 * Mendapatkan atau menginisialisasi profil quest member
 */
function getUserQuestData(guildId, userId) {
  const store = loadQuests();
  const key = `${guildId}:${userId}`;

  if (!store[key]) {
    store[key] = {
      guildId,
      userId,
      streak: 0,
      highestStreak: 0,
      lastActiveDate: null,
      lastStreakClaimDate: null,
      stats: {
        totalChat: 0,
        totalVoiceMinutes: 0,
        totalGames: 0,
        totalReactions: 0,
        totalDailies: 0,
        totalQuestsCompleted: 0,
        allQuestsCompletedDays: 0,
      },
      daily: {
        date: null,
        quests: [],
        bonusClaimed: false,
      },
      badges: [],
      equippedBadges: [],
    };
  }

  const user = store[key];
  const todayStr = getTodayDateString();

  // Cek apakah perlu reset harian untuk tanggal baru
  if (user.daily.date !== todayStr) {
    // Evaluasi streak
    if (user.lastActiveDate) {
      const last = new Date(user.lastActiveDate);
      const today = new Date(todayStr);
      const diffTime = Math.abs(today - last);
      const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays > 1) {
        // Terputus lebih dari 1 hari, streak reset ke 0
        user.streak = 0;
      }
    }

    user.daily = {
      date: todayStr,
      quests: generateDailyQuests(`${key}:${todayStr}`),
      bonusClaimed: false,
    };
    scheduleSave();
  }

  return user;
}

/**
 * Mencatat progres aksi (chat, voice, games, reaction, daily)
 * @param {string} guildId
 * @param {string} userId
 * @param {'chat'|'voice'|'games'|'reaction'|'daily'} actionType
 * @param {number} amount
 */
function recordProgress(guildId, userId, actionType, amount = 1) {
  if (!guildId || !userId || amount <= 0) return { updated: false, newlyCompleted: [] };

  const user = getUserQuestData(guildId, userId);
  const todayStr = getTodayDateString();

  // Update statistik kumulatif
  if (!user.stats) {
    user.stats = {
      totalChat: 0,
      totalVoiceMinutes: 0,
      totalGames: 0,
      totalReactions: 0,
      totalDailies: 0,
      totalQuestsCompleted: 0,
      allQuestsCompletedDays: 0,
    };
  }

  if (actionType === 'chat') user.stats.totalChat = (user.stats.totalChat || 0) + amount;
  if (actionType === 'voice') user.stats.totalVoiceMinutes = (user.stats.totalVoiceMinutes || 0) + amount;
  if (actionType === 'games') user.stats.totalGames = (user.stats.totalGames || 0) + amount;
  if (actionType === 'reaction') user.stats.totalReactions = (user.stats.totalReactions || 0) + amount;
  if (actionType === 'daily') user.stats.totalDailies = (user.stats.totalDailies || 0) + amount;

  // Catat tanggal aktif untuk streak
  if (user.lastActiveDate !== todayStr) {
    if (user.lastActiveDate) {
      const last = new Date(user.lastActiveDate);
      const today = new Date(todayStr);
      const diffDays = Math.round(Math.abs(today - last) / (1000 * 60 * 60 * 24));
      if (diffDays === 1) {
        user.streak = (user.streak || 0) + 1;
      } else if (diffDays > 1) {
        user.streak = 1;
      }
    } else {
      user.streak = 1;
    }

    if (user.streak > (user.highestStreak || 0)) {
      user.highestStreak = user.streak;
    }
    user.lastActiveDate = todayStr;
  }

  let updated = false;
  const newlyCompleted = [];

  // Update progres quest yang aktif hari ini
  if (Array.isArray(user.daily.quests)) {
    for (const quest of user.daily.quests) {
      if (quest.type === actionType && quest.progress < quest.target) {
        const prev = quest.progress;
        quest.progress = Math.min(quest.target, quest.progress + amount);
        updated = true;

        if (prev < quest.target && quest.progress >= quest.target) {
          newlyCompleted.push(quest);
        }
      }
    }
  }

  // Periksa perolehan badges otomatis
  const newBadges = checkAndAwardBadges(guildId, userId);

  scheduleSave();
  return { updated, newlyCompleted, newBadges };
}

/**
 * Memeriksa dan memberikan Badges jika persyaratan terpenuhi
 */
function checkAndAwardBadges(guildId, userId) {
  const user = getUserQuestData(guildId, userId);
  if (!Array.isArray(user.badges)) user.badges = [];

  const awarded = [];
  const award = (badgeId) => {
    if (!user.badges.includes(badgeId) && BADGES_CATALOG[badgeId]) {
      user.badges.push(badgeId);
      awarded.push(BADGES_CATALOG[badgeId]);
      // Jika equipped masih kurang dari 3, auto equip
      if (!Array.isArray(user.equippedBadges)) user.equippedBadges = [];
      if (user.equippedBadges.length < 3) {
        user.equippedBadges.push(badgeId);
      }
    }
  };

  const s = user.stats || {};

  // Badges Pemula & Quest
  if ((s.totalQuestsCompleted || 0) >= 1) award('newbie');
  if ((s.allQuestsCompletedDays || 0) >= 3) award('all_clear_3');
  if ((s.allQuestsCompletedDays || 0) >= 7) award('all_clear_7');

  // Badges Streak
  const curStreak = Math.max(user.streak || 0, user.highestStreak || 0);
  if (curStreak >= 3) award('streak_3');
  if (curStreak >= 7) award('streak_7');
  if (curStreak >= 14) award('streak_14');
  if (curStreak >= 30) award('streak_30');

  // Badges Chat
  if ((s.totalChat || 0) >= 50) award('chat_50');
  if ((s.totalChat || 0) >= 200) award('chat_200');

  // Badges Voice
  if ((s.totalVoiceMinutes || 0) >= 30) award('voice_30');
  if ((s.totalVoiceMinutes || 0) >= 120) award('voice_120');

  // Badges Games
  if ((s.totalGames || 0) >= 5) award('gamer_5');
  if ((s.totalGames || 0) >= 25) award('gamer_25');

  // Badges Reaksi
  if ((s.totalReactions || 0) >= 20) award('react_20');

  // Badges Kekayaan Ekonomi (jika data ekonomi ada)
  try {
    const ecoUser = getEconomyUser(guildId, userId);
    const totalCoins = (ecoUser.balance || 0) + (ecoUser.bank || 0);
    if (totalCoins >= 5000) award('wealthy');
    if (totalCoins >= 25000) award('tycoon');
  } catch (_) {}

  return awarded;
}

/**
 * Mengklaim satu quest tertentu
 */
function claimQuest(guildId, userId, questIndexOrId) {
  const user = getUserQuestData(guildId, userId);
  const quests = user.daily?.quests || [];

  let targetQuest = null;
  if (typeof questIndexOrId === 'number') {
    targetQuest = quests[questIndexOrId];
  } else {
    targetQuest = quests.find((q) => q.id === questIndexOrId);
  }

  if (!targetQuest) {
    return { success: false, reason: 'not_found' };
  }

  if (targetQuest.claimed) {
    return { success: false, reason: 'already_claimed' };
  }

  if (targetQuest.progress < targetQuest.target) {
    return { success: false, reason: 'not_finished', progress: targetQuest.progress, target: targetQuest.target };
  }

  // Berikan Hadiah Koin & XP
  targetQuest.claimed = true;
  user.stats.totalQuestsCompleted = (user.stats.totalQuestsCompleted || 0) + 1;

  const newBalance = addBalance(guildId, userId, targetQuest.rewardCoins);
  const xpResult = addXp(guildId, userId, targetQuest.rewardXp, { source: 'quests' });

  // Periksa badge
  const newBadges = checkAndAwardBadges(guildId, userId);

  scheduleSave();

  return {
    success: true,
    quest: targetQuest,
    rewardCoins: targetQuest.rewardCoins,
    rewardXp: targetQuest.rewardXp,
    newBalance,
    xpResult,
    newBadges,
  };
}

/**
 * Mengklaim semua misi harian yang sudah selesai + Bonus Peti Harian
 */
function claimAllQuests(guildId, userId) {
  const user = getUserQuestData(guildId, userId);
  const quests = user.daily?.quests || [];

  let totalRewardCoins = 0;
  let totalRewardXp = 0;
  let claimedCount = 0;
  const claimedList = [];

  for (const q of quests) {
    if (q.progress >= q.target && !q.claimed) {
      q.claimed = true;
      user.stats.totalQuestsCompleted = (user.stats.totalQuestsCompleted || 0) + 1;
      totalRewardCoins += q.rewardCoins;
      totalRewardXp += q.rewardXp;
      claimedCount++;
      claimedList.push(q);
    }
  }

  // Cek apakah seluruh 3 quest hari ini sudah selesai untuk membuka Bonus Peti Harian
  let bonusGiven = false;
  const BONUS_CHEST_COINS = 500;
  const BONUS_CHEST_XP = 350;

  const allDone = quests.length > 0 && quests.every((q) => q.progress >= q.target);
  if (allDone && !user.daily.bonusClaimed) {
    user.daily.bonusClaimed = true;
    user.stats.allQuestsCompletedDays = (user.stats.allQuestsCompletedDays || 0) + 1;
    totalRewardCoins += BONUS_CHEST_COINS;
    totalRewardXp += BONUS_CHEST_XP;
    bonusGiven = true;
  }

  if (claimedCount === 0 && !bonusGiven) {
    return {
      success: false,
      reason: 'nothing_to_claim',
      allAlreadyClaimed: quests.every((q) => q.claimed) && user.daily.bonusClaimed,
    };
  }

  // Berikan Koin & XP hasil akumulasi
  const newBalance = addBalance(guildId, userId, totalRewardCoins);
  const xpResult = addXp(guildId, userId, totalRewardXp, { source: 'quests' });

  const newBadges = checkAndAwardBadges(guildId, userId);

  scheduleSave();

  return {
    success: true,
    claimedCount,
    claimedList,
    bonusGiven,
    bonusCoins: bonusGiven ? BONUS_CHEST_COINS : 0,
    bonusXp: bonusGiven ? BONUS_CHEST_XP : 0,
    totalCoins: totalRewardCoins,
    totalXp: totalRewardXp,
    newBalance,
    xpResult,
    newBadges,
  };
}

/**
 * Pasang badge favorit ke profil publik (Maksimal 3)
 */
function equipBadge(guildId, userId, badgeId) {
  const user = getUserQuestData(guildId, userId);
  if (!user.badges.includes(badgeId)) {
    return { success: false, reason: 'not_unlocked' };
  }

  if (!Array.isArray(user.equippedBadges)) user.equippedBadges = [];

  if (user.equippedBadges.includes(badgeId)) {
    return { success: true, reason: 'already_equipped', equippedBadges: user.equippedBadges };
  }

  if (user.equippedBadges.length >= 3) {
    // Geser badge terlama jika sudah 3
    user.equippedBadges.shift();
  }

  user.equippedBadges.push(badgeId);
  scheduleSave();
  return { success: true, equippedBadges: user.equippedBadges };
}

/**
 * Lepas badge dari profil
 */
function unequipBadge(guildId, userId, badgeId) {
  const user = getUserQuestData(guildId, userId);
  if (!Array.isArray(user.equippedBadges)) user.equippedBadges = [];

  if (!user.equippedBadges.includes(badgeId)) {
    return { success: false, reason: 'not_equipped' };
  }

  user.equippedBadges = user.equippedBadges.filter((id) => id !== badgeId);
  scheduleSave();
  return { success: true, equippedBadges: user.equippedBadges };
}

/**
 * Membuat visual progress bar estetik
 */
function createProgressBar(current, target, length = 10) {
  const ratio = Math.min(1, Math.max(0, current / target));
  const filled = Math.round(ratio * length);
  const empty = length - filled;
  const bar = '🟩'.repeat(filled) + '⬜'.repeat(empty);
  const percent = Math.floor(ratio * 100);
  return { bar, percent };
}

/**
 * Leaderboard Streak Server
 */
function getStreakLeaderboard(guildId, limit = 10) {
  const store = loadQuests();
  const list = [];

  for (const [key, user] of Object.entries(store)) {
    if (key.startsWith(`${guildId}:`)) {
      list.push({
        userId: user.userId,
        streak: user.streak || 0,
        highestStreak: user.highestStreak || 0,
        completedQuests: user.stats?.totalQuestsCompleted || 0,
      });
    }
  }

  list.sort((a, b) => b.streak - a.streak || b.highestStreak - a.highestStreak);
  return list.slice(0, limit);
}

module.exports = {
  BADGES_CATALOG,
  QUEST_TEMPLATES,
  getUserQuestData,
  recordProgress,
  checkAndAwardBadges,
  claimQuest,
  claimAllQuests,
  equipBadge,
  unequipBadge,
  createProgressBar,
  getNextResetTimestamp,
  getStreakLeaderboard,
};
