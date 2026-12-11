const { prisma } = require('./db/prismaClient.js');
const eventBus = require('./integrations/eventBus.js');
const SafeLRUCache = require('./safeLRUCache.js');

// Precalculated RPG Thresholds
const LEVEL_THRESHOLDS = [0];
for (let i = 0; i < 250; i++) {
  const xpNeeded = 5 * (i ** 2) + 50 * i + 100;
  LEVEL_THRESHOLDS.push(LEVEL_THRESHOLDS[i] + xpNeeded);
}

function getLevelFromTotalXp(totalXp) {
  const xp = typeof totalXp === 'bigint' ? Number(totalXp) : (totalXp || 0);
  if (xp <= 0) return 0;
  let level = 0;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (xp >= LEVEL_THRESHOLDS[i]) {
      level = i;
    } else {
      break;
    }
  }
  return level;
}

function getXpNeededForNextLevel(currentLevel) {
  const lvl = currentLevel || 0;
  return 5 * (lvl ** 2) + 50 * lvl + 100;
}

// Anti-Spam / Anti-Farming Cooldown Tracker (In-Memory SafeLRUCache)
// `${guildId}:${userId}` -> timestamp
const xpCooldownCache = new SafeLRUCache({ maxSize: 5000, ttlMs: 60000 });

// Predefined Global Achievements
const DEFAULT_ACHIEVEMENTS = [
  {
    key: 'FIRST_CHAT',
    name: 'Langkah Awal',
    description: 'Kirim pesan pertama Anda di server.',
    icon: '💬',
    xpReward: 100n,
  },
  {
    key: 'CHATTERBOX_50',
    name: 'Cerewet Komunitas',
    description: 'Kirim 50 pesan obrolan di server.',
    icon: '🗣️',
    xpReward: 250n,
  },
  {
    key: 'LEVEL_5',
    name: 'Petualang Muda',
    description: 'Mencapai Level 5.',
    icon: '🥉',
    xpReward: 300n,
  },
  {
    key: 'LEVEL_10',
    name: 'Pejuang Berbakat',
    description: 'Mencapai Level 10.',
    icon: '🥈',
    xpReward: 600n,
  },
  {
    key: 'LEVEL_25',
    name: 'Ksatria Elit',
    description: 'Mencapai Level 25.',
    icon: '🥇',
    xpReward: 1500n,
  },
  {
    key: 'VOICE_INITIATE',
    name: 'Halo Dunia Voice',
    description: 'Menghabiskan setidaknya 10 menit di voice channel.',
    icon: '🎙️',
    xpReward: 200n,
  },
  {
    key: 'VOICE_VETERAN',
    name: 'Penyiar Komunitas',
    description: 'Menghabiskan setidaknya 60 menit di voice channel.',
    icon: '📻',
    xpReward: 500n,
  },
];

class LevelAchievementManager {
  constructor() {
    this._initialized = false;
  }

  /**
   * Inisialisasi daftar achievement bawaan ke database
   */
  async initDefaultAchievements() {
    for (const ach of DEFAULT_ACHIEVEMENTS) {
      await prisma.achievement.upsert({
        where: { key: ach.key },
        update: {
          name: ach.name,
          description: ach.description,
          icon: ach.icon,
          xpReward: ach.xpReward,
        },
        create: ach,
      });
    }
    this._initialized = true;
  }

