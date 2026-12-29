const fs = require('fs');
const path = require('path');
const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const SafeLRUCache = require('./safeLRUCache.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const LEVELS_FILE = path.join(DATA_DIR, 'levels.json');
const LEVELS_BAK = path.join(DATA_DIR, 'levels.json.bak');

// Prekalkulasi XP threshold level 0–250 (O(1) lookup)
const LEVEL_THRESHOLDS = [0];
for (let i = 0; i < 250; i++) {
  const xpNeeded = 5 * (i ** 2) + 50 * i + 100;
  LEVEL_THRESHOLDS.push(LEVEL_THRESHOLDS[i] + xpNeeded);
}

const DEFAULT_SOURCES = {
  chat: 0,
  voice: 0,
  games: 0,
  quests: 0,
  drops: 0,
  economy: 0,
  community: 0,
};

const SOURCE_LABELS = {
  chat: 'Chat & Diskusi',
  voice: 'Voice Chat',
  games: 'Arcade & Fun',
  quests: 'Quest Harian',
  drops: 'Chat Drop',
  economy: 'Aktivitas Ekonomi',
  community: 'Komunitas & Bonus',
};

const UNIFIED_ACHIEVEMENTS = [
  {
    id: 'first_chat',
    name: 'Langkah Awal',
    desc: 'Kirim pesan pertama di server',
    xpReward: 50,
    coinReward: 50,
    check: (u) => (u.messages || 0) >= 1,
  },
  {
    id: 'chatter_100',
    name: 'Aktif Berdiskusi',
    desc: 'Kirim total 100 pesan chat',
    xpReward: 200,
    coinReward: 150,
    check: (u) => (u.messages || 0) >= 100,
  },
  {
    id: 'voice_30m',
    name: 'Teman Ngobrol Voice',
    desc: 'Aktif minimal 30 menit di voice channel',
    xpReward: 150,
    coinReward: 150,
    check: (u) => (u.voiceSeconds || 0) >= 1800,
  },
  {
    id: 'voice_5h',
    name: 'Veteran Voice',
    desc: 'Aktif minimal 5 jam di voice channel',
    xpReward: 400,
    coinReward: 400,
    check: (u) => (u.voiceSeconds || 0) >= 18000,
  },
  {
    id: 'streak_7',
    name: 'Konsisten 7 Hari',
    desc: 'Pertahankan streak aktif selama 7 hari beruntun',
    xpReward: 300,
    coinReward: 350,
    check: (u) => (u.streakDays || 0) >= 7,
  },
  {
    id: 'gamer_10',
    name: 'Penggemar Arcade',
    desc: 'Kumpulkan minimal 150 XP dari /game atau /fun',
    xpReward: 200,
    coinReward: 200,
    check: (u) => (u.sources?.games || 0) >= 150,
  },
  {
    id: 'drop_hunter',
    name: 'Pemburu Harta',
    desc: 'Kumpulkan minimal 100 XP dari Chat Drop',
    xpReward: 150,
    coinReward: 200,
    check: (u) => (u.sources?.drops || 0) >= 100,
  },
  {
    id: 'level_5',
    name: 'Anggota Berpengalaman',
    desc: 'Mencapai Level 5',
    xpReward: 0,
    coinReward: 250,
    check: (u) => (u.level || 0) >= 5,
  },
  {
    id: 'level_15',
    name: 'Pilar Komunitas',
    desc: 'Mencapai Level 15',
    xpReward: 0,
    coinReward: 750,
    check: (u) => (u.level || 0) >= 15,
  },
  {
    id: 'level_30',
    name: 'Legenda Server',
    desc: 'Mencapai Level 30',
    xpReward: 0,
    coinReward: 1500,
    check: (u) => (u.level || 0) >= 30,
  },
];

let levelsCache = null;
let levelsWriteTimer = null;

// Anti-spam cooldown tracker (chat + game XP throttle)
const messageCooldowns = new SafeLRUCache({ maxSize: 2000, ttlMs: 60000 });
const ecosystemXpCooldowns = new SafeLRUCache({ maxSize: 2000, ttlMs: 30000 });

// Voice Activity Tracker: `${guildId}:${userId}` -> { joinTime, channelId }
const voiceStateMap = new Map();

setInterval(() => {
  const now = Date.now();
  const maxSessionMs = 12 * 60 * 60 * 1000;
  for (const [key, session] of voiceStateMap.entries()) {
    if (session && now - session.joinTime > maxSessionMs) {
      voiceStateMap.delete(key);
    }
  }
}, 30 * 60 * 1000).unref();

function ensureDataStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(LEVELS_FILE)) {
    fs.writeFileSync(LEVELS_FILE, JSON.stringify({}, null, 2), 'utf-8');
  }
}

function loadLevels() {
  ensureDataStorage();
  if (levelsCache === null) {
    try {
      const raw = fs.readFileSync(LEVELS_FILE, 'utf-8');
      if (!raw.trim() && fs.existsSync(LEVELS_BAK)) {
        levelsCache = JSON.parse(fs.readFileSync(LEVELS_BAK, 'utf-8') || '{}');
      } else {
        levelsCache = JSON.parse(raw || '{}');
      }
    } catch (_) {
      if (fs.existsSync(LEVELS_BAK)) {
        try {
          levelsCache = JSON.parse(fs.readFileSync(LEVELS_BAK, 'utf-8') || '{}');
        } catch (__) {
          levelsCache = {};
        }
      } else {
        levelsCache = {};
      }
    }
  }
}

loadLevels();

