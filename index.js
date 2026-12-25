require('dotenv').config();

// Fallback otomatis jika DATABASE_URL belum diatur di .env hosting
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'file:./dev.db';
}

const { Client, GatewayIntentBits, Partials, Collection, Options } = require('discord.js');
const fs = require('fs');
const path = require('path');

// Inisialisasi Discord Client dengan Optimasi Memori Super Ringan untuk Hosting Murah
const client = new Client({
  // Batasi cache yang tidak diperlukan agar RAM tetap stabil dan respons bot secepat kilat
  makeCache: Options.cacheWithLimits({
    MessageManager: 10,          // Simpan maksimal 10 pesan terakhir per channel (hemat RAM drastis)
    PresenceManager: 0,         // Matikan presence/status user
    ReactionManager: 0,         // Matikan cache reaksi (reaksi dihandle partials)
    ReactionUserManager: 0,     // Jangan simpan user reaksi di memori
    GuildMemberManager: 100,    // Batasi cache member maksimal 100 per guild
    VoiceStateManager: 50,      // Batasi cache voice state aktif
    StageInstanceManager: 0,
    ThreadManager: 5,
    ThreadMemberManager: 0,
    AutoModerationRuleManager: 0,
    GuildScheduledEventManager: 0,
    GuildBanManager: 0,
    GuildInviteManager: 0,
  }),
  // Pembersihan cache otomatis berkala untuk mencegah kebocoran memori (Memory Leak)
  sweepers: {
    ...Options.DefaultSweeperSettings,
    messages: {
      interval: 180, // Setiap 3 menit, bersihkan pesan
      lifetime: 300, // Hapus pesan yang sudah lebih dari 5 menit dari memori
    },
    users: {
      interval: 900, // Setiap 15 menit, sweep user yang tidak aktif
      filter: () => (user) =>
        user.id !== client.user?.id &&
        !client.guilds.cache.some((g) => g.members.cache.has(user.id)),
    },
    guildMembers: {
      interval: 900, // Setiap 15 menit, bersihkan member tidak aktif dari cache
      filter: () => (member) =>
        member.id !== client.user?.id &&
        !member.voice?.channelId,
    },
    threads: {
      interval: 1800, // Setiap 30 menit
      lifetime: 900,  // Hapus thread tidak aktif > 15 menit
    },
  },
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,          // Server Members Intent
    GatewayIntentBits.GuildMessages,        // Untuk membaca event pesan
    GatewayIntentBits.MessageContent,       // Message Content Intent
    GatewayIntentBits.GuildVoiceStates,     // Untuk mencatat aktivitas voice chat di log
    GatewayIntentBits.GuildMessageReactions,// Untuk fitur reaction roles emoji
    GatewayIntentBits.GuildExpressions,     // Untuk membaca dan menggunakan custom emoji server
    GatewayIntentBits.GuildModeration,      // Untuk mencatat audit ban dan unban langsung dari Discord
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember, Partials.Reaction, Partials.User],
});

// Collections untuk menyimpan handlers
client.commands = new Collection();
client.buttons = new Collection();
client.modals = new Collection();
client.selectMenus = new Collection();

// 🗄️ Database Singleton (Prisma ORM), 📦 Central Module Manager & 📡 Webhook Dispatcher
const { prisma, connectDatabase, disconnectDatabase } = require('./utils/db/prismaClient.js');
const moduleManager = require('./core/moduleManager.js');
const webhookDispatcher = require('./utils/integrations/webhookDispatcher.js');

client.prisma = prisma;
client.moduleManager = moduleManager;
client.webhookDispatcher = webhookDispatcher;

// 🧹 Auto-cleaner: Otomatis hapus folder & file musik usang jika masih tertinggal di server hosting (Pterodactyl / VPS)
const legacyMusicTargets = [
  path.join(__dirname, 'commands', 'music'),
  path.join(__dirname, 'utils', 'musicManager.js'),
  path.join(__dirname, 'utils', 'poruManager.js'),
  path.join(__dirname, 'utils', 'musicDashboard.js'),
  path.join(__dirname, 'interactions', 'buttons', 'musicButtons.js'),
  path.join(__dirname, 'interactions', 'buttons', 'lavalinkButtons.js'),
  path.join(__dirname, 'interactions', 'modals', 'musicAddModal.js'),
  path.join(__dirname, 'interactions', 'selectMenus', 'musicSearchSelect.js'),
  path.join(__dirname, 'interactions', 'selectMenus', 'reactionRoleManager.js'),
  path.join(__dirname, 'lavalink'),
  path.join(__dirname, 'LAVALINK_GUIDE.md'),
  path.join(__dirname, 'bin', 'yt-dlp.exe'),
];

