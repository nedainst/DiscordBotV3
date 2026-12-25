/**
 * Silhouette Discord Bot - Analytics Service
 * 
 * Modul analitik agregat per guild:
 * - Menghitung tren pesan, member join/leave, tiket, tindakan moderasi, dan penggunaan command.
 * - PRIVACY-FIRST: Tidak pernah menyimpan konten pesan pribadi, teks percakapan, atau PII pengguna.
 * - Menyediakan kalkulasi tren harian & mingguan serta ekspor data ke format CSV.
 */

const { prisma } = require('./db/prismaClient.js');

class AnalyticsService {
  /**
   * Pastikan record guild ada di database sebelum mencatat metrik
   * @param {string} guildId 
   */
  async ensureGuild(guildId) {
    try {
      await prisma.guild.upsert({
        where: { id: guildId },
        update: {},
        create: { id: guildId },
      });
    } catch (_) {}
  }

  /**
   * Catat metrik harian ke basis data (Aggregated Counter)
   * @param {string} guildId
   * @param {'MESSAGE'|'JOIN'|'LEAVE'|'TICKET'|'MOD_ACTION'|'VOICE'|'COMMAND'} metricType
   * @param {object} [metadata={}]
   * @returns {Promise<boolean>}
   */
  async recordMetric(guildId, metricType, metadata = {}) {
    if (!guildId) return false;

    const date = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

    try {
      await this.ensureGuild(guildId);

      // Tangani command usage spesifik
      if (metricType === 'COMMAND') {
        const cmdName = (metadata.commandName || 'unknown').toLowerCase();
        const existing = await prisma.guildDailyMetric.findUnique({
          where: { guildId_date: { guildId, date } },
        });

        let commandMap = {};
        if (existing?.commandsUsageJson) {
          try {
            commandMap = JSON.parse(existing.commandsUsageJson);
          } catch (_) {}
        }
        commandMap[cmdName] = (commandMap[cmdName] || 0) + 1;

        await prisma.guildDailyMetric.upsert({
          where: { guildId_date: { guildId, date } },
          create: {
            guildId,
            date,
            commandsUsageJson: JSON.stringify(commandMap),
          },
          update: {
            commandsUsageJson: JSON.stringify(commandMap),
          },
        });
        return true;
      }

      // Tangani Voice concurrent update
      if (metricType === 'VOICE') {
        const count = Number(metadata.activeUsers) || 1;
        const existing = await prisma.guildDailyMetric.findUnique({
          where: { guildId_date: { guildId, date } },
        });

        const newMax = existing ? Math.max(existing.activeVoiceUsers, count) : count;

        await prisma.guildDailyMetric.upsert({
          where: { guildId_date: { guildId, date } },
          create: {
            guildId,
            date,
            activeVoiceUsers: newMax,
          },
          update: {
            activeVoiceUsers: newMax,
          },
        });
        return true;
      }

      // Tangani metric incremental standar
      const incrementField = {
        MESSAGE: 'messagesCount',
        JOIN: 'joinsCount',
        LEAVE: 'leavesCount',
        TICKET: 'ticketsCount',
        MOD_ACTION: 'modActionsCount',
      }[metricType];

      if (!incrementField) return false;

      await prisma.guildDailyMetric.upsert({
        where: { guildId_date: { guildId, date } },
        create: {
          guildId,
          date,
          [incrementField]: 1,
        },
        update: {
          [incrementField]: { increment: 1 },
        },
      });

      return true;
    } catch (err) {
      console.warn(`[AnalyticsService] Gagal mencatat metrik ${metricType} untuk guild ${guildId}:`, err.message);
      return false;
    }
  }

  /**
   * Ambil data metrik harian untuk jangka waktu tertentu (e.g. 7 hari atau 30 hari)
   * @param {string} guildId
   * @param {number} [days=7]
   * @returns {Promise<object>}
   */
  async getDailyMetrics(guildId, days = 7) {
    if (!guildId) return { metrics: [], summary: {} };

    const sinceDate = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);

    const metrics = await prisma.guildDailyMetric.findMany({
      where: {
        guildId,
        date: { gte: sinceDate },
      },
      orderBy: { date: 'asc' },
    });

    let totalMessages = 0;
    let totalJoins = 0;
    let totalLeaves = 0;
    let totalTickets = 0;
    let totalModActions = 0;
    const globalCommandsMap = {};

    for (const row of metrics) {
      totalMessages += row.messagesCount;
      totalJoins += row.joinsCount;
      totalLeaves += row.leavesCount;
      totalTickets += row.ticketsCount;
      totalModActions += row.modActionsCount;

      if (row.commandsUsageJson) {
        try {
          const map = JSON.parse(row.commandsUsageJson);
          for (const [cmd, count] of Object.entries(map)) {
            globalCommandsMap[cmd] = (globalCommandsMap[cmd] || 0) + Number(count);
          }
        } catch (_) {}
      }
    }

    // Urutkan command terpopuler
    const sortedCommands = Object.entries(globalCommandsMap)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    // Hitung persentase tren jika data tersedia
    let messageGrowthPercent = 0;
    if (metrics.length >= 2) {
      const half = Math.floor(metrics.length / 2);
      const firstHalfSum = metrics.slice(0, half).reduce((sum, r) => sum + r.messagesCount, 0);
      const secondHalfSum = metrics.slice(half).reduce((sum, r) => sum + r.messagesCount, 0);
      if (firstHalfSum > 0) {
        messageGrowthPercent = Number((((secondHalfSum - firstHalfSum) / firstHalfSum) * 100).toFixed(1));
      }
    }

    return {
      guildId,
      daysRequested: days,
      dataPointsCount: metrics.length,
      metrics,
      summary: {
        totalMessages,
        totalJoins,
        totalLeaves,
        netMemberGrowth: totalJoins - totalLeaves,
        totalTickets,
        totalModActions,
        topCommands: sortedCommands.slice(0, 5),
        messageGrowthPercent,
      },
    };
  }

  /**
   * Ekspor laporan analitik ke string format CSV
   * @param {string} guildId
   * @param {number} [days=30]
   * @returns {Promise<string>}
   */
  async exportCsv(guildId, days = 30) {
    const { metrics } = await this.getDailyMetrics(guildId, days);

    const headers = [
      'Date',
      'Messages',
      'Joins',
      'Leaves',
      'NetGrowth',
      'Tickets',
      'ModerationActions',
      'ActiveVoiceUsers',
      'TopCommand',
      'TopCommandCount',
    ];

    const rows = [headers.join(',')];

    for (const row of metrics) {
      let topCmd = 'None';
      let topCmdCount = 0;

      if (row.commandsUsageJson) {
        try {
          const map = JSON.parse(row.commandsUsageJson);
          const sorted = Object.entries(map).sort((a, b) => b[1] - a[1]);
          if (sorted.length > 0) {
            topCmd = sorted[0][0];
            topCmdCount = sorted[0][1];
          }
        } catch (_) {}
      }

      const netGrowth = row.joinsCount - row.leavesCount;

      rows.push([
        row.date,
        row.messagesCount,
        row.joinsCount,
        row.leavesCount,
        netGrowth,
        row.ticketsCount,
        row.modActionsCount,
        row.activeVoiceUsers,
        `"${topCmd.replace(/"/g, '""')}"`,
        topCmdCount,
      ].join(','));
    }

    return rows.join('\r\n');
  }
}

const analyticsService = new AnalyticsService();
module.exports = analyticsService;