  /**
   * Menambahkan XP ke pengguna dengan proteksi anti-farming dan pengecekan achievement
   * @param {Object} params
   * @param {string} params.guildId
   * @param {string} params.userId
   * @param {number} params.amount
   * @param {'message'|'voice'|'admin'|'achievement'} params.source
   * @param {number} [params.cooldownMs]
   */
  async awardXp({ guildId, userId, amount = 15, source = 'message', cooldownMs = 60000 }) {
    if (!this._initialized) {
      await this.initDefaultAchievements();
    }

    const cacheKey = `${guildId}:${userId}:${source}`;

    // 1. Anti-farming cooldown check (Hanya untuk pesan obrolan)
    if (source === 'message' && cooldownMs > 0) {
      const lastGranted = xpCooldownCache.get(cacheKey);
      if (lastGranted) {
        return { success: false, reason: 'COOLDOWN', cooldownRemaining: cooldownMs - (Date.now() - lastGranted) };
      }
      xpCooldownCache.set(cacheKey, Date.now());
    }

    // 2. Ambil multiplier XP server
    const settings = await prisma.guildSettings.findUnique({
      where: { guildId },
      select: { xpMultiplier: true, levelRolesJson: true },
    });
    const multiplier = settings?.xpMultiplier || 1.0;
    const effectiveXp = Math.max(1, Math.floor(amount * multiplier));

    // 3. Ambil data UserLevel saat ini
    let userLevel = await prisma.userLevel.findUnique({
      where: { guildId_userId: { guildId, userId } },
    });

    const isFirstTime = !userLevel;
    const oldXp = userLevel ? Number(userLevel.xp) : 0;
    const oldLevel = userLevel ? userLevel.level : 0;
    const oldMsgCount = userLevel ? userLevel.messageCount : 0;

    const newXp = oldXp + effectiveXp;
    const newLevel = getLevelFromTotalXp(newXp);
    const newMsgCount = source === 'message' ? oldMsgCount + 1 : oldMsgCount;

    userLevel = await prisma.userLevel.upsert({
      where: { guildId_userId: { guildId, userId } },
      update: {
        xp: BigInt(newXp),
        level: newLevel,
        messageCount: newMsgCount,
        lastXpAt: BigInt(Date.now()),
      },
      create: {
        guildId,
        userId,
        xp: BigInt(newXp),
        level: newLevel,
        messageCount: newMsgCount,
        lastXpAt: BigInt(Date.now()),
      },
    });

    const leveledUp = newLevel > oldLevel;
    const unlockedAchievements = [];
    let roleRewardAssigned = null;

    // 4. Periksa Level Role Otomatis jika level naik (mendukung lonjakan multi-level)
    if (leveledUp && settings?.levelRolesJson) {
      try {
        const levelRoles = JSON.parse(settings.levelRolesJson || '{}');
        for (let lvl = oldLevel + 1; lvl <= newLevel; lvl++) {
          const roleId = levelRoles[String(lvl)];
          if (roleId) {
            roleRewardAssigned = { level: lvl, roleId };
          }
        }
      } catch (_) {}
    }

    // 5. Periksa Achievement
    // A. FIRST_CHAT
    if (source === 'message' && (isFirstTime || oldMsgCount === 0)) {
      const ach = await this._unlockAchievement(guildId, userId, 'FIRST_CHAT');
      if (ach) unlockedAchievements.push(ach);
    }

    // B. CHATTERBOX_50
    if (source === 'message' && newMsgCount >= 50) {
      const ach = await this._unlockAchievement(guildId, userId, 'CHATTERBOX_50');
      if (ach) unlockedAchievements.push(ach);
    }

    // C. LEVEL_5
    if (newLevel >= 5) {
      const ach = await this._unlockAchievement(guildId, userId, 'LEVEL_5');
      if (ach) unlockedAchievements.push(ach);
    }

    // D. LEVEL_10
    if (newLevel >= 10) {
      const ach = await this._unlockAchievement(guildId, userId, 'LEVEL_10');
      if (ach) unlockedAchievements.push(ach);
    }

    // E. LEVEL_25
    if (newLevel >= 25) {
      const ach = await this._unlockAchievement(guildId, userId, 'LEVEL_25');
      if (ach) unlockedAchievements.push(ach);
    }

    // 6. Emit domain event jika level naik
    if (leveledUp) {
      eventBus.emitDomainEvent('LEVEL_UP', {
        guildId,
        userId,
        oldLevel,
        newLevel,
        totalXp: newXp,
        roleReward: roleRewardAssigned,
      });
    }

    return {
      success: true,
      addedXp: effectiveXp,
      totalXp: newXp,
      level: newLevel,
      oldLevel,
      leveledUp,
      roleRewardAssigned,
      unlockedAchievements,
    };
  }

