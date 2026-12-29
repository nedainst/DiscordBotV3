/**
 * Compatibility bridge -> routes all legacy levelAchievementManager callers
 * into the single unified Leveling Ecosystem (`utils/levelManager.js`),
 * preventing Prisma missing-table errors and keeping XP/Achievements 100% synced.
 */
const levelManager = require('./levelManager.js');

const SOURCE_MAP = {
  message: 'chat',
  voice: 'voice',
  admin: 'community',
  achievement: 'community',
  game: 'games',
  games: 'games',
  quest: 'quests',
  quests: 'quests',
  drop: 'drops',
  drops: 'drops',
  economy: 'economy',
};

class LevelAchievementManager {
  async initDefaultAchievements() {
    return true;
  }

  async awardXp({ guildId, userId, amount = 15, source = 'community', cooldownMs = 0, member = null, guild = null, channel = null }) {
    const mappedSource = SOURCE_MAP[source] || 'community';
    const res = await levelManager.awardEcosystemXp({
      guildId,
      userId,
      amount,
      source: mappedSource,
      member,
      guild,
      channel,
      throttleMs: cooldownMs,
    });

    if (!res) return { success: false, reason: 'SKIPPED' };
    return {
      success: true,
      leveledUp: res.leveledUp,
      oldLevel: res.oldLevel,
      newLevel: res.newLevel,
      totalXp: res.totalXp,
      unlockedAchievements: res.newlyUnlocked || [],
      roleRewardAssigned: null,
    };
  }

  async getUserProfile(guildId, userId) {
    const user = levelManager.getUserData(guildId, userId);
    const prog = levelManager.getLevelProgress(user.xp || 0);
    const rank = levelManager.getUserRank(guildId, userId);
    return {
      ...user,
      ...prog,
      rank: rank.rank,
      totalMembers: rank.totalMembers,
    };
  }

  async getLeaderboard(guildId, limit = 10) {
    return levelManager.getLeaderboard(guildId, 1, limit, 'xp').entries;
  }
}

const levelAchievementManager = new LevelAchievementManager();

module.exports = {
  LevelAchievementManager,
  levelAchievementManager,
  DEFAULT_ACHIEVEMENTS: levelManager.UNIFIED_ACHIEVEMENTS,
  getLevelFromTotalXp: levelManager.getLevelFromTotalXp,
};