function scheduleLevelsSave() {
  if (levelsWriteTimer) clearTimeout(levelsWriteTimer);
  levelsWriteTimer = setTimeout(async () => {
    try {
      const dataStr = JSON.stringify(levelsCache, null, 2);
      await fs.promises.writeFile(LEVELS_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(LEVELS_BAK, dataStr, 'utf-8');
    } catch (err) {
      console.error('[LEVELS STORAGE ERROR]', err.message);
    }
  }, 500);
}

function flushLevelsSync() {
  if (levelsWriteTimer) {
    clearTimeout(levelsWriteTimer);
    levelsWriteTimer = null;
  }
  if (!levelsCache) return;
  try {
    ensureDataStorage();
    const dataStr = JSON.stringify(levelsCache, null, 2);
    fs.writeFileSync(LEVELS_FILE, dataStr, 'utf-8');
    fs.writeFileSync(LEVELS_BAK, dataStr, 'utf-8');
  } catch (err) {
    console.error('[LEVELS FLUSH ERROR]', err.message);
  }
}

function getTodayDateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getYesterdayDateKey() {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getTotalXpForLevel(level) {
  if (level <= 0) return 0;
  if (level < LEVEL_THRESHOLDS.length) return LEVEL_THRESHOLDS[level];
  let total = LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1];
  for (let i = LEVEL_THRESHOLDS.length - 1; i < level; i++) {
    total += 5 * (i ** 2) + 50 * i + 100;
  }
  return total;
}

function getLevelFromTotalXp(totalXp) {
  if (!totalXp || totalXp <= 0) return 0;
  let low = 0;
  let high = LEVEL_THRESHOLDS.length - 1;
  let result = 0;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (LEVEL_THRESHOLDS[mid] <= totalXp) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  if (result === LEVEL_THRESHOLDS.length - 1) {
    let currentLvl = result;
    while (totalXp >= getTotalXpForLevel(currentLvl + 1)) {
      currentLvl++;
    }
    return currentLvl;
  }

  return result;
}

function getLevelProgress(totalXp) {
  const level = getLevelFromTotalXp(totalXp);
  const currentBaseXp = getTotalXpForLevel(level);
  const nextBaseXp = getTotalXpForLevel(level + 1);
  const currentLevelXp = Math.max(0, totalXp - currentBaseXp);
  const nextLevelXp = nextBaseXp - currentBaseXp;
  const progressPercent = Math.min(100, Math.floor((currentLevelXp / nextLevelXp) * 100));

  return {
    level,
    totalXp,
    currentLevelXp,
    nextLevelXp,
    progressPercent,
    currentXp: currentLevelXp,
    requiredXp: nextLevelXp,
    percentage: progressPercent,
  };
}

function getRankTier(level) {
  if (level >= 100) return { name: 'Celestial', emoji: '★', color: '#EC4899' };
  if (level >= 75) return { name: 'Grandmaster', emoji: '◆', color: '#F59E0B' };
  if (level >= 50) return { name: 'Master', emoji: '◆', color: '#8B5CF6' };
  if (level >= 35) return { name: 'Diamond', emoji: '◇', color: '#06B6D4' };
  if (level >= 20) return { name: 'Platinum', emoji: '◇', color: '#38BDF8' };
  if (level >= 10) return { name: 'Gold', emoji: '●', color: '#EAB308' };
  if (level >= 5) return { name: 'Silver', emoji: '●', color: '#94A3B8' };
  return { name: 'Bronze', emoji: '○', color: '#CA8A04' };
}

function buildCleanProgressBar(percent, length = 14) {
  const safe = Math.max(0, Math.min(100, Number(percent) || 0));
  const filled = Math.round((safe / 100) * length);
  return '▓'.repeat(filled) + '░'.repeat(length - filled);
}

function formatVoiceTime(seconds) {
  const sec = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}j ${m}m`;
  if (m > 0) return `${m}m`;
  return `${sec}d`;
}

function getUserData(guildId, userId) {
  if (!levelsCache) loadLevels();
  if (!levelsCache[guildId]) levelsCache[guildId] = {};
  if (!levelsCache[guildId][userId]) {
    levelsCache[guildId][userId] = {
      xp: 0,
      level: 0,
      messages: 0,
      voiceSeconds: 0,
      streakDays: 0,
      lastActiveDate: null,
      lastXpAt: 0,
      sources: { ...DEFAULT_SOURCES },
      achievements: [],
    };
  }
  const u = levelsCache[guildId][userId];
  if (!u.sources || typeof u.sources !== 'object') {
    u.sources = { ...DEFAULT_SOURCES, chat: u.xp || 0 };
  }
  if (!Array.isArray(u.achievements)) {
    u.achievements = [];
  }
  return u;
}

function touchActivityStreak(user) {
  const todayKey = getTodayDateKey();
  if (user.lastActiveDate !== todayKey) {
    if (user.lastActiveDate === getYesterdayDateKey()) {
      user.streakDays = (user.streakDays || 1) + 1;
    } else {
      user.streakDays = 1;
    }
    user.lastActiveDate = todayKey;
  }
  return Math.min(0.5, Math.max(0, (user.streakDays || 1) - 1) * 0.05);
}

function grantEconomyCoinsSafe(guildId, userId, amount, type, description) {
  if (!amount || amount <= 0) return 0;
  try {
    const economyManager = require('./economyManager.js');
    economyManager.modifyBalance({
      guildId,
      userId,
      amount: Math.trunc(amount),
      type,
      description,
    });
    return Math.trunc(amount);
  } catch (_) {
    return 0;
  }
}

function evaluateUnifiedAchievements(guildId, userId, user) {
  const newlyUnlocked = [];
  let bonusXp = 0;
  let bonusCoins = 0;

  for (const ach of UNIFIED_ACHIEVEMENTS) {
    if (user.achievements.includes(ach.id)) continue;
    if (ach.check(user)) {
      user.achievements.push(ach.id);
      newlyUnlocked.push(ach);
      if (ach.xpReward > 0) bonusXp += ach.xpReward;
      if (ach.coinReward > 0) bonusCoins += ach.coinReward;
    }
  }

  if (bonusXp > 0) {
    user.xp = (user.xp || 0) + bonusXp;
    user.sources.community = (user.sources.community || 0) + bonusXp;
    user.level = getLevelFromTotalXp(user.xp);
  }

  if (bonusCoins > 0) {
    grantEconomyCoinsSafe(
      guildId,
      userId,
      bonusCoins,
      'ACHIEVEMENT_REWARD',
      `Achievement: ${newlyUnlocked.map((a) => a.name).join(', ')}`
    );
  }

  return { newlyUnlocked, bonusXp, bonusCoins };
}

function addXp(guildId, userId, amount, meta = {}) {
  const user = getUserData(guildId, userId);
  const oldLevel = user.level || getLevelFromTotalXp(user.xp || 0);

  const safeAmount = Math.max(0, Math.round(Number(amount) || 0));
  user.xp = Math.max(0, (user.xp || 0) + safeAmount);

  const srcKey = Object.prototype.hasOwnProperty.call(DEFAULT_SOURCES, meta.source)
    ? meta.source
    : meta.isMessage
      ? 'chat'
      : meta.voiceSeconds
        ? 'voice'
        : 'community';

  user.sources[srcKey] = (user.sources[srcKey] || 0) + safeAmount;

  if (meta.isMessage) {
    user.messages = (user.messages || 0) + 1;
  }
  if (meta.voiceSeconds) {
    user.voiceSeconds = (user.voiceSeconds || 0) + meta.voiceSeconds;
  }
  user.lastXpAt = Date.now();
  user.level = getLevelFromTotalXp(user.xp);

  const achResult = evaluateUnifiedAchievements(guildId, userId, user);
  const finalLevel = user.level;
  const leveledUp = finalLevel > oldLevel;

  // Bonus Koin Ekonomi otomatis saat naik level (terintegrasi ke dompet unified)
  let levelUpCoins = 0;
  if (leveledUp && !meta.skipCoinBonus) {
    const serverConfig = getServerConfig(guildId);
    if (serverConfig.levelingCoinBonusEnabled !== false) {
      const base = Math.max(0, Number(serverConfig.levelingCoinBonusBase) || 100);
      if (base > 0) {
        const gainedLevels = Math.min(5, finalLevel - oldLevel);
        levelUpCoins = Math.min(5000, base * finalLevel * gainedLevels);
        grantEconomyCoinsSafe(
          guildId,
          userId,
          levelUpCoins,
          'LEVEL_UP_REWARD',
          `Bonus Naik ke Level ${finalLevel}`
        );
      }
    }
  }

  scheduleLevelsSave();

  return {
    oldLevel,
    newLevel: finalLevel,
    leveledUp,
    totalXp: user.xp,
    addedXp: safeAmount,
    levelUpCoins,
    newlyUnlocked: achResult.newlyUnlocked,
    user,
  };
}

/**
 * API Terpadu untuk seluruh ekosistem bot (Games, Fun, Quests, Chat Drops, Economy, Community)
 */
async function awardEcosystemXp({
  guildId,
  userId,
  amount = 15,
  source = 'community',
  member = null,
  guild = null,
  channel = null,
  applyMultiplier = true,
  throttleMs = 0,
}) {
  if (!guildId || !userId || !amount || amount <= 0) return null;

  const serverConfig = getServerConfig(guildId);
  if (source !== 'chat' && source !== 'voice' && serverConfig.levelingEcosystemXpEnabled === false) {
    return null;
  }

  if (throttleMs > 0) {
    const tKey = `${guildId}:${userId}:${source}`;
    const last = ecosystemXpCooldowns.get(tKey) || 0;
    if (Date.now() - last < throttleMs) return null;
    ecosystemXpCooldowns.set(tKey, Date.now());
  }

  const userObj = getUserData(guildId, userId);
  const streakBonus = touchActivityStreak(userObj);

  let mult = 1;
  if (applyMultiplier) {
    const globalMult = Math.max(1, parseFloat(serverConfig.levelingGlobalMultiplier) || 1);
    let roleMult = 1;
    const multipliers = serverConfig.levelingMultipliers || {};
    if (member?.roles?.cache) {
      for (const [rId, val] of Object.entries(multipliers)) {
        if (member.roles.cache.has(rId)) {
          const parsed = parseFloat(val);
          if (!Number.isNaN(parsed) && parsed > roleMult) roleMult = parsed;
        }
      }
    }
    mult = globalMult * roleMult * (1 + streakBonus);
  }

  const finalXp = Math.max(1, Math.round(amount * mult));
  const result = addXp(guildId, userId, finalXp, { source });

  if (result.leveledUp && member) {
    const awardedRole = await handleRoleRewards(member, result.newLevel, serverConfig).catch(() => null);
    const targetGuild = guild || member.guild;
    const targetChan = channel || targetGuild?.systemChannel || null;
    if (serverConfig.levelingEnabled && (targetChan || serverConfig.levelingChannelMode === 'dm' || serverConfig.levelingChannelMode === 'channel')) {
      sendLevelUpAnnouncement(
        { channel: targetChan },
        member,
        result.newLevel,
        result.totalXp,
        awardedRole,
        serverConfig,
        result.levelUpCoins
      ).catch(() => {});
    }
  }

  return result;
}

function setXp(guildId, userId, amount) {
  const user = getUserData(guildId, userId);
  const oldLevel = user.level;
  user.xp = Math.max(0, parseInt(amount, 10) || 0);
  user.level = getLevelFromTotalXp(user.xp);
  user.lastXpAt = Date.now();
  scheduleLevelsSave();
  return { oldLevel, newLevel: user.level, totalXp: user.xp, user };
}

function setLevel(guildId, userId, targetLevel) {
  const lvl = Math.max(0, parseInt(targetLevel, 10) || 0);
  return setXp(guildId, userId, getTotalXpForLevel(lvl));
}

function resetUser(guildId, userId) {
  if (!levelsCache) loadLevels();
  if (levelsCache[guildId]?.[userId]) {
    delete levelsCache[guildId][userId];
    scheduleLevelsSave();
    return true;
  }
  return false;
}

function resetGuild(guildId) {
  if (!levelsCache) loadLevels();
  if (levelsCache[guildId]) {
    delete levelsCache[guildId];
    scheduleLevelsSave();
    return true;
  }
  return false;
}

function getUserRank(guildId, userId) {
  if (!levelsCache) loadLevels();
  const guildData = levelsCache[guildId] || {};
  const sorted = Object.entries(guildData).sort(([, a], [, b]) => (b.xp || 0) - (a.xp || 0));
  const index = sorted.findIndex(([id]) => id === userId);
  return {
    rank: index !== -1 ? index + 1 : sorted.length + 1,
    totalMembers: sorted.length,
  };
}

function getLeaderboard(guildId, page = 1, limit = 10, sortBy = 'xp') {
  if (!levelsCache) loadLevels();
  const guildData = levelsCache[guildId] || {};
  const sorted = Object.entries(guildData)
    .map(([userId, data]) => ({
      userId,
      ...data,
      level: data.level !== undefined ? data.level : getLevelFromTotalXp(data.xp || 0),
    }))
    .sort((a, b) => {
      if (sortBy === 'messages') return (b.messages || 0) - (a.messages || 0);
      if (sortBy === 'voice') return (b.voiceSeconds || 0) - (a.voiceSeconds || 0);
      if (sortBy === 'streak') return (b.streakDays || 0) - (a.streakDays || 0) || (b.xp || 0) - (a.xp || 0);
      return (b.xp || 0) - (a.xp || 0);
    });

  const totalMembers = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalMembers / limit));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (currentPage - 1) * limit;
  const entries = sorted.slice(startIndex, startIndex + limit).map((entry, idx) => ({
    ...entry,
    position: startIndex + idx + 1,
  }));

  return { entries, currentPage, totalPages, totalMembers, sortBy };
}

async function handleRoleRewards(member, newLevel, serverConfig) {
  const rewards = serverConfig.levelingRoleRewards || {};
  if (!rewards || Object.keys(rewards).length === 0) return null;

  const botMember = member.guild.members.me;
  if (!botMember || !botMember.permissions.has(PermissionFlagsBits.ManageRoles)) return null;

  let awardedRole = null;
  const stackRoles = serverConfig.levelingStackRoles !== false;

  const rewardLevels = Object.keys(rewards)
    .map((lvl) => parseInt(lvl, 10))
    .filter((lvl) => !Number.isNaN(lvl))
    .sort((a, b) => a - b);

  const highestQualifying = rewardLevels.filter((lvl) => lvl <= newLevel).pop();

  for (const lvl of rewardLevels) {
    const roleId = rewards[String(lvl)];
    const role = member.guild.roles.cache.get(roleId);
    if (!role || botMember.roles.highest.position <= role.position) continue;

    if (lvl <= newLevel) {
      if (stackRoles || lvl === highestQualifying) {
        if (!member.roles.cache.has(role.id)) {
          await member.roles.add(role).catch(() => {});
          awardedRole = role;
        }
      } else if (!stackRoles && member.roles.cache.has(role.id)) {
        await member.roles.remove(role).catch(() => {});
      }
    }
  }

  return awardedRole;
}

/**
 * Pengumuman Kenaikan Level (Minimalis, Murni Embed/Teks — Tanpa PNG di luar game/fun)
 */
async function sendLevelUpAnnouncement(context, member, newLevel, totalXp, awardedRole, serverConfig, coinBonus = 0) {
  const mode = serverConfig.levelingChannelMode || 'current';
  if (mode === 'none') return;

  let targetChannel = null;
  if (mode === 'current') {
    targetChannel = context?.channel || null;
  } else if (mode === 'channel' && serverConfig.levelingChannel) {
    targetChannel = member.guild?.channels?.cache?.get(serverConfig.levelingChannel) || null;
  }

  const tier = getRankTier(newLevel);
  const cardMode = serverConfig.levelingCardMode === 'text' ? 'text' : 'embed';

  const rawMsg = serverConfig.levelingMessage || 'Selamat {user}, Anda naik ke **Level {level}** ({tier_name}).';
  const extras = [];
  if (coinBonus > 0) extras.push(`Bonus Ekonomi: \`+${coinBonus.toLocaleString('id-ID')} koin\``);
  if (awardedRole) extras.push(`Role Hadiah: <@&${awardedRole.id}>`);

  const formattedText =
    rawMsg
      .replace(/{user}/g, `<@${member.id}>`)
      .replace(/{username}/g, member.displayName || member.user?.username || 'Member')
      .replace(/{level}/g, String(newLevel))
      .replace(/{xp}/g, Number(totalXp).toLocaleString('id-ID'))
      .replace(/{tier_name}/g, tier.name)
      .replace(/{tier_emoji}/g, tier.emoji)
      .replace(/{role}/g, awardedRole ? `@${awardedRole.name}` : '')
      .replace(/{server}|{guild}/g, member.guild?.name || 'Server') +
    (extras.length > 0 ? `\n${extras.join('  •  ')}` : '');

  const buildEmbed = () => {
    const titleTemplate = serverConfig.levelingTitle || 'Naik Level • Level {level}';
    const footerTemplate = serverConfig.levelingFooter || '{guild} • Sistem Leveling';
    const finalTitle = titleTemplate
      .replace(/{user}/g, member.displayName || member.user?.username || 'Member')
      .replace(/{level}/g, String(newLevel))
      .replace(/{tier_emoji}/g, tier.emoji)
      .replace(/{tier_name}/g, tier.name)
      .replace(/{guild}|{server}/g, member.guild?.name || 'Server');
    const finalFooter = footerTemplate
      .replace(/{user}/g, member.displayName || member.user?.username || 'Member')
      .replace(/{level}/g, String(newLevel))
      .replace(/{guild}|{server}/g, member.guild?.name || 'Server');

    const color = serverConfig.levelingColor && /^#[0-9A-Fa-f]{6}$/.test(serverConfig.levelingColor)
      ? serverConfig.levelingColor
      : tier.color || '#2B2D31';

    return new EmbedBuilder()
      .setColor(color)
      .setAuthor({
        name: member.displayName || member.user?.username || 'Member',
        iconURL: member.user?.displayAvatarURL?.({ dynamic: true }) || undefined,
      })
      .setTitle(finalTitle)
      .setDescription(formattedText)
      .addFields(
        { name: 'Peringkat Tier', value: `\`${tier.name}\``, inline: true },
        { name: 'Total XP', value: `\`${Number(totalXp).toLocaleString('id-ID')} XP\``, inline: true }
      )
      .setFooter({ text: finalFooter });
  };

  if (mode === 'dm') {
    await member.send({ embeds: [buildEmbed()] }).catch(() => {});
    return;
  }

  if (!targetChannel) return;

  if (cardMode === 'text') {
    await targetChannel.send({ content: formattedText }).catch(() => {});
    return;
  }

  await targetChannel.send({ embeds: [buildEmbed()] }).catch(() => {});
}

