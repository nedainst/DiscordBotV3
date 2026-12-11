/**
 * Central Module Manager
 * Mengatur registrasi modul, cache status per guild, resolusi dependensi eksplisit,
 * validasi izin eksekusi command, dan pelaporan status kesehatan modul.
 */

const { prisma } = require('../utils/db/prismaClient');
const BaseModule = require('./baseModule');

class ModuleManager {
  constructor() {
    /** @type {Map<string, BaseModule>} */
    this.modules = new Map();

    /** @type {Map<string, string>} Mapping commandName -> moduleName */
    this.commandToModule = new Map();

    /** @type {Map<string, Map<string, boolean>>} guildId -> (moduleName -> isEnabled) */
    this.guildCache = new Map();

    this.isInitialized = false;
  }

  /**
   * Mendaftarkan modul ke dalam bot
   * @param {BaseModule} moduleInstance
   */
  registerModule(moduleInstance) {
    if (!(moduleInstance instanceof BaseModule)) {
      throw new Error(`[ModuleManager] ${moduleInstance?.name || 'Unknown'} harus turunan dari BaseModule`);
    }

    this.modules.set(moduleInstance.name, moduleInstance);

    // Daftarkan pemetaan command ke modul
    for (const cmd of moduleInstance.commands) {
      this.commandToModule.set(cmd.toLowerCase(), moduleInstance.name);
    }

    console.log(
      `[ModuleManager] 📦 Modul '${moduleInstance.displayName}' (${moduleInstance.name} v${moduleInstance.version}) terdaftar.`
    );
  }

  /**
   * Inisialisasi awal ModuleManager
   * @param {import('discord.js').Client} client
   */
  async init(client) {
    if (this.isInitialized) return;

    this._registerDefaultModules();

    // Panggil onLoad untuk semua modul
    for (const mod of this.modules.values()) {
      try {
        await mod.onLoad(client);
      } catch (err) {
        console.error(`[ModuleManager] Gagal inisialisasi onLoad modul '${mod.name}':`, err.message);
      }
    }

    // Preload cache status guild dari database
    try {
      const records = await prisma.guildModule.findMany();
      for (const rec of records) {
        if (!this.guildCache.has(rec.guildId)) {
          this.guildCache.set(rec.guildId, new Map());
        }
        this.guildCache.get(rec.guildId).set(rec.name, rec.enabled);
      }
      console.log(`[ModuleManager] ⚡ Berhasil memuat status modul untuk ${this.guildCache.size} guild dari database.`);
    } catch (err) {
      console.error('[ModuleManager] Gagal memuat status modul guild dari DB:', err.message);
    }

    this.isInitialized = true;
  }

