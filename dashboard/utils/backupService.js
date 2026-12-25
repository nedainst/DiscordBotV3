/**
 * Silhouette Discord Bot - Server Configuration Backup & Restore Service
 * 
 * Mengelola pembuatan cadangan konfigurasi server, validasi integritas (SHA-256),
 * proteksi kebocoran kredensial/secrets, dan pemulihan (restore) modular aman.
 * Setiap aksi dicatat ke tabel AuditLogEntry untuk audit trail penuh.
 */

const crypto = require('crypto');
const { prisma } = require('./db/prismaClient.js');

// Pola kunci sensitif yang DILARANG KERAS berada dalam file cadangan
const FORBIDDEN_SECRET_KEYS = [
  'token',
  'password',
  'secret',
  'clientsecret',
  'apikey',
  'session',
  'cookie',
  'authorization',
  'privatekey',
];

class BackupService {
  /**
   * Pindai objek secara rekursif untuk memastikan tidak ada kunci rahasia/token
   * @param {any} obj
   * @param {string} [currentPath='']
   * @returns {string[]} Daftar error jika ditemukan kunci sensitif
   */
  scanForSecrets(obj, currentPath = '') {
    const violations = [];
    if (!obj || typeof obj !== 'object') return violations;

    for (const [key, val] of Object.entries(obj)) {
      const lowerKey = key.toLowerCase();
      const pathKey = currentPath ? `${currentPath}.${key}` : key;

      for (const secretPattern of FORBIDDEN_SECRET_KEYS) {
        if (lowerKey.includes(secretPattern)) {
          violations.push(`Terdeteksi potensi kunci sensitif pada properti: "${pathKey}"`);
        }
      }

      if (val && typeof val === 'object') {
        violations.push(...this.scanForSecrets(val, pathKey));
      }
    }
    return violations;
  }

  /**
   * Buat cadangan konfigurasi server terenkapsulasi
   * @param {string} guildId - Snowflake guild
   * @param {string} [actorId='System'] - ID user atau bot yang mengekspor
   * @returns {Promise<object>}
   */
  async createBackup(guildId, actorId = 'System') {
    if (!guildId) throw new Error('Guild ID diperlukan untuk membuat cadangan.');

    // Ambil seluruh konfigurasi deklaratif guild
    const [
      settings,
      modules,
      autoResponses,
      customCommands,
      faqItems,
      craftingRecipes,
      automationRules,
      shopItems,
    ] = await Promise.all([
      prisma.guildSettings.findUnique({ where: { guildId } }).catch(() => null),
      prisma.guildModule.findMany({ where: { guildId } }).catch(() => []),
      prisma.autoResponse.findMany({ where: { guildId } }).catch(() => []),
      prisma.customCommand.findMany({ where: { guildId } }).catch(() => []),
      prisma.faqItem.findMany({ where: { guildId } }).catch(() => []),
      prisma.craftingRecipe.findMany({ where: { guildId } }).catch(() => []),
      prisma.automationRule.findMany({ where: { guildId } }).catch(() => []),
      prisma.shopItem.findMany({ where: { guildId } }).catch(() => []),
    ]);

    // Bersihkan field sensitif atau internal database ID dari settings jika ada
    const sanitizedSettings = settings ? {
      configJson: settings.configJson,
      logChannel: settings.logChannel,
      verifyChannel: settings.verifyChannel,
      verifyRole: settings.verifyRole,
      ticketCategory: settings.ticketCategory,
      ticketStaffRole: settings.ticketStaffRole,
      levelRolesJson: settings.levelRolesJson,
      xpMultiplier: settings.xpMultiplier,
    } : null;

    const dataPayload = {
      settings: sanitizedSettings,
      modules: modules.map((m) => ({ name: m.name, enabled: m.enabled, settingsJson: m.settingsJson })),
      autoResponses: autoResponses.map((a) => ({
        triggerPattern: a.triggerPattern,
        isWildcard: a.isWildcard,
        responseText: a.responseText,
        responseEmbedJson: a.responseEmbedJson,
        cooldownSeconds: a.cooldownSeconds,
        enabled: a.enabled,
      })),
      customCommands: customCommands.map((c) => ({
        name: c.name,
        description: c.description,
        responseText: c.responseText,
        allowedRolesJson: c.allowedRolesJson,
        enabled: c.enabled,
      })),
      faqItems: faqItems.map((f) => ({
        question: f.question,
        answer: f.answer,
        category: f.category,
        sortOrder: f.sortOrder,
      })),
      craftingRecipes: craftingRecipes.map((cr) => ({
        resultItem: cr.resultItem,
        resultCount: cr.resultCount,
        requiredItemsJson: cr.requiredItemsJson,
        costKoin: cr.costKoin.toString(),
        active: cr.active,
      })),
      automationRules: automationRules.map((ar) => ({
        name: ar.name,
        description: ar.description,
        triggerType: ar.triggerType,
        conditionsJson: ar.conditionsJson,
        actionsJson: ar.actionsJson,
        enabled: ar.enabled,
        maxExecutionsPerDay: ar.maxExecutionsPerDay,
      })),
      shopItems: shopItems.map((s) => ({
        name: s.name,
        description: s.description,
        price: s.price.toString(),
        roleRewardId: s.roleRewardId,
        stock: s.stock,
        active: s.active,
      })),
    };

    // Pindai agar cadangan dijamin bebas dari token atau secrets
    const secretLeaks = this.scanForSecrets(dataPayload);
    if (secretLeaks.length > 0) {
      throw new Error(`Gagal membuat cadangan: ${secretLeaks.join(', ')}`);
    }

    const dataCanonical = JSON.stringify(dataPayload);
    const checksum = crypto.createHash('sha256').update(dataCanonical).digest('hex');

    const backupArchive = {
      metadata: {
        format: 'SILHOUETTE_CONFIG_BACKUP',
        version: '2.0.0',
        guildId,
        exportedAt: new Date().toISOString(),
        exportedBy: actorId,
        checksum,
      },
      data: dataPayload,
    };

    // Catat ke AuditLogEntry
    try {
      await prisma.auditLogEntry.create({
        data: {
          guildId,
          actorId,
          action: 'BACKUP_EXPORT',
          detailsJson: JSON.stringify({
            checksum,
            modulesCount: modules.length,
            autoResponsesCount: autoResponses.length,
            rulesCount: automationRules.length,
            faqCount: faqItems.length,
          }),
        },
      });
    } catch (auditErr) {
      console.warn('[BackupService] Gagal mencatat audit log BACKUP_EXPORT:', auditErr.message);
    }

    return backupArchive;
  }

