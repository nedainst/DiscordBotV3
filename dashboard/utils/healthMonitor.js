/**
 * Silhouette Discord Bot - Bot Health Monitor
 * 
 * Memantau metrik kesehatan runtime bot, latensi database, penggunaan memori,
 * error rate per menit, ring-buffer pelacakan error, dan pengiriman notifikasi/peringatan darurat ke admin.
 */

const os = require('os');
const { EmbedBuilder } = require('discord.js');
const { prisma } = require('./db/prismaClient.js');

class HealthMonitor {
  constructor(maxErrors = 50) {
    this.maxErrors = maxErrors;
    this.errors = [];
    this.errorTimestamps = [];
    this.lastAlertTimes = new Map(); // guildId -> timestamp
  }

  /**
   * Catat error ke ring-buffer terstruktur
   * @param {string} source - Nama modul / fungsi penyebab error
   * @param {Error|string} error - Objek error atau pesan
   * @param {object} [metadata={}] - Data konteks tambahan (bebas dari secret)
   */
  recordError(source, error, metadata = {}) {
    const now = Date.now();
    const errMsg = error?.message || String(error);
    const stack = error?.stack ? error.stack.split('\n').slice(0, 4).join('\n') : null;

    const entry = {
      id: `err_${now}_${Math.random().toString(36).substring(2, 7)}`,
      timestamp: now,
      iso: new Date(now).toISOString(),
      source: source || 'UNKNOWN',
      message: errMsg,
      stack,
      metadata,
    };

    this.errors.unshift(entry);
    if (this.errors.length > this.maxErrors) {
      this.errors.pop();
    }

    this.errorTimestamps.push(now);
    // Bersihkan timestamp yang lebih lama dari 60 detik
    const oneMinAgo = now - 60000;
    this.errorTimestamps = this.errorTimestamps.filter((ts) => ts > oneMinAgo);

    return entry;
  }

  /**
   * Hitung error rate per menit saat ini (sliding window 60 detik)
   * @returns {number}
   */
  getErrorRatePerMinute() {
    const oneMinAgo = Date.now() - 60000;
    this.errorTimestamps = this.errorTimestamps.filter((ts) => ts > oneMinAgo);
    return this.errorTimestamps.length;
  }

  /**
   * Ambil daftar error terbaru dari ring-buffer
   * @param {number} [limit=10]
   * @returns {Array<object>}
   */
  getRecentErrors(limit = 10) {
    return this.errors.slice(0, limit);
  }

