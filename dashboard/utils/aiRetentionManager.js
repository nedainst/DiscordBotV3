/**
 * AI Session & Message Retention Manager
 * Mengatur kebijakan retensi data percakapan AI, pembersihan otomatis sesi lama,
 * pembatasan riwayat pesan (context window pruning), dan audit retensi data per guild.
 */

const { prisma } = require('./db/prismaClient');

class AIRetentionManager {
  /**
   * Batasi jumlah riwayat pesan dalam satu sesi AI (mencegah token bloat)
   * @param {string} sessionId
   * @param {number} [maxMessages=30]
   */
  async enforceSessionRetention(sessionId, maxMessages = 30) {
    if (!sessionId) return 0;

    const totalMessages = await prisma.aIMessage.count({
      where: { sessionId }
    });

    if (totalMessages <= maxMessages) return 0;

    const excessCount = totalMessages - maxMessages;

    // Ambil pesan tertua yang melebihi batas
    const oldestMessages = await prisma.aIMessage.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'asc' },
      take: excessCount,
      select: { id: true }
    });

    const idsToDelete = oldestMessages.map((m) => m.id);

    const deleteResult = await prisma.aIMessage.deleteMany({
      where: { id: { in: idsToDelete } }
    });

    console.log(`[AI RETENTION] 🧹 Memangkas ${deleteResult.count} pesan lama dari sesi '${sessionId}'.`);
    return deleteResult.count;
  }

  /**
   * Membersihkan sesi AI yang tidak aktif dan pesan lama berdasarkan kebijakan retensi
   * @param {string} guildId
   * @param {number} [maxAgeDays=30]
   */
  async cleanupOldSessions(guildId, maxAgeDays = 30) {
    if (!guildId) return { deletedSessions: 0, deletedMessages: 0 };

    const cutoffDate = new Date(Date.now() - maxAgeDays * 24 * 60 * 60 * 1000);

    // Ambil sesi kadaluarsa
    const expiredSessions = await prisma.aISession.findMany({
      where: {
        guildId,
        updatedAt: { lt: cutoffDate }
      },
      select: { id: true }
    });

    if (expiredSessions.length === 0) {
      return { deletedSessions: 0, deletedMessages: 0 };
    }

    const sessionIds = expiredSessions.map((s) => s.id);

    // Hapus pesan terkait
    const deletedMessages = await prisma.aIMessage.deleteMany({
      where: { sessionId: { in: sessionIds } }
    });

    // Hapus sesi
    const deletedSessions = await prisma.aISession.deleteMany({
      where: { id: { in: sessionIds } }
    });

    console.log(
      `[AI RETENTION] 🧹 Membersihkan ${deletedSessions.count} sesi dan ${deletedMessages.count} pesan AI lama di Guild '${guildId}' (> ${maxAgeDays} hari).`
    );

    return {
      deletedSessions: deletedSessions.count,
      deletedMessages: deletedMessages.count
    };
  }

  /**
   * Membersihkan log penggunaan token AI lama
   * @param {string} guildId
   * @param {number} [maxAgeDays=90]
   */
  async cleanupOldUsageLogs(guildId, maxAgeDays = 90) {
    if (!guildId) return 0;

    const cutoffDate = new Date(Date.now() - maxAgeDays * 24 * 60 * 60 * 1000);

    const result = await prisma.aIUsage.deleteMany({
      where: {
        guildId,
        createdAt: { lt: cutoffDate }
      }
    });

    return result.count;
  }
}

const aiRetentionManager = new AIRetentionManager();
module.exports = aiRetentionManager;