  /**
   * Validasi integritas berkas cadangan sebelum dilakukan restorasi (Pre-restore check)
   * @param {object} backupArchive
   * @param {string} targetGuildId
   * @returns {{ valid: boolean, errors: string[], summary: object }}
   */
  validateBackup(backupArchive, targetGuildId) {
    const errors = [];

    if (!backupArchive || typeof backupArchive !== 'object') {
      return { valid: false, errors: ['Format file cadangan tidak valid (bukan JSON objek).'], summary: {} };
    }

    const { metadata, data } = backupArchive;

    if (!metadata || !metadata.checksum || !metadata.format) {
      errors.push('Metadata cadangan tidak lengkap atau rusak.');
    }

    if (metadata?.format !== 'SILHOUETTE_CONFIG_BACKUP' && metadata?.format !== 'SENTINEL_CONFIG_BACKUP') {
      errors.push(`Format arsip tidak didukung: "${metadata?.format}".`);
    }

    if (!data || typeof data !== 'object') {
      errors.push('Bagian payload data konfigurasi tidak ditemukan.');
    }

    // Verifikasi Checksum SHA-256
    if (metadata && data) {
      const calculatedChecksum = crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
      if (calculatedChecksum !== metadata.checksum) {
        errors.push('Integritas data rusak: Checksum SHA-256 tidak cocok dengan konten data.');
      }
    }

    // Validasi isolasi guild jika berbeda
    if (metadata?.guildId && metadata.guildId !== targetGuildId) {
      // Catatan: Boleh migrasi konfigurasi lintas guild jika administrator menginginkannya, tapi catat peringatan
    }

    // Pindai kebocoran token/secret pada data yang akan di-restore
    const secretViolations = this.scanForSecrets(data);
    if (secretViolations.length > 0) {
      errors.push(...secretViolations);
    }

    const summary = {
      exportedAt: metadata?.exportedAt || 'Tidak diketahui',
      sourceGuildId: metadata?.guildId || 'Tidak diketahui',
      hasSettings: Boolean(data?.settings),
      modulesCount: Array.isArray(data?.modules) ? data.modules.length : 0,
      autoResponsesCount: Array.isArray(data?.autoResponses) ? data.autoResponses.length : 0,
      customCommandsCount: Array.isArray(data?.customCommands) ? data.customCommands.length : 0,
      faqItemsCount: Array.isArray(data?.faqItems) ? data.faqItems.length : 0,
      craftingRecipesCount: Array.isArray(data?.craftingRecipes) ? data.craftingRecipes.length : 0,
      automationRulesCount: Array.isArray(data?.automationRules) ? data.automationRules.length : 0,
      shopItemsCount: Array.isArray(data?.shopItems) ? data.shopItems.length : 0,
    };

    return {
      valid: errors.length === 0,
      errors,
      summary,
    };
  }