  /**
   * Menambahkan durasi aktivitas voice dan mengecek voice achievements
   * @param {string} guildId
   * @param {string} userId
   * @param {number} seconds
   */
  async recordVoiceActivity(guildId, userId, seconds) {
    if (!this._initialized) {
      await this.initDefaultAchievements();
    }

    const sec = Math.max(1, Math.floor(seconds));
    // 1 detik voice = 0.5 XP (atau 30 XP per menit)
    const settings = await prisma.guildSettings.findUnique({
      where: { guildId },
      select: { xpMultiplier: true },
    });
    const multiplier = settings?.xpMultiplier || 1.0;
    const earnedXp = Math.max(1, Math.floor((sec * 0.5) * multiplier));

    let record = await prisma.userLevel.findUnique({
      where: { guildId_userId: { guildId, userId } },
    });

    const oldVoiceSec = record ? record.voiceSeconds : 0;
    const newVoiceSec = oldVoiceSec + sec;
    const oldXp = record ? Number(record.xp) : 0;
    const oldLevel = record ? record.level : 0;
    const newXp = oldXp + earnedXp;
    const newLevel = getLevelFromTotalXp(newXp);

    await prisma.userLevel.upsert({
      where: { guildId_userId: { guildId, userId } },
      update: {
        voiceSeconds: newVoiceSec,
        xp: BigInt(newXp),
        level: newLevel,
      },
      create: {
        guildId,
        userId,
        voiceSeconds: newVoiceSec,
        xp: BigInt(newXp),
        level: newLevel,
      },
    });

    const unlocked = [];
    if (newVoiceSec >= 600) { // 10 menit
      const ach = await this._unlockAchievement(guildId, userId, 'VOICE_INITIATE');
      if (ach) unlocked.push(ach);
    }
    if (newVoiceSec >= 3600) { // 60 menit
      const ach = await this._unlockAchievement(guildId, userId, 'VOICE_VETERAN');
      if (ach) unlocked.push(ach);
    }

    return {
      success: true,
      earnedXp,
      totalVoiceSeconds: newVoiceSec,
      totalXp: newXp,
      level: newLevel,
      leveledUp: newLevel > oldLevel,
      unlockedAchievements: unlocked,
    };
  }

  /**
   * Internal helper untuk memberikan achievement
   */
  async _unlockAchievement(guildId, userId, key) {
    try {
      const existing = await prisma.userAchievement.findUnique({
        where: { guildId_userId_achievementKey: { guildId, userId, achievementKey: key } },
      });
      if (existing) return null;

      const achievement = await prisma.achievement.findUnique({ where: { key } });
      if (!achievement) return null;

      const userAch = await prisma.userAchievement.create({
        data: {
          guildId,
          userId,
          achievementKey: key,
        },
        include: { achievement: true },
      });

      // Berikan reward bonus XP dari achievement
      if (achievement.xpReward > 0n) {
        await prisma.userLevel.update({
          where: { guildId_userId: { guildId, userId } },
          data: { xp: { increment: achievement.xpReward } },
        });
      }

      eventBus.emitDomainEvent('ACHIEVEMENT_UNLOCKED', {
        guildId,
        userId,
        achievement: {
          key: achievement.key,
          name: achievement.name,
          icon: achievement.icon,
          xpReward: Number(achievement.xpReward),
        },
      });

      return achievement;
    } catch (err) {
      return null;
    }
  }

