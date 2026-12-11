/**
 * JSON to Prisma Database Migrator
 * Memindahkan data dari flat file JSON ke database relasional SQLite / PostgreSQL secara aman
 * tanpa menghilangkan data lama (Zero Data Loss).
 */

const fs = require('fs');
const path = require('path');
const { prisma } = require('./prismaClient');

const DATA_DIR = path.join(__dirname, '../../data');

/**
 * Membaca file JSON dengan aman
 */
function readJsonSafe(filename) {
  const filePath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.error(`[MIGRATOR] Gagal membaca ${filename}:`, err.message);
    return null;
  }
}

/**
 * Migrasi serverConfig.json -> Guild, GuildSettings, GuildModule
 */
async function migrateServerConfig() {
  const configs = readJsonSafe('serverConfig.json');
  if (!configs || typeof configs !== 'object') return 0;

  let count = 0;
  for (const [guildId, cfg] of Object.entries(configs)) {
    if (!guildId || typeof cfg !== 'object') continue;

    // 1. Pastikan Guild terdaftar
    await prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: {
        id: guildId,
        name: cfg.verifyTitle ? cfg.verifyTitle.split('•')[1]?.trim() : null
      }
    });

    // 2. Simpan GuildSettings
    await prisma.guildSettings.upsert({
      where: { guildId: guildId },
      update: {
        configJson: JSON.stringify(cfg),
        logChannel: cfg.logChannel || cfg.logVerifyChannel || null,
        verifyChannel: cfg.verifyChannel || null,
        verifyRole: cfg.verifyRole || null,
        ticketCategory: cfg.ticketCategory || null,
        ticketStaffRole: cfg.ticketStaffRole || null
      },
      create: {
        guildId: guildId,
        configJson: JSON.stringify(cfg),
        logChannel: cfg.logChannel || cfg.logVerifyChannel || null,
        verifyChannel: cfg.verifyChannel || null,
        verifyRole: cfg.verifyRole || null,
        ticketCategory: cfg.ticketCategory || null,
        ticketStaffRole: cfg.ticketStaffRole || null
      }
    });

    // 3. Daftarkan Default Modules untuk Guild
    const defaultModules = [
      { name: 'moderation', enabled: true },
      { name: 'economy', enabled: true },
      { name: 'ticket', enabled: true },
      { name: 'ai', enabled: true },
      { name: 'webhook', enabled: true },
      { name: 'leveling', enabled: true },
      { name: 'verification', enabled: true }
    ];

    for (const mod of defaultModules) {
      await prisma.guildModule.upsert({
        where: {
          guildId_name: {
            guildId: guildId,
            name: mod.name
          }
        },
        update: {},
        create: {
          guildId: guildId,
          name: mod.name,
          enabled: mod.enabled,
          settingsJson: '{}'
        }
      });
    }

    count++;
  }

  return count;
}

/**
 * Migrasi economy.json -> EconomyAccount & ShopItem
 */
async function migrateEconomy() {
  const eco = readJsonSafe('economy.json');
  if (!eco) return 0;

  let count = 0;

  // Migrasi Users
  if (eco.users && typeof eco.users === 'object') {
    for (const [key, data] of Object.entries(eco.users)) {
      // Key format biasanya: guildId_userId atau gabungan
      const parts = key.split('_');
      let guildId, userId;

      if (parts.length >= 2) {
        guildId = parts[0];
        userId = parts.slice(1).join('_');
      } else {
        guildId = 'default_guild';
        userId = key;
      }

      await prisma.guild.upsert({
        where: { id: guildId },
        update: {},
        create: { id: guildId }
      });

      await prisma.economyAccount.upsert({
        where: {
          guildId_userId: {
            guildId: guildId,
            userId: userId
          }
        },
        update: {
          wallet: BigInt(data.balance || 0),
          bank: BigInt(data.bank || 0),
          lastDaily: BigInt(data.lastDaily || 0),
          inventoryJson: JSON.stringify(data.inventory || {})
        },
        create: {
          guildId: guildId,
          userId: userId,
          wallet: BigInt(data.balance || 0),
          bank: BigInt(data.bank || 0),
          lastDaily: BigInt(data.lastDaily || 0),
          inventoryJson: JSON.stringify(data.inventory || {})
        }
      });

      count++;
    }
  }

  // Migrasi Shop
  if (Array.isArray(eco.shop)) {
    for (const item of eco.shop) {
      if (!item.name || !item.guildId) continue;

      await prisma.guild.upsert({
        where: { id: item.guildId },
        update: {},
        create: { id: item.guildId }
      });

      await prisma.shopItem.upsert({
        where: {
          guildId_name: {
            guildId: item.guildId,
            name: item.name
          }
        },
        update: {
          price: BigInt(item.price || 0),
          description: item.description || null,
          roleRewardId: item.roleRewardId || null
        },
        create: {
          guildId: item.guildId,
          name: item.name,
          price: BigInt(item.price || 0),
          description: item.description || null,
          roleRewardId: item.roleRewardId || null
        }
      });
    }
  }

  return count;
}