  /**
   * Pulihkan (Restore) konfigurasi server dari berkas cadangan yang tervalidasi
   * @param {string} guildId - Snowflake guild tujuan
   * @param {object} backupArchive - Objek cadangan yang diekspor
   * @param {string} [actorId='System'] - ID administrator yang menjalankan pemulihan
   * @param {string} [ipAddress=null] - Alamat IP (jika dijalankan via dashboard)
   * @returns {Promise<object>}
   */
  async restoreBackup(guildId, backupArchive, actorId = 'System', ipAddress = null) {
    if (!guildId) throw new Error('Guild ID tujuan wajib diisi.');

    // 1. Jalankan pra-validasi integritas & keamanan
    const validation = this.validateBackup(backupArchive, guildId);
    if (!validation.valid) {
      throw new Error(`Validasi cadangan gagal:\n- ${validation.errors.join('\n- ')}`);
    }

    const { data, metadata } = backupArchive;

    // Pastikan guild ada di tabel
    await prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    });

    const restoredCounts = {
      modules: 0,
      autoResponses: 0,
      customCommands: 0,
      faqItems: 0,
      craftingRecipes: 0,
      automationRules: 0,
      shopItems: 0,
    };

    // 2. Pulihkan GuildSettings
    if (data.settings) {
      await prisma.guildSettings.upsert({
        where: { guildId },
        update: {
          configJson: data.settings.configJson || '{}',
          logChannel: data.settings.logChannel || null,
          verifyChannel: data.settings.verifyChannel || null,
          verifyRole: data.settings.verifyRole || null,
          ticketCategory: data.settings.ticketCategory || null,
          ticketStaffRole: data.settings.ticketStaffRole || null,
          levelRolesJson: data.settings.levelRolesJson || '{}',
          xpMultiplier: data.settings.xpMultiplier ?? 1.0,
        },
        create: {
          guildId,
          configJson: data.settings.configJson || '{}',
          logChannel: data.settings.logChannel || null,
          verifyChannel: data.settings.verifyChannel || null,
          verifyRole: data.settings.verifyRole || null,
          ticketCategory: data.settings.ticketCategory || null,
          ticketStaffRole: data.settings.ticketStaffRole || null,
          levelRolesJson: data.settings.levelRolesJson || '{}',
          xpMultiplier: data.settings.xpMultiplier ?? 1.0,
        },
      });
    }

    // 3. Pulihkan Modul
    if (Array.isArray(data.modules)) {
      for (const m of data.modules) {
        if (!m.name) continue;
        await prisma.guildModule.upsert({
          where: { guildId_name: { guildId, name: m.name } },
          update: { enabled: Boolean(m.enabled), settingsJson: m.settingsJson || '{}' },
          create: { guildId, name: m.name, enabled: Boolean(m.enabled), settingsJson: m.settingsJson || '{}' },
        });
        restoredCounts.modules++;
      }
    }

    // 4. Pulihkan Auto Responses
    if (Array.isArray(data.autoResponses)) {
      // Hapus yang lama agar sinkron
      await prisma.autoResponse.deleteMany({ where: { guildId } }).catch(() => {});
      for (const ar of data.autoResponses) {
        if (!ar.triggerPattern || !ar.responseText) continue;
        await prisma.autoResponse.create({
          data: {
            guildId,
            triggerPattern: ar.triggerPattern,
            isWildcard: Boolean(ar.isWildcard),
            responseText: ar.responseText,
            responseEmbedJson: ar.responseEmbedJson || null,
            cooldownSeconds: ar.cooldownSeconds || 5,
            enabled: ar.enabled !== false,
          },
        });
        restoredCounts.autoResponses++;
      }
    }

    // 5. Pulihkan Custom Commands
    if (Array.isArray(data.customCommands)) {
      await prisma.customCommand.deleteMany({ where: { guildId } }).catch(() => {});
      for (const cc of data.customCommands) {
        if (!cc.name || !cc.responseText) continue;
        await prisma.customCommand.create({
          data: {
            guildId,
            name: cc.name.toLowerCase(),
            description: cc.description || 'Perintah kustom komunitas',
            responseText: cc.responseText,
            allowedRolesJson: cc.allowedRolesJson || '[]',
            enabled: cc.enabled !== false,
          },
        });
        restoredCounts.customCommands++;
      }
    }

    // 6. Pulihkan FAQ Items
    if (Array.isArray(data.faqItems)) {
      await prisma.faqItem.deleteMany({ where: { guildId } }).catch(() => {});
      for (const fi of data.faqItems) {
        if (!fi.question || !fi.answer) continue;
        await prisma.faqItem.create({
          data: {
            guildId,
            question: fi.question,
            answer: fi.answer,
            category: fi.category || 'Umum',
            sortOrder: Number(fi.sortOrder) || 0,
          },
        });
        restoredCounts.faqItems++;
      }
    }

    // 7. Pulihkan Crafting Recipes
    if (Array.isArray(data.craftingRecipes)) {
      await prisma.craftingRecipe.deleteMany({ where: { guildId } }).catch(() => {});
      for (const cr of data.craftingRecipes) {
        if (!cr.resultItem) continue;
        await prisma.craftingRecipe.create({
          data: {
            guildId,
            resultItem: cr.resultItem,
            resultCount: Number(cr.resultCount) || 1,
            requiredItemsJson: cr.requiredItemsJson || '[]',
            costKoin: BigInt(cr.costKoin || '0'),
            active: cr.active !== false,
          },
        });
        restoredCounts.craftingRecipes++;
      }
    }

    // 8. Pulihkan Automation Rules
    if (Array.isArray(data.automationRules)) {
      await prisma.automationRule.deleteMany({ where: { guildId } }).catch(() => {});
      for (const rule of data.automationRules) {
        if (!rule.name || !rule.triggerType) continue;
        await prisma.automationRule.create({
          data: {
            guildId,
            name: rule.name,
            description: rule.description || null,
            triggerType: rule.triggerType,
            conditionsJson: rule.conditionsJson || '[]',
            actionsJson: rule.actionsJson || '[]',
            enabled: rule.enabled !== false,
            maxExecutionsPerDay: Number(rule.maxExecutionsPerDay) || 1000,
          },
        });
        restoredCounts.automationRules++;
      }
    }

    // 9. Pulihkan Shop Items
    if (Array.isArray(data.shopItems)) {
      for (const item of data.shopItems) {
        if (!item.name) continue;
        await prisma.shopItem.upsert({
          where: { guildId_name: { guildId, name: item.name } },
          update: {
            description: item.description || null,
            price: BigInt(item.price || '0'),
            roleRewardId: item.roleRewardId || null,
            stock: item.stock ?? -1,
            active: item.active !== false,
          },
          create: {
            guildId,
            name: item.name,
            description: item.description || null,
            price: BigInt(item.price || '0'),
            roleRewardId: item.roleRewardId || null,
            stock: item.stock ?? -1,
            active: item.active !== false,
          },
        });
        restoredCounts.shopItems++;
      }
    }

    // 10. Catat ke AuditLogEntry
    try {
      await prisma.auditLogEntry.create({
        data: {
          guildId,
          actorId,
          action: 'BACKUP_RESTORE',
          detailsJson: JSON.stringify({
            checksum: metadata.checksum,
            sourceGuildId: metadata.guildId,
            exportedAt: metadata.exportedAt,
            restoredCounts,
            restoredAt: new Date().toISOString(),
          }),
          ipAddress: ipAddress || null,
        },
      });
    } catch (auditErr) {
      console.warn('[BackupService] Gagal mencatat audit log BACKUP_RESTORE:', auditErr.message);
    }

    return {
      success: true,
      restoredAt: new Date().toISOString(),
      sourceChecksum: metadata.checksum,
      restoredCounts,
    };
  }
}

const backupService = new BackupService();
module.exports = backupService;