async function handleMessageXp(message, serverConfig) {
  if (!serverConfig.levelingEnabled) return;
  if (!message.guild || message.author.bot || message.webhookId) return;
  if (message.content.trim().length < 3 && message.attachments.size === 0) return;

  const guildId = message.guild.id;
  const userId = message.author.id;

  const exemptChannels = serverConfig.levelingExemptChannels || [];
  if (exemptChannels.includes(message.channel.id) || exemptChannels.includes(message.channel.parentId)) return;

  const exemptRoles = serverConfig.levelingExemptRoles || [];
  if (exemptRoles.length > 0 && message.member?.roles?.cache?.some((r) => exemptRoles.includes(r.id))) return;

  const cooldownSec = serverConfig.levelingCooldownSec !== undefined ? Number(serverConfig.levelingCooldownSec) : 60;
  const cooldownKey = `${guildId}:${userId}`;
  const lastTime = messageCooldowns.get(cooldownKey) || 0;
  const now = Date.now();
  if (now - lastTime < cooldownSec * 1000) return;

  messageCooldowns.set(cooldownKey, now);

  const minXp = serverConfig.levelingMinXp !== undefined ? Number(serverConfig.levelingMinXp) : 15;
  const maxXp = serverConfig.levelingMaxXp !== undefined ? Number(serverConfig.levelingMaxXp) : 25;
  const baseAmount = Math.floor(Math.random() * (maxXp - minXp + 1)) + minXp;

  const multipliers = serverConfig.levelingMultipliers || {};
  let roleMult = 1;
  if (message.member?.roles?.cache) {
    for (const [rId, mult] of Object.entries(multipliers)) {
      if (message.member.roles.cache.has(rId)) {
        const val = parseFloat(mult);
        if (!Number.isNaN(val) && val > roleMult) roleMult = val;
      }
    }
  }

  const globalMult = Math.max(1, parseFloat(serverConfig.levelingGlobalMultiplier) || 1);
  const userObj = getUserData(guildId, userId);
  const streakBonusMult = 1 + touchActivityStreak(userObj);

  const finalXp = Math.round(baseAmount * roleMult * globalMult * streakBonusMult);
  const result = addXp(guildId, userId, finalXp, { isMessage: true, source: 'chat' });

  if (result.leveledUp) {
    const member = message.member || (await message.guild.members.fetch(userId).catch(() => null));
    if (member) {
      const awardedRole = await handleRoleRewards(member, result.newLevel, serverConfig);
      sendLevelUpAnnouncement(
        message,
        member,
        result.newLevel,
        result.totalXp,
        awardedRole,
        serverConfig,
        result.levelUpCoins
      ).catch(() => {});
    }
  }
}