  /**
   * Daftarkan seluruh modul bawaan bot dengan dependensi & konfigurasi eksplisit
   */
  _registerDefaultModules() {
    // 1. Moderasi & Keamanan Dasar
    this.registerModule(new BaseModule({
      name: 'moderation',
      displayName: 'Moderasi & Keamanan',
      version: '2.0.0',
      description: 'Sistem pengawasan server, automod, anti-nuke, sanksi anggota, dan log moderasi.',
      commands: ['ban', 'kick', 'timeout', 'untimeout', 'warn', 'warnings', 'mod', 'automod', 'antinuke', 'panic', 'purge', 'modlogs', 'case', 'protect', 'security'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {
        antiSpam: true,
        antiInvite: true,
        antiRaid: false,
        antiMassMention: true,
      },
    }));

    // 2. Sistem Verifikasi Masuk (Bergantung pada Moderasi)
    this.registerModule(new BaseModule({
      name: 'verification',
      displayName: 'Sistem Verifikasi',
      version: '2.0.0',
      description: 'Verifikasi gerbang masuk server dengan AI Trust Score, CAPTCHA, dan proteksi raid.',
      commands: ['verify', 'verifikasi'],
      defaultEnabled: true,
      dependencies: ['moderation'],
      defaultConfig: {
        verifyMode: 'image',
        verifyMinAccountAgeDays: 0,
        verifyMaxAttempts: 3,
      },
    }));

    // 3. Ekonomi & RPG
    this.registerModule(new BaseModule({
      name: 'economy',
      displayName: 'Ekonomi & RPG',
      version: '2.0.0',
      description: 'Sistem dompet, bank, daily reward, transfer, toko server, inventaris, dan ledger audit.',
      commands: ['eco', 'eco-admin', 'balance', 'economy', 'daily', 'weekly', 'work', 'deposit', 'withdraw', 'transfer', 'shop', 'inventory', 'leaderboard', 'use', 'history'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {
        dailyMin: 100,
        dailyMax: 300,
        workCooldownSec: 3600,
      },
    }));

    // 4. Arcade & Mini Games (Bergantung pada Ekonomi untuk virtual reward)
    this.registerModule(new BaseModule({
      name: 'games',
      displayName: 'Arcade & Mini Games',
      version: '2.0.0',
      description: 'Permainan mini interaktif di dalam Discord (Trivia, Tebak Kata, Blackjack, Slot, dll.).',
      commands: ['arcade', 'game', 'trivia', 'blackjack', 'slot', 'rps', 'tictactoe'],
      defaultEnabled: true,
      dependencies: ['economy'],
      defaultConfig: {
        gameOnlyInChannels: false,
        gameChannels: [],
      },
    }));

    // 5. Leveling & XP
    this.registerModule(new BaseModule({
      name: 'leveling',
      displayName: 'Leveling & XP',
      version: '2.0.0',
      description: 'Sistem pengalaman aktivitas obrolan/voice dengan kartu peringkat grafis dan auto role rewards.',
      commands: ['rank', 'leaderboard', 'level', 'level-admin', 'profile'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {
        xpMultiplier: 1.0,
        levelingCooldownSec: 60,
        levelingVoiceEnabled: true,
      },
    }));

    // 6. Pusat Bantuan / Tiket
    this.registerModule(new BaseModule({
      name: 'ticket',
      displayName: 'Pusat Bantuan / Tiket',
      version: '2.0.0',
      description: 'Sistem tiket privat, form keluhan anggota, CSAT rating, dan transkrip percakapan.',
      commands: ['ticket', 'tiket'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {
        ticketCategory: null,
        ticketStaffRole: null,
      },
    }));

    // 7. Komunitas & Interaksi Sosial
    this.registerModule(new BaseModule({
      name: 'community',
      displayName: 'Manajemen Komunitas',
      version: '2.0.0',
      description: 'Kartu welcome/goodbye, reaction roles, saran (suggestions), polling, auto-response, dan FAQ.',
      commands: ['suggest', 'suggestion', 'suggestions', 'poll', 'reactionrole', 'faq'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {
        welcomeEnabled: true,
        leaveEnabled: true,
      },
    }));

    // 8. Event & Giveaway
    this.registerModule(new BaseModule({
      name: 'events',
      displayName: 'Event & Giveaway',
      version: '2.0.0',
      description: 'Giveaway berbasis verifiable PRNG hash, event terjadwal, dan RSVP.',
      commands: ['giveaway', 'event', 'rsvp'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {
        defaultWinnerCount: 1,
      },
    }));

    // 9. Automation Builder (Engine Otomasi Server)
    this.registerModule(new BaseModule({
      name: 'automation',
      displayName: 'Automation Builder',
      version: '2.0.0',
      description: 'Pembuat alur kerja otomatis (IF/THEN/DELAY) tanpa evaluasi kode berbahaya.',
      commands: ['automation', 'otomasi'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {
        maxExecutionsPerDay: 1000,
      },
    }));

    // 10. Integration Hub
    this.registerModule(new BaseModule({
      name: 'integrations',
      displayName: 'Integration Hub & Webhooks',
      version: '2.0.0',
      description: 'Integrasi notifikasi eksternal (GitHub, YouTube, Twitch, RSS) dan outbound webhooks dengan SSRF guard.',
      commands: ['webhook', 'integrasi'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {
        retryLimit: 3,
      },
    }));

    // Alias legacy module 'webhook'
    this.registerModule(new BaseModule({
      name: 'webhook',
      displayName: 'Webhook & Integrasi',
      version: '2.0.0',
      description: 'Integrasi notifikasi eksternal dan event webhook dispatcher.',
      commands: ['webhook'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {
        retryLimit: 3,
      },
    }));

    // 11. Analytics & Metrik Server
    this.registerModule(new BaseModule({
      name: 'analytics',
      displayName: 'Server Analytics',
      version: '2.0.0',
      description: 'Statistik agregat aktivitas server harian, analisis tren, dan ekspor CSV (bebas PII pesan).',
      commands: ['analytics'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {
        retentionDays: 90,
      },
    }));

    // 12. Backup & Restore
    this.registerModule(new BaseModule({
      name: 'backup',
      displayName: 'Backup & Restore',
      version: '2.0.0',
      description: 'Pencadangan konfigurasi server, pra-validasi SHA-256, dan pemulihan aman dengan audit trail.',
      commands: ['backup'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {},
    }));

    // 13. Alat & Utilitas Umum
    this.registerModule(new BaseModule({
      name: 'utility',
      displayName: 'Alat & Utilitas Umum',
      version: '2.0.0',
      description: 'Informasi profil, server, avatar, bot info, badges, quest, afk, dan bantuan.',
      commands: ['ping', 'profile', 'serverinfo', 'avatar', 'userinfo', 'botinfo', 'help', 'quests', 'afk', 'streak'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {},
    }));

    // 14. Asisten AI Cerdas
    this.registerModule(new BaseModule({
      name: 'ai',
      displayName: 'Asisten AI Cerdas',
      version: '2.0.0',
      description: 'Percakapan AI kontekstual, pemangkasan riwayat aman, dan FAQ dokumen terverifikasi.',
      commands: ['ai'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {
        persona: 'default',
        maxTokensPerUserPerDay: 50000,
      },
    }));

    // 15. Social Media Embedder
    this.registerModule(new BaseModule({
      name: 'socialembed',
      displayName: 'Social Media Embedder',
      version: '1.0.0',
      description: 'Deteksi otomatis dan embed media sosial (Instagram, TikTok, X/Twitter, YouTube, Reddit).',
      commands: ['embed', 'embed-studio', 'embed-builder'],
      defaultEnabled: true,
      dependencies: [],
      defaultConfig: {
        socialEmbedEnabled: true,
        socialEmbedPlatforms: {
          youtube: true,
          twitter: true,
          tiktok: true,
          reddit: true,
          instagram: true,
        },
        socialEmbedMaxUrls: 3,
        socialEmbedCooldownSec: 5,
        socialEmbedDeleteOriginal: true,
        socialEmbedAllowedChannels: [],
        socialEmbedDeniedChannels: [],
        socialEmbedTimeoutMs: 5000,
      },
    }));
  }

  /**
   * Cek apakah sebuah modul aktif pada guild tertentu
   * @param {string} guildId
   * @param {string} moduleName
   * @returns {boolean}
   */
  isModuleEnabled(guildId, moduleName) {
    if (!guildId) return true; // Direct message selalu diizinkan default

    const guildMods = this.guildCache.get(guildId);
    if (guildMods && guildMods.has(moduleName)) {
      return guildMods.get(moduleName);
    }

    // Default ke konfigurasi default modul
    const mod = this.modules.get(moduleName);
    return mod ? mod.defaultEnabled : true;
  }

  /**
   * Validasi apakah sebuah slash command diizinkan dijalankan di guild tertentu
   * @param {string} guildId
   * @param {string} commandName
   * @returns {{ allowed: boolean, module?: BaseModule, reason?: string }}
   */
  isCommandAllowed(guildId, commandName) {
    const modName = this.commandToModule.get(commandName.toLowerCase());
    if (!modName) {
      // Command tidak terdaftar di modul manapun (diizinkan default)
      return { allowed: true };
    }

    const mod = this.modules.get(modName);
    const enabled = this.isModuleEnabled(guildId, modName);

    if (!enabled) {
      return {
        allowed: false,
        module: mod,
        reason: `Modul **${mod?.displayName || modName}** saat ini sedang dinonaktifkan oleh administrator di server ini.`,
      };
    }

    return { allowed: true, module: mod };
  }

  /**
   * Mengubah status aktif/nonaktif modul untuk suatu guild dengan resolusi dependensi
   * @param {string} guildId
   * @param {string} moduleName
   * @param {boolean} enabled
   * @param {string} [actorId='SYSTEM']
   * @param {object} [options={ cascade: true }]
   */
  async setModuleStatus(guildId, moduleName, enabled, actorId = 'SYSTEM', options = { cascade: true }) {
    const mod = this.modules.get(moduleName);
    if (!mod) {
      throw new Error(`Modul '${moduleName}' tidak ditemukan.`);
    }

    const cascade = options?.cascade !== false;

    // 1. Resolusi Dependensi saat mengaktifkan modul
    if (enabled && Array.isArray(mod.dependencies)) {
      for (const dep of mod.dependencies) {
        if (!this.isModuleEnabled(guildId, dep)) {
          if (cascade) {
            await this.setModuleStatus(guildId, dep, true, actorId, options);
          } else {
            const depMod = this.modules.get(dep);
            throw new Error(
              `Modul '${mod.displayName}' membutuhkan modul '${depMod?.displayName || dep}' aktif terlebih dahulu.`
            );
          }
        }
      }
    }

    // 2. Resolusi Dependensi saat menonaktifkan modul
    if (!enabled) {
      for (const [otherName, otherMod] of this.modules.entries()) {
        if (otherName !== moduleName && otherMod.dependencies.includes(moduleName)) {
          if (this.isModuleEnabled(guildId, otherName)) {
            if (cascade) {
              await this.setModuleStatus(guildId, otherName, false, actorId, options);
            } else {
              throw new Error(
                `Tidak dapat menonaktifkan '${mod.displayName}' karena modul '${otherMod.displayName}' bergantung padanya.`
              );
            }
          }
        }
      }
    }

    // 3. Pastikan Guild ada di database
    await prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId },
    });

    // 4. Simpan ke database
    await prisma.guildModule.upsert({
      where: {
        guildId_name: {
          guildId: guildId,
          name: moduleName,
        },
      },
      update: {
        enabled: enabled,
      },
      create: {
        guildId: guildId,
        name: moduleName,
        enabled: enabled,
        settingsJson: JSON.stringify(mod.defaultConfig || {}),
      },
    });

    // 5. Catat ke Audit Log
    try {
      await prisma.auditLogEntry.create({
        data: {
          guildId: guildId,
          actorId: actorId,
          action: 'MODULE_TOGGLE',
          detailsJson: JSON.stringify({
            module: moduleName,
            status: enabled ? 'ENABLED' : 'DISABLED',
          }),
        },
      });
    } catch (auditErr) {
      console.warn('[ModuleManager] Gagal mencatat audit log toggle module:', auditErr.message);
    }

    // 6. Perbarui in-memory cache
    if (!this.guildCache.has(guildId)) {
      this.guildCache.set(guildId, new Map());
    }
    this.guildCache.get(guildId).set(moduleName, enabled);

    console.log(
      `[ModuleManager] 🔄 Guild ${guildId}: Modul '${moduleName}' diubah menjadi -> ${enabled ? 'AKTIF' : 'NONAKTIF'}`
    );
    return true;
  }

  /**
   * Validasi apakah perubahan status modul diizinkan berdasarkan dependensinya
   * @param {string} guildId
   * @param {string} moduleName
   * @param {boolean} enabled
   * @returns {{ allowed: boolean, missingDependencies?: string[], dependentModules?: string[], reason?: string }}
   */
  validateDependencies(guildId, moduleName, enabled) {
    const mod = this.modules.get(moduleName);
    if (!mod) return { allowed: false, reason: 'Module not found' };

    if (enabled) {
      const missing = [];
      for (const dep of mod.dependencies) {
        if (!this.isModuleEnabled(guildId, dep)) {
          missing.push(dep);
        }
      }
      if (missing.length > 0) {
        return {
          allowed: false,
          missingDependencies: missing,
          reason: `Membutuhkan modul [${missing.join(', ')}] aktif terlebih dahulu.`,
        };
      }
    } else {
      const dependents = [];
      for (const [otherName, otherMod] of this.modules.entries()) {
        if (otherName !== moduleName && otherMod.dependencies.includes(moduleName)) {
          if (this.isModuleEnabled(guildId, otherName)) {
            dependents.push(otherName);
          }
        }
      }
      if (dependents.length > 0) {
        return {
          allowed: false,
          dependentModules: dependents,
          reason: `Modul [${dependents.join(', ')}] bergantung pada modul ini.`,
        };
      }
    }

    return { allowed: true };
  }

  /**
   * Mengambil status kesehatan modul tertentu
   * @param {string} moduleName
   * @param {import('discord.js').Client} [client]
   * @param {string} [guildId]
   */
  async getModuleHealth(moduleName, client = null, guildId = null) {
    const mod = this.modules.get(moduleName);
    if (!mod) {
      return { module: moduleName, healthy: false, status: 'NOT_FOUND' };
    }
    return mod.getHealthStatus(client, guildId);
  }

  /**
   * Mengambil status kesehatan seluruh modul terdaftar
   * @param {import('discord.js').Client} [client]
   * @param {string} [guildId]
   */
  async getAllModulesHealth(client = null, guildId = null) {
    const healthReports = {};
    for (const [name, mod] of this.modules.entries()) {
      healthReports[name] = await mod.getHealthStatus(client, guildId);
    }
    return healthReports;
  }

  /**
   * Mengambil daftar seluruh modul beserta status aktifnya di guild
   * @param {string} guildId
   */
  getGuildModules(guildId) {
    const result = [];
    for (const [name, mod] of this.modules.entries()) {
      result.push({
        name: mod.name,
        displayName: mod.displayName,
        version: mod.version,
        description: mod.description,
        commands: mod.commands,
        dependencies: mod.dependencies,
        defaultConfig: mod.defaultConfig,
        enabled: this.isModuleEnabled(guildId, name),
      });
    }
    return result;
  }
}

// Export singleton instance
const moduleManager = new ModuleManager();
module.exports = moduleManager;
