/**
 * Moderation Case & Appeal Manager
 * Mengelola penomoran kasus moderasi terurut per guild (Case #1, Case #2, dst.),
 * riwayat sanksi, dan sistem pengajuan banding (Appeals).
 */

const { prisma } = require('./db/prismaClient');
const BotEmbed = require('./embedBuilder');
const analyticsService = require('./analyticsService');

class ModerationCaseManager {
  /**
   * Mencatat kasus moderasi baru ke dalam database
   * @param {string} guildId
   * @param {Object} data
   * @param {string} data.targetId
   * @param {string} [data.targetTag]
   * @param {string} data.moderatorId
   * @param {string} [data.moderatorTag]
   * @param {string} data.action - WARN, KICK, BAN, TIMEOUT, UNTIMEOUT, UNBAN
   * @param {string} [data.reason='Tidak ada alasan yang diberikan']
   * @param {number} [data.durationMs]
   * @returns {Promise<import('@prisma/client').ModerationCase>}
   */
  async createCase(guildId, data) {
    if (!guildId) throw new Error('[ModerationCase] guildId is required');

    // 1. Pastikan Guild terdaftar
    await prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId }
    });

    // 2. Hitung nomor kasus berikutnya untuk guild ini (Sequential Case Number)
    const lastCase = await prisma.moderationCase.findFirst({
      where: { guildId: guildId },
      orderBy: { caseNumber: 'desc' },
      select: { caseNumber: true }
    });

    const nextCaseNumber = (lastCase?.caseNumber || 0) + 1;

    // 3. Simpan kasus ke database
    const modCase = await prisma.moderationCase.create({
      data: {
        guildId: guildId,
        caseNumber: nextCaseNumber,
        targetId: data.targetId,
        targetTag: data.targetTag || null,
        moderatorId: data.moderatorId,
        moderatorTag: data.moderatorTag || null,
        action: data.action.toUpperCase(),
        reason: data.reason || 'Tidak ada alasan yang diberikan',
        durationMs: data.durationMs || null,
        status: 'ACTIVE'
      }
    });

    // Catat ke metrik analitik guild
    analyticsService.recordMetric(guildId, 'MOD_ACTION').catch(() => {});

    // 4. Catat ke tabel Audit Log
    try {
      await prisma.auditLogEntry.create({
        data: {
          guildId: guildId,
          actorId: data.moderatorId,
          action: `MOD_${data.action.toUpperCase()}`,
          targetId: data.targetId,
          detailsJson: JSON.stringify({
            caseNumber: nextCaseNumber,
            reason: modCase.reason,
            durationMs: data.durationMs
          })
        }
      });
    } catch (auditErr) {
      console.warn('[ModerationCase] Gagal mencatat audit log:', auditErr.message);
    }

    // 5. Terbitkan event ke Event Bus
    try {
      const eventBus = require('./integrations/eventBus');
      eventBus.emitDomainEvent('MODERATION_ACTION', {
        guildId,
        caseNumber: nextCaseNumber,
        action: modCase.action,
        targetId: modCase.targetId,
        targetTag: modCase.targetTag,
        moderatorId: modCase.moderatorId,
        moderatorTag: modCase.moderatorTag,
        reason: modCase.reason,
        durationMs: data.durationMs || null
      });
    } catch (_) {}

    return modCase;
  }

  /**
   * Mengambil kasus berdasarkan nomor kasus di guild tertentu
   * @param {string} guildId
   * @param {number} caseNumber
   */
  async getCase(guildId, caseNumber) {
    return prisma.moderationCase.findUnique({
      where: {
        guildId_caseNumber: {
          guildId: guildId,
          caseNumber: parseInt(caseNumber, 10)
        }
      }
    });
  }

  /**
   * Mengambil riwayat kasus seorang pengguna di guild
   * @param {string} guildId
   * @param {string} targetId
   * @param {number} [limit=10]
   */
  async getUserCases(guildId, targetId, limit = 10) {
    return prisma.moderationCase.findMany({
      where: {
        guildId: guildId,
        targetId: targetId
      },
      orderBy: { caseNumber: 'desc' },
      take: limit
    });
  }

  /**
   * Memperbarui alasan sanksi pada kasus yang sudah ada
   * @param {string} guildId
   * @param {number} caseNumber
   * @param {string} newReason
   * @param {string} editorId
   */
  async updateCaseReason(guildId, caseNumber, newReason, editorId) {
    const updated = await prisma.moderationCase.update({
      where: {
        guildId_caseNumber: {
          guildId: guildId,
          caseNumber: parseInt(caseNumber, 10)
        }
      },
      data: {
        reason: newReason
      }
    });

    await prisma.auditLogEntry.create({
      data: {
        guildId: guildId,
        actorId: editorId,
        action: 'MOD_CASE_UPDATE_REASON',
        targetId: updated.targetId,
        detailsJson: JSON.stringify({ caseNumber, newReason })
      }
    });

    return updated;
  }

  /**
   * Mengajukan banding (Appeal) untuk suatu kasus hukuman
   * @param {string} guildId
   * @param {number} caseNumber
   * @param {string} applicantId
   * @param {string} appealReason
   */
  async submitAppeal(guildId, caseNumber, applicantId, appealReason) {
    const modCase = await this.getCase(guildId, caseNumber);
    if (!modCase) {
      throw new Error(`Kasus #${caseNumber} tidak ditemukan.`);
    }

    if (modCase.targetId !== applicantId) {
      throw new Error('Anda hanya dapat mengajukan banding untuk kasus yang ditujukan kepada akun Anda.');
    }

    if (modCase.status === 'REVOKED') {
      throw new Error('Kasus ini sudah dicabut sebelumnya.');
    }

    return prisma.moderationCase.update({
      where: {
        guildId_caseNumber: {
          guildId: guildId,
          caseNumber: parseInt(caseNumber, 10)
        }
      },
      data: {
        status: 'APPEALED',
        appealReason: appealReason
      }
    });
  }

  /**
   * Menyelesaikan pengajuan banding (Terima atau Tolak)
   * @param {string} guildId
   * @param {number} caseNumber
   * @param {string} moderatorId
   * @param {boolean} accepted
   */
  async resolveAppeal(guildId, caseNumber, moderatorId, accepted) {
    const newStatus = accepted ? 'REVOKED' : 'ACTIVE';
    const updated = await prisma.moderationCase.update({
      where: {
        guildId_caseNumber: {
          guildId: guildId,
          caseNumber: parseInt(caseNumber, 10)
        }
      },
      data: {
        status: newStatus
      }
    });

    await prisma.auditLogEntry.create({
      data: {
        guildId: guildId,
        actorId: moderatorId,
        action: accepted ? 'MOD_APPEAL_ACCEPTED' : 'MOD_APPEAL_REJECTED',
        targetId: updated.targetId,
        detailsJson: JSON.stringify({ caseNumber, result: newStatus })
      }
    });

    return updated;
  }

  /**
   * Memberikan peringatan baru kepada member dan mencatatnya ke Database (Warning + ModerationCase + AuditLog)
   * @param {string} guildId
   * @param {Object} data
   * @param {string} data.targetId
   * @param {string} [data.targetTag]
   * @param {string} data.moderatorId
   * @param {string} [data.moderatorTag]
   * @param {string} data.reason
   */
  async addWarning(guildId, data) {
    if (!guildId) throw new Error('[ModerationCase] guildId is required');

    // 1. Pastikan Guild terdaftar
    await prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId }
    });

    // 2. Buat entri di tabel Warning Prisma
    const warning = await prisma.warning.create({
      data: {
        guildId,
        userId: data.targetId,
        moderatorId: data.moderatorId,
        reason: data.reason || 'Tidak ada alasan yang diberikan',
        active: true
      }
    });

    // 3. Catat Kasus Moderasi Berurutan (Sequential Case Number)
    const modCase = await this.createCase(guildId, {
      targetId: data.targetId,
      targetTag: data.targetTag,
      moderatorId: data.moderatorId,
      moderatorTag: data.moderatorTag,
      action: 'WARN',
      reason: data.reason || 'Tidak ada alasan yang diberikan'
    });

    // 4. Sinkronkan dengan file JSON storage lokal untuk kompatibilitas penuh
    try {
      const { addWarning: jsonAddWarning } = require('../config/database.js');
      jsonAddWarning(guildId, data.targetId, {
        id: warning.id,
        moderatorId: data.moderatorId,
        moderatorTag: data.moderatorTag,
        reason: data.reason
      });
    } catch (_) {}

    return { warning, modCase };
  }

  /**
   * Mengambil semua peringatan aktif seorang member di guild
   * @param {string} guildId
   * @param {string} targetId
   */
  async getWarnings(guildId, targetId) {
    return prisma.warning.findMany({
      where: {
        guildId,
        userId: targetId,
        active: true
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  /**
   * Menghapus atau menonaktifkan peringatan tertentu
   * @param {string} guildId
   * @param {string} targetId
   * @param {string} warningId
   * @param {string} moderatorId
   */
  async removeWarning(guildId, targetId, warningId, moderatorId) {
    const existing = await prisma.warning.findFirst({
      where: {
        id: warningId,
        guildId,
        userId: targetId
      }
    });

    if (!existing) return false;

    await prisma.warning.update({
      where: { id: warningId },
      data: { active: false }
    });

    // Catat ke Audit Log
    try {
      await prisma.auditLogEntry.create({
        data: {
          guildId,
          actorId: moderatorId,
          action: 'MOD_WARN_REMOVE',
          targetId,
          detailsJson: JSON.stringify({ warningId })
        }
      });
    } catch (_) {}

    // Sinkronkan ke JSON storage
    try {
      const { removeWarning: jsonRemoveWarning } = require('../config/database.js');
      jsonRemoveWarning(guildId, targetId, warningId);
    } catch (_) {}

    return true;
  }

  /**
   * Membersihkan seluruh peringatan aktif seorang member di guild
   * @param {string} guildId
   * @param {string} targetId
   * @param {string} moderatorId
   * @param {string} [reason='Pembersihan riwayat oleh moderator']
   */
  async clearWarnings(guildId, targetId, moderatorId, reason = 'Pembersihan riwayat oleh moderator') {
    const updated = await prisma.warning.updateMany({
      where: {
        guildId,
        userId: targetId,
        active: true
      },
      data: { active: false }
    });

    // Catat ke Audit Log
    try {
      await prisma.auditLogEntry.create({
        data: {
          guildId,
          actorId: moderatorId,
          action: 'MOD_WARN_CLEAR',
          targetId,
          detailsJson: JSON.stringify({ clearedCount: updated.count, reason })
        }
      });
    } catch (_) {}

    return updated.count;
  }

  /**
   * Mencatat tindakan Purge / Bulk Message Delete ke Audit Log & Event Bus
   */
  async recordPurge(guildId, { channelId, moderatorId, moderatorTag, count, filter, reason }) {
    await prisma.auditLogEntry.create({
      data: {
        guildId,
        actorId: moderatorId,
        action: 'MOD_PURGE_MESSAGES',
        detailsJson: JSON.stringify({
          channelId,
          moderatorTag,
          count,
          filter: filter || 'all',
          reason: reason || 'Pembersihan pesan massal'
        })
      }
    });

    try {
      const eventBus = require('./integrations/eventBus');
      eventBus.emitDomainEvent('MODERATION_ACTION', {
        guildId,
        action: 'PURGE',
        channelId,
        moderatorId,
        moderatorTag,
        count,
        filter: filter || 'all',
        reason
      });
    } catch (_) {}
  }

  /**
   * Konfigurasi saluran Log Moderasi per Guild
   */
  async setModLogChannel(guildId, channelId, actorId) {
    await prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId }
    });

    await prisma.guildSettings.upsert({
      where: { guildId },
      update: { logChannel: channelId },
      create: { guildId, logChannel: channelId }
    });

    const { updateServerConfig } = require('../config/database.js');
    updateServerConfig(guildId, { logModChannel: channelId, logChannel: channelId });

    await prisma.auditLogEntry.create({
      data: {
        guildId,
        actorId,
        action: 'CONFIG_MODLOG_UPDATE',
        detailsJson: JSON.stringify({ channelId })
      }
    });
  }

  /**
   * Konfigurasi Peran Staf Moderator per Guild
   */
  async setModRole(guildId, roleId, actorId) {
    await prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId }
    });

    const { updateServerConfig } = require('../config/database.js');
    updateServerConfig(guildId, { modRole: roleId });

    await prisma.auditLogEntry.create({
      data: {
        guildId,
        actorId,
        action: 'CONFIG_MODROLE_UPDATE',
        detailsJson: JSON.stringify({ roleId })
      }
    });
  }

  /**
   * Mengambil konfigurasi moderasi server saat ini
   */
  async getModerationConfig(guildId) {
    const { getServerConfig } = require('../config/database.js');
    const cfg = getServerConfig(guildId);
    return {
      logModChannel: cfg.logModChannel || cfg.logChannel || null,
      modRole: cfg.modRole || null,
      adminRole: cfg.adminRole || null,
      antiSpam: cfg.antiSpam,
      antiInvite: cfg.antiInvite,
      antiRaid: cfg.antiRaid,
      antiNukeEnabled: cfg.antiNukeEnabled
    };
  }
}

const moderationCaseManager = new ModerationCaseManager();
module.exports = moderationCaseManager;