for (const target of legacyMusicTargets) {
  try {
    if (fs.existsSync(target)) {
      const stat = fs.statSync(target);
      if (stat.isDirectory()) {
        fs.rmSync(target, { recursive: true, force: true });
        console.log(`🧹 [AUTO-CLEANUP] Berhasil membersihkan folder usang: ${path.relative(__dirname, target)}`);
      } else {
        fs.unlinkSync(target);
        console.log(`🧹 [AUTO-CLEANUP] Berhasil membersihkan berkas usang: ${path.relative(__dirname, target)}`);
      }
    }
  } catch (cleanErr) {
    // Abaikan jika tidak memiliki hak akses, proteksi getFilesRecursively akan menanganinya
  }
}

// Fungsi pembaca rekursif untuk folder bersarang (dengan proteksi filter modul usang)
function getFilesRecursively(dir) {
  if (!fs.existsSync(dir)) return [];
  let results = [];
  const list = fs.readdirSync(dir, { withFileTypes: true });
  for (const item of list) {
    const lowerName = item.name.toLowerCase();
    // Proteksi: Lewati modul musik/lavalink jika masih tersisa di storage hosting
    if (lowerName === 'music' || lowerName === 'lavalink' || lowerName.includes('music') || lowerName.includes('lavalink')) {
      continue;
    }

    const fullPath = path.join(dir, item.name);
    if (item.isDirectory()) {
      results = results.concat(getFilesRecursively(fullPath));
    } else if (item.name.endsWith('.js')) {
      results.push(fullPath);
    }
  }
  return results;
}

// 1. Memuat Semua Slash Commands (Whitelist aktif agar file command usang di storage hosting tidak ikut termuat)
const ACTIVE_COMMAND_FILES = new Set([
  'eco.js', 'game.js', 'wordchain.js',
  'giveaway.js', 'mod.js', 'setup.js', 'timeoutUserMenu.js', 'warnUserMenu.js',
  'afk.js', 'bookmarkMessageMenu.js', 'confess.js', 'editEmbedMenu.js',
  'getAvatarMenu.js', 'help.js', 'info.js', 'level.js', 'menu.js', 'poll.js',
  'quoteMessageMenu.js', 'remind.js', 'reportMessageMenu.js', 'reportUserMenu.js',
  'suggestMessageMenu.js', 'ticket.js', 'userInfoMenu.js', 'voice.js',
]);
const commandFiles = getFilesRecursively(path.join(__dirname, 'commands'));
for (const file of commandFiles) {
  if (!ACTIVE_COMMAND_FILES.has(path.basename(file))) {
    continue;
  }
  try {
    const command = require(file);
    if (command && 'data' in command && 'execute' in command) {
      client.commands.set(command.data.name, command);
    } else {
      console.warn(`[COMMAND WARN] File ${file} tidak memiliki 'data' atau 'execute'.`);
    }
  } catch (err) {
    console.error(`[COMMAND ERROR] Gagal memuat file ${file}:`, err);
  }
}
console.log(`[LOADER] Berhasil memuat ${client.commands.size} slash commands.`);

// 2. Memuat Button Handlers
const buttonFiles = getFilesRecursively(path.join(__dirname, 'interactions', 'buttons'));
for (const file of buttonFiles) {
  try {
    const button = require(file);
    if (button && button.customId && button.execute) {
      if (Array.isArray(button.customId)) {
        button.customId.forEach(id => client.buttons.set(id, button));
      } else {
        client.buttons.set(button.customId, button);
      }
    }
  } catch (err) {
    console.error(`[BUTTON ERROR] Gagal memuat file ${file}:`, err);
  }
}
console.log(`[LOADER] Berhasil memuat ${client.buttons.size} button handlers.`);

// 3. Memuat Modal Handlers
const modalFiles = getFilesRecursively(path.join(__dirname, 'interactions', 'modals'));
for (const file of modalFiles) {
  try {
    const modal = require(file);
    if (modal && modal.customId && modal.execute) {
      if (Array.isArray(modal.customId)) {
        modal.customId.forEach(id => client.modals.set(id, modal));
      } else {
        client.modals.set(modal.customId, modal);
      }
    }
  } catch (err) {
    console.error(`[MODAL ERROR] Gagal memuat file ${file}:`, err);
  }
}
console.log(`[LOADER] Berhasil memuat ${client.modals.size} modal handlers.`);