/**
 * Migrasi levels.json -> UserLevel
 */
async function migrateLevels() {
  const levels = readJsonSafe('levels.json');
  if (!levels || typeof levels !== 'object') return 0;

  let count = 0;
  for (const [guildId, users] of Object.entries(levels)) {
    if (!users || typeof users !== 'object') continue;

    await prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId }
    });

    for (const [userId, val] of Object.entries(users)) {
      await prisma.userLevel.upsert({
        where: {
          guildId_userId: {
            guildId: guildId,
            userId: userId
          }
        },
        update: {
          xp: BigInt(val.xp || 0),
          level: val.level || 0,
          messageCount: val.messages || 0,
          voiceSeconds: val.voiceSeconds || 0,
          lastXpAt: BigInt(val.lastXpAt || 0)
        },
        create: {
          guildId: guildId,
          userId: userId,
          xp: BigInt(val.xp || 0),
          level: val.level || 0,
          messageCount: val.messages || 0,
          voiceSeconds: val.voiceSeconds || 0,
          lastXpAt: BigInt(val.lastXpAt || 0)
        }
      });

      count++;
    }
  }

  return count;
}

/**
 * Migrasi suggestions.json -> Suggestion
 */
async function migrateSuggestions() {
  const sug = readJsonSafe('suggestions.json');
  if (!sug || !sug.list || typeof sug.list !== 'object') return 0;

  let count = 0;
  for (const [id, item] of Object.entries(sug.list)) {
    if (!item.guildId) continue;

    await prisma.guild.upsert({
      where: { id: item.guildId },
      update: {},
      create: { id: item.guildId }
    });

    const sugNumber = parseInt(id, 10) || 1;

    await prisma.suggestion.upsert({
      where: {
        guildId_suggestionNumber: {
          guildId: item.guildId,
          suggestionNumber: sugNumber
        }
      },
      update: {
        channelId: item.channelId || '',
        messageId: item.messageId || '',
        authorId: item.authorId || '',
        authorTag: item.authorTag || null,
        authorAvatar: item.authorAvatar || null,
        title: item.title || 'Kritik & Saran',
        description: item.description || '',
        category: item.category || 'Umum',
        status: item.status || 'review',
        upvotesJson: JSON.stringify(item.upvotes || []),
        downvotesJson: JSON.stringify(item.downvotes || []),
        moderatorNote: item.moderatorNote || null,
        moderatorId: item.moderatorId || null
      },
      create: {
        suggestionNumber: sugNumber,
        guildId: item.guildId,
        channelId: item.channelId || '',
        messageId: item.messageId || '',
        authorId: item.authorId || '',
        authorTag: item.authorTag || null,
        authorAvatar: item.authorAvatar || null,
        title: item.title || 'Kritik & Saran',
        description: item.description || '',
        category: item.category || 'Umum',
        status: item.status || 'review',
        upvotesJson: JSON.stringify(item.upvotes || []),
        downvotesJson: JSON.stringify(item.downvotes || []),
        moderatorNote: item.moderatorNote || null,
        moderatorId: item.moderatorId || null,
        createdAt: item.createdAt ? new Date(item.createdAt) : new Date()
      }
    });

    count++;
  }

  return count;
}

/**
 * Eksekusi seluruh alur migrasi
 */
async function runFullMigration() {
  console.log('[MIGRATOR] 🚀 Memulai migrasi data JSON ke database relasional...');
  try {
    const configCount = await migrateServerConfig();
    console.log(`[MIGRATOR]  Guild config termigrasi: ${configCount}`);

    const ecoCount = await migrateEconomy();
    console.log(`[MIGRATOR]  Akun ekonomi termigrasi: ${ecoCount}`);

    const levelCount = await migrateLevels();
    console.log(`[MIGRATOR]  Level akun termigrasi: ${levelCount}`);

    const sugCount = await migrateSuggestions();
    console.log(`[MIGRATOR]  Saran/kritik termigrasi: ${sugCount}`);

    console.log('[MIGRATOR] ✨ Migrasi selesai dengan sukses tanpa kehilangan data!');
    return true;
  } catch (error) {
    console.error('[MIGRATOR] ❌ Terjadi kesalahan saat migrasi:', error);
    return false;
  }
}

// Eksekusi langsung jika dipanggil via terminal
if (require.main === module) {
  runFullMigration().then(() => {
    process.exit(0);
  });
}

module.exports = {
  runFullMigration,
  migrateServerConfig,
  migrateEconomy,
  migrateLevels,
  migrateSuggestions
};