async function handleVoiceXp(oldState, newState) {
  const guild = newState.guild || oldState.guild;
  if (!guild) return;

  const serverConfig = getServerConfig(guild.id);
  if (!serverConfig.levelingEnabled || serverConfig.levelingVoiceEnabled === false) return;

  const member = newState.member || oldState.member;
  if (!member || member.user.bot) return;

  const key = `${guild.id}:${member.id}`;
  const isJoined = !oldState.channelId && newState.channelId;
  const isLeft = oldState.channelId && !newState.channelId;
  const isSwitched = oldState.channelId && newState.channelId && oldState.channelId !== newState.channelId;
  const now = Date.now();

  if (isJoined || (isSwitched && !voiceStateMap.has(key))) {
    if (newState.channelId !== guild.afkChannelId) {
      voiceStateMap.set(key, { joinTime: now, channelId: newState.channelId });
    }
    return;
  }

  if (isLeft || isSwitched) {
    const session = voiceStateMap.get(key);
    voiceStateMap.delete(key);

    if (session && session.joinTime && session.channelId !== guild.afkChannelId) {
      const durationSec = Math.floor((now - session.joinTime) / 1000);
      if (durationSec >= 60 && !oldState.selfDeaf) {
        const oldChannel = guild.channels.cache.get(session.channelId);
        const remainingHumans = oldChannel ? oldChannel.members.filter((m) => !m.user.bot).size : 1;

        if (remainingHumans >= 1) {
          const minutes = Math.floor(durationSec / 60);
          const xpPerMin = serverConfig.levelingVoiceXpPerMin !== undefined ? Number(serverConfig.levelingVoiceXpPerMin) : 10;
          const globalMult = Math.max(1, parseFloat(serverConfig.levelingGlobalMultiplier) || 1);
          const voiceXp = Math.round(minutes * xpPerMin * globalMult);

          try {
            const { recordProgress: recordQuestProgress } = require('./questManager.js');
            recordQuestProgress(guild.id, member.id, 'voice', minutes);
          } catch (_) {}

          if (voiceXp > 0) {
            const result = addXp(guild.id, member.id, voiceXp, { voiceSeconds: durationSec, source: 'voice' });
            if (result.leveledUp) {
              const awardedRole = await handleRoleRewards(member, result.newLevel, serverConfig);
              const fallbackChannel = guild.systemChannel || guild.channels.cache.find((c) => c.isTextBased?.());
              sendLevelUpAnnouncement(
                { channel: fallbackChannel },
                member,
                result.newLevel,
                result.totalXp,
                awardedRole,
                serverConfig,
                result.levelUpCoins
              ).catch(() => {});
            }
          }
        }
      }
    }

    if (isSwitched && newState.channelId !== guild.afkChannelId) {
      voiceStateMap.set(key, { joinTime: now, channelId: newState.channelId });
    }
  }
}