// 4. Memuat Select Menu Handlers
const selectMenuFiles = getFilesRecursively(path.join(__dirname, 'interactions', 'selectMenus'));
for (const file of selectMenuFiles) {
  try {
    if (path.basename(file).toLowerCase() === 'reactionrolemanager.js') {
      continue;
    }
    const menu = require(file);
    if (menu && menu.customId && menu.execute) {
      if (Array.isArray(menu.customId)) {
        menu.customId.forEach(id => client.selectMenus.set(id, menu));
      } else {
        client.selectMenus.set(menu.customId, menu);
      }
    }
  } catch (err) {
    console.error(`[SELECT MENU ERROR] Gagal memuat file ${file}:`, err);
  }
}
console.log(`[LOADER] Berhasil memuat ${client.selectMenus.size} select menu handlers.`);

// 5. Memuat Event Handlers (client, messages, guild, dll.)
const eventFiles = getFilesRecursively(path.join(__dirname, 'events'));
for (const file of eventFiles) {
  try {
    const event = require(file);
    if (event && event.name && event.execute) {
      if (event.once) {
        client.once(event.name, (...args) => event.execute(...args, client));
      } else {
        client.on(event.name, (...args) => event.execute(...args, client));
      }
    }
  } catch (err) {
    console.error(`[EVENT ERROR] Gagal memuat event ${file}:`, err);
  }
}
console.log(`[LOADER] Berhasil memuat ${eventFiles.length} event listeners.`);

// Global Error Catchers & Health Tracking (mencegah bot mati mendadak saat runtime)
const healthMonitor = require('./utils/healthMonitor.js');

process.on('unhandledRejection', (reason, promise) => {
  console.error('[UNHANDLED REJECTION]', reason);
  healthMonitor.recordError('unhandledRejection', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]', err);
  healthMonitor.recordError('uncaughtException', err);
});

// Client & WebSocket Shard Resilience (mencegah crash saat jaringan Discord glitch)
client.on('error', (err) => {
  console.error('[DISCORD CLIENT ERROR]', err);
  healthMonitor.recordError('clientError', err);
});

client.on('shardError', (err, shardId) => {
  console.error(`[SHARD #${shardId} ERROR]`, err);
  healthMonitor.recordError('shardError', err, { shardId });
});

client.on('shardReconnecting', (shardId) => {
  console.warn(`🔄 [SHARD #${shardId}] Menyambung ulang ke Discord Gateway...`);
});

client.on('shardResume', (shardId, replayedEvents) => {
  console.log(`✅ [SHARD #${shardId}] Tersambung kembali (${replayedEvents} event dipulihkan).`);
});

// Validasi environment saat bot dinyalakan
function validateStartupEnvironment() {
  const currentMajor = parseInt(process.versions.node.split('.')[0], 10);
  if (currentMajor < 18) {
    console.error(`[STARTUP ERROR] Node.js versi >= 18.0.0 diwajibkan. Versi terdeteksi: ${process.version}`);
    process.exit(1);
  }
}
validateStartupEnvironment();

// 6. Jalankan Web Dashboard Bot
let dashboardServer = null;
if (process.env.ENABLE_DASHBOARD !== 'false') {
  try {
    const { startDashboard } = require('./dashboard/server.js');
    dashboardServer = startDashboard(client);
  } catch (dashErr) {
    console.error('[DASHBOARD START ERROR]', dashErr);
  }
} else {
  console.log('ℹ️ [WEB DASHBOARD] Dinonaktifkan melalui variabel ENABLE_DASHBOARD=false');
}

// 7. Mulai Monitoring Profil Memori Heap (Otomatis log setiap 15 menit)
const { startMemoryMonitor } = require('./utils/memoryMonitor.js');
startMemoryMonitor(15);

// 8. Inisialisasi Database Relasional, Module Manager, & Webhook Dispatcher
(async () => {
  try {
    await connectDatabase();
    const { preloadConfigsFromPrisma } = require('./config/database.js');
    await preloadConfigsFromPrisma();
    await moduleManager.init(client);
    webhookDispatcher.init();
  } catch (initErr) {
    console.error('[CORE INIT ERROR]', initErr);
    healthMonitor.recordError('coreInit', initErr);
  }
})();