  /**
   * Periksa latensi dan konektivitas basis data SQLite Prisma
   * @returns {Promise<{ status: string, latencyMs: number, healthy: boolean, error?: string }>}
   */
  async checkDatabaseLatency() {
    const start = Date.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      const latencyMs = Date.now() - start;
      return {
        status: 'CONNECTED',
        latencyMs,
        healthy: true,
      };
    } catch (err) {
      this.recordError('DatabaseHealthCheck', err);
      return {
        status: 'DISCONNECTED',
        latencyMs: -1,
        healthy: false,
        error: err.message,
      };
    }
  }

  /**
   * Dapatkan ringkasan status kesehatan menyeluruh bot
   * @param {object} [client=null] - Discord.js Client instance
   * @returns {Promise<object>}
   */
  async getHealthStatus(client = null) {
    const dbStatus = await this.checkDatabaseLatency();
    const mem = process.memoryUsage();
    const errorRate = this.getErrorRatePerMinute();

    const memFormatted = {
      rssMb: Number((mem.rss / 1024 / 1024).toFixed(2)),
      heapUsedMb: Number((mem.heapUsed / 1024 / 1024).toFixed(2)),
      heapTotalMb: Number((mem.heapTotal / 1024 / 1024).toFixed(2)),
      externalMb: Number((mem.external / 1024 / 1024).toFixed(2)),
    };

    const uptimeSec = Math.floor(process.uptime());
    const gatewayPing = client?.ws?.ping ?? -1;
    const isBotReady = client ? Boolean(client.isReady?.()) : false;

    // Evaluasi status keseluruhan
    let overallStatus = 'HEALTHY';
    if (!dbStatus.healthy) {
      overallStatus = 'CRITICAL';
    } else if (errorRate >= 10 || (gatewayPing > 1000 && gatewayPing !== -1)) {
      overallStatus = 'DEGRADED';
    } else if (errorRate >= 3 || gatewayPing > 400) {
      overallStatus = 'WARNING';
    }

    return {
      status: overallStatus,
      uptimeSeconds: uptimeSec,
      uptimeHuman: this.formatUptime(uptimeSec),
      timestamp: new Date().toISOString(),
      system: {
        platform: process.platform,
        nodeVersion: process.version,
        cpuCores: os.cpus().length,
        freeMemMb: Number((os.freemem() / 1024 / 1024).toFixed(2)),
        totalMemMb: Number((os.totalmem() / 1024 / 1024).toFixed(2)),
      },
      memory: memFormatted,
      database: dbStatus,
      discordGateway: {
        ready: isBotReady,
        pingMs: gatewayPing,
        guildsCount: client?.guilds?.cache?.size ?? 0,
        usersCount: client?.users?.cache?.size ?? 0,
      },
      errorTracking: {
        errorRatePerMinute: errorRate,
        totalErrorsRecorded: this.errors.length,
        recentErrors: this.getRecentErrors(5),
      },
      modules: {
        leveling: true,
        community: true,
        tickets: true,
        economy: true,
        automation: true,
        integrations: true,
        tempVoice: true,
        analytics: true,
        backup: true,
      },
    };
  }

  /**
   * Format detik uptime menjadi format yang mudah dibaca
   * @param {number} seconds
   * @returns {string}
   */
  formatUptime(seconds) {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    const parts = [];
    if (d > 0) parts.push(`${d}h`);
    if (h > 0) parts.push(`${h}j`);
    if (m > 0) parts.push(`${m}m`);
    parts.push(`${s}d`);
    return parts.join(' ');
  }

  /**
   * Kirim peringatan gangguan sistem ke admin server (Throttled per 5 menit)
   * @param {object} client - Discord client
   * @param {string} guildId - Snowflake guild
   * @param {object} alertData - { title, description, severity: 'WARNING'|'CRITICAL' }
   */
  async dispatchAdminAlert(client, guildId, alertData) {
    if (!client || !guildId) return false;

    // Rate-limiting alert: maksimal 1 alert per 5 menit per guild
    const now = Date.now();
    const lastAlert = this.lastAlertTimes.get(guildId) || 0;
    if (now - lastAlert < 300000) {
      return false; // Throttled
    }

    try {
      const settings = await prisma.guildSettings.findUnique({ where: { guildId } });
      if (!settings?.logChannel) return false;

      const channel = await client.channels.fetch(settings.logChannel).catch(() => null);
      if (!channel || !channel.isTextBased()) return false;

      const isCritical = alertData.severity === 'CRITICAL';
      const embed = new EmbedBuilder()
        .setColor(isCritical ? '#ED4245' : '#FEE75C')
        .setTitle(`⚠️ [SYSTEM ALERT] ${alertData.title || 'Pemberitahuan Kesehatan Layanan'}`)
        .setDescription(alertData.description || 'Terdeteksi anomali pada status bot.')
        .addFields(
          { name: 'Tingkat Bahaya', value: `\`${alertData.severity || 'WARNING'}\``, inline: true },
          { name: 'Waktu Kejadian', value: `<t:${Math.floor(now / 1000)}:R>`, inline: true }
        )
        .setFooter({ text: 'Silhouette Bot • Automated Health Monitor' })
        .setTimestamp();

      await channel.send({ embeds: [embed] });
      this.lastAlertTimes.set(guildId, now);
      return true;
    } catch (err) {
      this.recordError('dispatchAdminAlert', err);
      return false;
    }
  }
}

const healthMonitor = new HealthMonitor();
module.exports = healthMonitor;