  /**
   * Mengambil daftar seluruh achievement beserta status unlock pengguna
   */
  async getAchievements(guildId, userId) {
    if (!this._initialized) {
      await this.initDefaultAchievements();
    }

    const all = await prisma.achievement.findMany({ orderBy: { xpReward: 'asc' } });
    const userUnlocked = await prisma.userAchievement.findMany({
      where: { guildId, userId },
    });
    const unlockedMap = new Map(userUnlocked.map((u) => [u.achievementKey, u.unlockedAt]));

    return all.map((ach) => ({
      key: ach.key,
      name: ach.name,
      description: ach.description,
      icon: ach.icon,
      xpReward: Number(ach.xpReward),
      roleRewardId: ach.roleRewardId,
      unlocked: unlockedMap.has(ach.key),
      unlockedAt: unlockedMap.get(ach.key) || null,
    }));
  }

  /**
   * Mengatur role hadiah saat mencapai level tertentu
   */
  async setLevelRole(guildId, level, roleId) {
    const settings = await prisma.guildSettings.findUnique({ where: { guildId } });
    let currentMap = {};
    try {
      currentMap = JSON.parse(settings?.levelRolesJson || '{}');
    } catch (_) {}

    currentMap[String(level)] = roleId;

    await prisma.guildSettings.update({
      where: { guildId },
      data: { levelRolesJson: JSON.stringify(currentMap) },
    });

    return currentMap;
  }

  /**
   * Menghapus role hadiah untuk level tertentu
   */
  async removeLevelRole(guildId, level) {
    const settings = await prisma.guildSettings.findUnique({ where: { guildId } });
    let currentMap = {};
    try {
      currentMap = JSON.parse(settings?.levelRolesJson || '{}');
    } catch (_) {}

    delete currentMap[String(level)];

    await prisma.guildSettings.update({
      where: { guildId },
      data: { levelRolesJson: JSON.stringify(currentMap) },
    });

    return currentMap;
  }

  /**
   * Mendapatkan daftar mapping level-role untuk server
   */
  async getLevelRoles(guildId) {
    const settings = await prisma.guildSettings.findUnique({ where: { guildId } });
    try {
      return JSON.parse(settings?.levelRolesJson || '{}');
    } catch (_) {
      return {};
    }
  }

  /**
   * Mengatur XP multiplier per server
   */
  async setXpMultiplier(guildId, multiplier) {
    const mult = Math.max(0.1, Math.min(10.0, Number(multiplier) || 1.0));
    await prisma.guildSettings.update({
      where: { guildId },
      data: { xpMultiplier: mult },
    });
    return mult;
  }

  /**
   * Mengambil XP multiplier server
   */
  async getXpMultiplier(guildId) {
    const settings = await prisma.guildSettings.findUnique({ where: { guildId } });
    return settings?.xpMultiplier || 1.0;
  }

  /**
   * Mendapatkan leaderboard peringkat keaktifan server
   */
  async getLeaderboard(guildId, limit = 10, page = 1) {
    const take = Math.min(50, Math.max(1, limit));
    const skip = (Math.max(1, page) - 1) * take;

    const [totalUsers, users] = await Promise.all([
      prisma.userLevel.count({ where: { guildId } }),
      prisma.userLevel.findMany({
        where: { guildId },
        orderBy: [{ xp: 'desc' }, { messageCount: 'desc' }],
        take,
        skip,
      }),
    ]);

    return {
      totalUsers,
      page,
      totalPages: Math.ceil(totalUsers / take) || 1,
      users: users.map((u, idx) => ({
        rank: skip + idx + 1,
        userId: u.userId,
        xp: Number(u.xp),
        level: u.level,
        messageCount: u.messageCount,
        voiceSeconds: u.voiceSeconds,
      })),
    };
  }
}

const levelAchievementManager = new LevelAchievementManager();

module.exports = {
  levelAchievementManager,
  getLevelFromTotalXp,
  getXpNeededForNextLevel,
};