function updateUserProfile(guildId, userId, data = {}) {
  const user = getUserData(guildId, userId);
  if (data.bannerUrl !== undefined) user.bannerUrl = data.bannerUrl;
  if (data.accentColor !== undefined) user.accentColor = data.accentColor;
  if (data.bio !== undefined) user.bio = data.bio;
  scheduleLevelsSave();
  return user;
}

/**
 * Hub Profil Leveling Interaktif 4-Tab (Profil, Ekosistem XP, Achievement, Hadiah Role)
 */
function buildMemberLevelHub(guild, targetUser, targetMember = null, tab = 'profile') {
  const serverConfig = getServerConfig(guild.id);
  const userData = getUserData(guild.id, targetUser.id);
  const progress = getLevelProgress(userData.xp || 0);
  const { rank, totalMembers } = getUserRank(guild.id, targetUser.id);
  const tier = getRankTier(progress.level);
  const displayName = targetMember?.displayName || targetUser.displayName || targetUser.username;

  let ecoWallet = 0;
  let ecoBank = 0;
  try {
    const economyManager = require('./economyManager.js');
    const ecoUser = economyManager.getUser(guild.id, targetUser.id);
    ecoWallet = ecoUser.balance || 0;
    ecoBank = ecoUser.bank || 0;
  } catch (_) {}

  let arcadeWins = 0;
  try {
    const gameManager = require('./gameManager.js');
    arcadeWins = gameManager.getUserStats(guild.id, targetUser.id).wins || 0;
  } catch (_) {}

  const globalMult = parseFloat(serverConfig.levelingGlobalMultiplier) || 1;
  const streakDays = userData.streakDays || 0;
  const streakBonusPct = Math.min(50, Math.max(0, streakDays - 1) * 5);

  const embed = new EmbedBuilder()
    .setColor(tab === 'profile' ? tier.color || '#2B2D31' : '#2B2D31')
    .setAuthor({
      name: `${displayName} • ${guild.name}`,
      iconURL: targetUser.displayAvatarURL({ dynamic: true }),
    })
    .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 256 }));

  if (tab === 'sources') {
    const src = userData.sources || DEFAULT_SOURCES;
    const totalSrcXp = Object.values(src).reduce((a, b) => a + (Number(b) || 0), 0) || 1;
    const lines = Object.entries(SOURCE_LABELS).map(([k, label]) => {
      const val = Number(src[k]) || 0;
      const pct = Math.round((val / totalSrcXp) * 100);
      return `**${label}:** \`${val.toLocaleString('id-ID')} XP\` (${pct}%)`;
    });

    embed
      .setTitle(`Sumber XP Ekosistem — Level ${progress.level}`)
      .setDescription(
        'Seluruh aktivitas di server (chat, voice, mini-game, fun, quest, chat drop, dan ekonomi) menyatu ke satu sistem XP.'
      )
      .addFields(
        { name: 'Rincian Perolehan XP', value: lines.join('\n'), inline: false },
        {
          name: 'Multiplier Aktif',
          value:
            `**Event Server:** \`${globalMult}x\`  •  **Streak Harian:** \`+${streakBonusPct}%\` (${streakDays} hari)\n` +
            `**Bonus Koin Level-Up:** \`${serverConfig.levelingCoinBonusEnabled !== false ? `${serverConfig.levelingCoinBonusBase || 100} × level` : 'Nonaktif'}\``,
          inline: false,
        }
      );
  } else if (tab === 'achievements') {
    const unlockedIds = userData.achievements || [];
    const lines = UNIFIED_ACHIEVEMENTS.map((a) => {
      const done = unlockedIds.includes(a.id);
      const rewardParts = [];
      if (a.xpReward > 0) rewardParts.push(`+${a.xpReward} XP`);
      if (a.coinReward > 0) rewardParts.push(`+${a.coinReward} koin`);
      return `${done ? '`[Selesai]`' : '`[Belum]`'} **${a.name}** — ${a.desc} *(${rewardParts.join(', ')})*`;
    });

    embed
      .setTitle(`Pencapaian & Achievement (${unlockedIds.length}/${UNIFIED_ACHIEVEMENTS.length})`)
      .setDescription(lines.join('\n'))
      .setFooter({ text: 'Hadiah XP dan koin diberikan otomatis saat syarat tercapai.' });
  } else if (tab === 'rewards') {
    const rewards = serverConfig.levelingRoleRewards || {};
    const entries = Object.entries(rewards)
      .map(([lvl, rId]) => [parseInt(lvl, 10), rId])
      .filter(([lvl]) => !Number.isNaN(lvl))
      .sort(([a], [b]) => a - b);

    const listText =
      entries.length > 0
        ? entries
            .map(([lvl, rId]) => {
              const unlocked = progress.level >= lvl;
              const xpLeft = Math.max(0, getTotalXpForLevel(lvl) - progress.totalXp);
              return unlocked
                ? `\`[Terbuka]\` **Level ${lvl}** → <@&${rId}>`
                : `\`[Terkunci]\` **Level ${lvl}** → <@&${rId}> *(butuh ${xpLeft.toLocaleString('id-ID')} XP)*`;
            })
            .join('\n')
        : '*Belum ada role reward yang diatur oleh admin server.*';

    embed
      .setTitle(`Hadiah Role Level — Level ${progress.level}`)
      .setDescription(
        `Mode Role: \`${serverConfig.levelingStackRoles !== false ? 'Tumpuk (Stack)' : 'Ganti Role Lama (Replace)'}\`\n\n${listText}`
      );
  } else {
    // Tab 1: Profil Utama (Terintegrasi dengan Ekonomi & Arcade)
    const rewards = serverConfig.levelingRoleRewards || {};
    const nextReward = Object.entries(rewards)
      .map(([lvl, rId]) => [parseInt(lvl, 10), rId])
      .filter(([lvl]) => !Number.isNaN(lvl) && lvl > progress.level)
      .sort(([a], [b]) => a - b)[0];

    const xpLeft = Math.max(0, progress.nextLevelXp - progress.currentLevelXp);

    embed
      .setTitle(`Level ${progress.level}  •  ${tier.name}`)
      .setDescription(
        (globalMult > 1 ? `> **Event ${globalMult}x XP sedang aktif di server.**\n\n` : '') +
        `\`${buildCleanProgressBar(progress.progressPercent)}\` **${progress.progressPercent}%**\n` +
        `\`${progress.currentLevelXp.toLocaleString('id-ID')} / ${progress.nextLevelXp.toLocaleString('id-ID')} XP\` — butuh **${xpLeft.toLocaleString('id-ID')} XP** ke Level ${progress.level + 1}`
      )
      .addFields(
        {
          name: 'Peringkat & XP',
          value:
            `**Rank:** \`#${rank} / ${Math.max(rank, totalMembers)}\`\n` +
            `**Total XP:** \`${progress.totalXp.toLocaleString('id-ID')}\`\n` +
            `**Streak:** \`${streakDays} hari\`${streakBonusPct > 0 ? ` (+${streakBonusPct}%)` : ''}`,
          inline: true,
        },
        {
          name: 'Aktivitas Ekosistem',
          value:
            `**Chat:** \`${(userData.messages || 0).toLocaleString('id-ID')} pesan\`\n` +
            `**Voice:** \`${formatVoiceTime(userData.voiceSeconds || 0)}\`\n` +
            `**Arcade Win:** \`${arcadeWins}x\`  •  **Ach:** \`${(userData.achievements || []).length}/${UNIFIED_ACHIEVEMENTS.length}\``,
          inline: true,
        },
        {
          name: 'Ekonomi & Target Role',
          value:
            `**Total Koin:** \`${(ecoWallet + ecoBank).toLocaleString('id-ID')}\` (Dompet \`${ecoWallet.toLocaleString('id-ID')}\`)\n` +
            `**Role Berikutnya:** ${nextReward ? `<@&${nextReward[1]}> (Lv.${nextReward[0]})` : '`Semua terbuka / Belum diatur`'}`,
          inline: false,
        }
      )
      .setFooter({ text: 'Semua aktivitas chat, voice, game, quest, & drop terhubung ke satu ekosistem XP.' });
  }

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`lvl_view|profile|${targetUser.id}`)
      .setLabel('Profil')
      .setStyle(tab === 'profile' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`lvl_view|sources|${targetUser.id}`)
      .setLabel('Sumber XP')
      .setStyle(tab === 'sources' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`lvl_view|achievements|${targetUser.id}`)
      .setLabel('Achievement')
      .setStyle(tab === 'achievements' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`lvl_view|rewards|${targetUser.id}`)
      .setLabel('Hadiah Role')
      .setStyle(tab === 'rewards' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('lb_page|1|xp')
      .setLabel('Leaderboard')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row] };
}