// Penanganan Graceful Shutdown saat bot dimatikan / direstart di Hosting
let isShuttingDown = false;
function gracefulShutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n[SHUTDOWN] Menerima sinyal ${signal}. Menutup bot dengan aman...`);

  // 1. Simpan semua data cache ke storage disk
  try {
    const { flushStorageSync } = require('./config/database.js');
    flushStorageSync();
    console.log('✅ [SHUTDOWN] Data konfigurasi server berhasil disimpan.');
  } catch (e) {
    console.error('❌ [SHUTDOWN ERROR] Gagal menyimpan konfigurasi server:', e);
  }

  try {
    const { flushReactionRolesSync } = require('./utils/reactionRoleManager.js');
    flushReactionRolesSync();
    console.log('✅ [SHUTDOWN] Data reaction roles berhasil disimpan.');
  } catch (e) {
    console.error('❌ [SHUTDOWN ERROR] Gagal menyimpan reaction roles:', e);
  }

  try {
    const { flushGiveawaysSync } = require('./utils/giveawayManager.js');
    flushGiveawaysSync();
    console.log('✅ [SHUTDOWN] Data giveaway berhasil disimpan.');
  } catch (e) {
    console.error('❌ [SHUTDOWN ERROR] Gagal menyimpan giveaway:', e);
  }

  try {
    const { flushSuggestionsSync } = require('./utils/suggestionManager.js');
    flushSuggestionsSync();
    console.log('✅ [SHUTDOWN] Data saran/voting berhasil disimpan.');
  } catch (e) {
    console.error('❌ [SHUTDOWN ERROR] Gagal menyimpan saran:', e);
  }

  try {
    const { flushTicketsSync } = require('./utils/ticketManager.js');
    flushTicketsSync();
    console.log('✅ [SHUTDOWN] Data tiket bantuan berhasil disimpan.');
  } catch (e) {
    console.error('❌ [SHUTDOWN ERROR] Gagal menyimpan tiket:', e);
  }

  try {
    const { flushTempVoiceSync, flushTempVoicePrefsSync } = require('./utils/tempVoiceManager.js');
    flushTempVoiceSync();
    flushTempVoicePrefsSync();
    console.log('✅ [SHUTDOWN] Data voice channel & template pribadi berhasil disimpan.');
  } catch (e) {
    console.error('❌ [SHUTDOWN ERROR] Gagal menyimpan voice channels:', e);
  }

  try {
    const { flushConfessionsSync } = require('./utils/confessionManager.js');
    flushConfessionsSync();
    console.log('✅ [SHUTDOWN] Data menfess/confession berhasil disimpan.');
  } catch (e) {
    console.error('❌ [SHUTDOWN ERROR] Gagal menyimpan data menfess:', e);
  }

  try {
    const { flushLevelsSync } = require('./utils/levelManager.js');
    flushLevelsSync();
    console.log('✅ [SHUTDOWN] Data leveling & XP berhasil disimpan.');
  } catch (e) {
    console.error('❌ [SHUTDOWN ERROR] Gagal menyimpan data leveling:', e);
  }

  try {
    const { flushReportsSync } = require('./utils/reportManager.js');
    flushReportsSync();
    console.log('✅ [SHUTDOWN] Data laporan pengaduan berhasil disimpan.');
  } catch (e) {
    console.error('❌ [SHUTDOWN ERROR] Gagal menyimpan laporan:', e);
  }

  try {
    const { flushPresetsSync } = require('./utils/embedPresetManager.js');
    flushPresetsSync();
    console.log('✅ [SHUTDOWN] Data preset embed berhasil disimpan.');
  } catch (e) {
    console.error('❌ [SHUTDOWN ERROR] Gagal menyimpan preset embed:', e);
  }

  try {
    const analyticsService = require('./utils/analyticsService.js');
    if (typeof analyticsService.flushPendingMetrics === 'function') {
      analyticsService.flushPendingMetrics().catch(() => {});
    }
  } catch (_) {}

  // 2. Tutup Web Dashboard jika aktif
  if (dashboardServer && typeof dashboardServer.close === 'function') {
    dashboardServer.close(() => {
      console.log('✅ [SHUTDOWN] Web Dashboard berhasil dimatikan.');
    });
  }

  // 3. Putus sesi bot Discord
  try {
    client.destroy();
    console.log('✅ [SHUTDOWN] Sesi Discord client berhasil diputus.');
  } catch (e) { }

  // 5. Tutup koneksi database dengan aman
  try {
    disconnectDatabase();
  } catch (e) { }

  setTimeout(() => {
    process.exit(0);
  }, 1000);
}

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

// Login Bot ke Discord
if (!process.env.DISCORD_TOKEN) {
  console.error('[ERROR] Token bot belum diisi di file .env! Buka file .env dan masukkan DISCORD_TOKEN Anda.');
} else {
  client.login(process.env.DISCORD_TOKEN);
}
