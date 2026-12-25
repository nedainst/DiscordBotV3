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
  constructor() {
    // Buffer in-memory per guildId:date untuk memangkas 99% write lock SQLite pada hot path pesan & command
    this.pendingBuckets = new Map();
    this.ensuredGuilds = new Set();
    this.isFlushing = false;

    const flushTimer = setInterval(() => {
      this.flushPendingMetrics().catch(() => {});
    }, 30 * 1000);
    if (typeof flushTimer.unref === 'function') flushTimer.unref();
  }

  /**
   * Pastikan record guild ada di database sebelum mencatat metrik (dengan cache in-memory)
   * @param {string} guildId 
   */
  async ensureGuild(guildId) {
    if (this.ensuredGuilds.has(guildId)) return;
    try {
      await prisma.guild.upsert({
        where: { id: guildId },
        update: {},
        create: { id: guildId },
      });
      this.ensuredGuilds.add(guildId);
    } catch (_) {}
  }

  /**
   * Catat metrik harian secara O(1) di memori lalu flush berkala setiap 30 detik
   * @param {string} guildId
   * @param {'MESSAGE'|'JOIN'|'LEAVE'|'TICKET'|'MOD_ACTION'|'VOICE'|'COMMAND'} metricType
   * @param {object} [metadata={}]
   * @returns {Promise<boolean>}
   */
  async recordMetric(guildId, metricType, metadata = {}) {
    if (!guildId) return false;

    const date = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    const key = `${guildId}:${date}`;
    let bucket = this.pendingBuckets.get(key);
    if (!bucket) {
      bucket = {
        guildId,
        date,
        messagesCount: 0,
        joinsCount: 0,
        leavesCount: 0,
        ticketsCount: 0,
        modActionsCount: 0,
        activeVoiceUsers: 0,
        commands: {},
      };
      this.pendingBuckets.set(key, bucket);
    }

    if (metricType === 'COMMAND') {
      const cmdName = (metadata.commandName || 'unknown').toLowerCase();
      bucket.commands[cmdName] = (bucket.commands[cmdName] || 0) + 1;
      return true;
    }

    if (metricType === 'VOICE') {
      const count = Number(metadata.activeUsers) || 1;
      if (count > bucket.activeVoiceUsers) bucket.activeVoiceUsers = count;
      return true;
    }

    const fieldMap = {
      MESSAGE: 'messagesCount',
      JOIN: 'joinsCount',
      LEAVE: 'leavesCount',
      TICKET: 'ticketsCount',
      MOD_ACTION: 'modActionsCount',
    };
    const field = fieldMap[metricType];
    if (!field) return false;

    bucket[field] += 1;
    return true;
  }

  /**
   * Flush seluruh metrik yang terkumpul di memori ke Prisma dalam 1 batch efisien
   */
  async flushPendingMetrics() {
    if (this.isFlushing || this.pendingBuckets.size === 0) return;
    this.isFlushing = true;

    const snapshot = Array.from(this.pendingBuckets.values());
    this.pendingBuckets.clear();

    try {
      for (const b of snapshot) {
        try {
          await this.ensureGuild(b.guildId);
          const hasCommands = Object.keys(b.commands).length > 0;
          const existing = (hasCommands || b.activeVoiceUsers > 0)
            ? await prisma.guildDailyMetric.findUnique({
                where: { guildId_date: { guildId: b.guildId, date: b.date } },
              }).catch(() => null)
            : null;

          let mergedCommandsJson;
          if (hasCommands) {
            let cmdMap = {};
            if (existing?.commandsUsageJson) {
              try {
                cmdMap = JSON.parse(existing.commandsUsageJson);
              } catch (_) {}
            }
            for (const [cmd, cnt] of Object.entries(b.commands)) {
              cmdMap[cmd] = (cmdMap[cmd] || 0) + cnt;
            }
            mergedCommandsJson = JSON.stringify(cmdMap);
          }

          const newMaxVoice = b.activeVoiceUsers > 0
            ? Math.max(existing?.activeVoiceUsers || 0, b.activeVoiceUsers)
            : undefined;

          const createData = {
            guildId: b.guildId,
            date: b.date,
            messagesCount: b.messagesCount,
            joinsCount: b.joinsCount,
            leavesCount: b.leavesCount,
            ticketsCount: b.ticketsCount,
            modActionsCount: b.modActionsCount,
            ...(newMaxVoice !== undefined ? { activeVoiceUsers: newMaxVoice } : {}),
            ...(mergedCommandsJson !== undefined ? { commandsUsageJson: mergedCommandsJson } : {}),
          };

          const updateData = {
            ...(b.messagesCount > 0 ? { messagesCount: { increment: b.messagesCount } } : {}),
            ...(b.joinsCount > 0 ? { joinsCount: { increment: b.joinsCount } } : {}),
            ...(b.leavesCount > 0 ? { leavesCount: { increment: b.leavesCount } } : {}),
            ...(b.ticketsCount > 0 ? { ticketsCount: { increment: b.ticketsCount } } : {}),
            ...(b.modActionsCount > 0 ? { modActionsCount: { increment: b.modActionsCount } } : {}),
            ...(newMaxVoice !== undefined ? { activeVoiceUsers: newMaxVoice } : {}),
            ...(mergedCommandsJson !== undefined ? { commandsUsageJson: mergedCommandsJson } : {}),
          };

          await prisma.guildDailyMetric.upsert({
            where: { guildId_date: { guildId: b.guildId, date: b.date } },
            create: createData,
            update: updateData,
          });
        } catch (_) {}
      }
    } finally {
      this.isFlushing = false;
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