function buildLeaderboardPayload(guild, targetPage = 1, callerUserId = null, sortBy = 'xp') {
  const serverConfig = getServerConfig(guild.id);
  const page = Math.max(1, parseInt(targetPage, 10) || 1);
  const mode = ['xp', 'messages', 'voice', 'streak'].includes(sortBy) ? sortBy : 'xp';
  const { entries, currentPage, totalPages, totalMembers } = getLeaderboard(guild.id, page, 10, mode);
  const callerData = callerUserId ? getUserData(guild.id, callerUserId) : null;
  const callerProg = callerData ? getLevelProgress(callerData.xp || 0) : null;
  const callerRank = callerUserId ? getUserRank(guild.id, callerUserId) : null;

  const modeLabels = {
    xp: 'Top Level & XP',
    messages: 'Top Chat Teraktif',
    voice: 'Top Voice Terlama',
    streak: 'Top Streak Harian',
  };

  const globalMult = parseFloat(serverConfig.levelingGlobalMultiplier) || 1;
  const eventBanner = globalMult > 1 ? `> **Event ${globalMult}x XP sedang aktif.**\n\n` : '';

  let desc = '';
  if (entries.length === 0) {
    desc = `${eventBanner}*Belum ada data aktivitas member di server ini.*\nMulai aktif di chat, voice, mini-game, atau quest untuk meraih peringkat teratas.`;
  } else {
    desc =
      eventBanner +
      entries
        .map((e) => {
          const tier = getRankTier(e.level);
          const xpFormatted = Number(e.xp || 0).toLocaleString('id-ID');
          const msgs = Number(e.messages || 0).toLocaleString('id-ID');
          const voiceStr = formatVoiceTime(e.voiceSeconds || 0);
          const streakStr = `${e.streakDays || 0} hari`;

          const metric =
            mode === 'messages'
              ? `\`${msgs} pesan\` • Lv.${e.level}`
              : mode === 'voice'
                ? `\`${voiceStr}\` • Lv.${e.level}`
                : mode === 'streak'
                  ? `\`${streakStr}\` • Lv.${e.level}`
                  : `**Lv.${e.level}** (\`${tier.name}\`) • \`${xpFormatted} XP\``;

          return `\`#${String(e.position).padStart(2, '0')}\` <@${e.userId}> — ${metric}`;
        })
        .join('\n');
  }

  const footerText =
    callerProg && callerRank
      ? `Posisi Anda: #${callerRank.rank} • Lv.${callerProg.level} (${callerProg.totalXp.toLocaleString('id-ID')} XP)  •  Hal ${currentPage}/${totalPages} (${totalMembers} member)`
      : `Halaman ${currentPage}/${totalPages} • Total ${totalMembers} member`;

  const embed = new EmbedBuilder()
    .setColor('#2B2D31')
    .setAuthor({ name: `${guild.name} • Papan Peringkat`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
    .setTitle(`Leaderboard — ${modeLabels[mode]}`)
    .setDescription(desc)
    .setFooter({ text: footerText });

  const rowFilter = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('lb_page|1|xp')
      .setLabel('Top XP')
      .setStyle(mode === 'xp' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('lb_page|1|messages')
      .setLabel('Top Chat')
      .setStyle(mode === 'messages' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('lb_page|1|voice')
      .setLabel('Top Voice')
      .setStyle(mode === 'voice' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('lb_page|1|streak')
      .setLabel('Top Streak')
      .setStyle(mode === 'streak' ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  const rowNav = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`btn_lb_prev|${Math.max(1, currentPage - 1)}|${mode}`)
      .setLabel('Sebelumnya')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(currentPage <= 1),
    new ButtonBuilder()
      .setCustomId(`btn_lb_refresh|${currentPage}|${mode}`)
      .setLabel('Segarkan')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`btn_lb_next|${Math.min(totalPages, currentPage + 1)}|${mode}`)
      .setLabel('Berikutnya')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(currentPage >= totalPages)
  );

  if (callerUserId) {
    rowNav.addComponents(
      new ButtonBuilder()
        .setCustomId(`lvl_view|profile|${callerUserId}`)
        .setLabel('Profil Saya')
        .setStyle(ButtonStyle.Primary)
    );
  }

  return { embeds: [embed], components: [rowFilter, rowNav] };
}

module.exports = {
  LEVEL_THRESHOLDS,
  SOURCE_LABELS,
  UNIFIED_ACHIEVEMENTS,
  getTotalXpForLevel,
  getLevelFromTotalXp,
  getLevelProgress,
  getRankTier,
  buildCleanProgressBar,
  formatVoiceTime,
  getUserData,
  addXp,
  awardEcosystemXp,
  setXp,
  setLevel,
  resetUser,
  resetGuild,
  getUserRank,
  getLeaderboard,
  handleRoleRewards,
  sendLevelUpAnnouncement,
  handleMessageXp,
  handleVoiceXp,
  updateUserProfile,
  buildMemberLevelHub,
  buildLeaderboardPayload,
  flushLevelsSync,
};
