const { prisma, connectDatabase, disconnectDatabase } = require('../utils/db/prismaClient.js');
const moduleManager = require('./moduleManager.js');
const webhookDispatcher = require('../utils/integrations/webhookDispatcher.js');
const healthMonitor = require('../utils/healthMonitor.js');
const { startMemoryMonitor } = require('../utils/memoryMonitor.js');
const { flushAllJsonStoresSync } = require('../utils/shared/jsonStore.js');

const SYNC_FLUSHERS = [
  ['server config', '../config/database.js', 'flushStorageSync'],
  ['reaction roles', '../utils/reactionRoleManager.js', 'flushReactionRolesSync'],
  ['giveaways', '../utils/giveawayManager.js', 'flushGiveawaysSync'],
  ['suggestions', '../utils/suggestionManager.js', 'flushSuggestionsSync'],
  ['tickets', '../utils/ticketManager.js', 'flushTicketsSync'],
  ['temp voice rooms', '../utils/tempVoiceManager.js', 'flushTempVoiceSync'],
  ['temp voice prefs', '../utils/tempVoiceManager.js', 'flushTempVoicePrefsSync'],
  ['confessions', '../utils/confessionManager.js', 'flushConfessionsSync'],
  ['levels', '../utils/levelManager.js', 'flushLevelsSync'],
  ['economy', '../utils/economyManager.js', 'flushEconomySync'],
  ['game stats', '../utils/gameManager.js', 'flushGameStatsSync'],
  ['world fun', '../utils/entertainment/worldEngine.js', 'flushWorldFunSync'],
  ['reports', '../utils/reportManager.js', 'flushReportsSync'],
  ['embed presets', '../utils/embedPresetManager.js', 'flushPresetsSync'],
  ['chat drop stats', '../utils/chatDropManager.js', 'flushChatDropStatsSync'],
];

function validateRuntime() {
  const major = parseInt(process.versions.node.split('.')[0], 10);
  if (major < 18) {
    console.error(`[STARTUP ERROR] Node.js >= 18 is required (found ${process.version}).`);
    process.exit(1);
  }
}

function registerProcessGuards() {
  process.on('unhandledRejection', (reason) => {
    console.error('[UNHANDLED REJECTION]', reason);
    healthMonitor.recordError('unhandledRejection', reason);
  });

  process.on('uncaughtException', (err) => {
    console.error('[UNCAUGHT EXCEPTION]', err);
    healthMonitor.recordError('uncaughtException', err);
  });
}

function attachCoreServices(client) {
  client.prisma = prisma;
  client.moduleManager = moduleManager;
  client.webhookDispatcher = webhookDispatcher;
}

async function initCoreServices(client) {
  try {
    await connectDatabase();
    const { preloadConfigsFromPrisma } = require('../config/database.js');
    await preloadConfigsFromPrisma();
    await moduleManager.init(client);
    webhookDispatcher.init();
    startMemoryMonitor(15);
  } catch (err) {
    console.error('[CORE INIT ERROR]', err);
    healthMonitor.recordError('coreInit', err);
  }
}

function startWebDashboard(client) {
  if (process.env.ENABLE_DASHBOARD === 'false') {
    console.log('[WEB DASHBOARD] Disabled via ENABLE_DASHBOARD=false');
    return null;
  }
  try {
    const { startDashboard } = require('../dashboard/server.js');
    return startDashboard(client);
  } catch (err) {
    console.error('[DASHBOARD START ERROR]', err);
    return null;
  }
}

function registerGracefulShutdown(client, dashboardServer) {
  let shuttingDown = false;

  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[SHUTDOWN] Received ${signal}. Flushing state...`);

    try {
      flushAllJsonStoresSync();
    } catch (err) {
      console.error('[SHUTDOWN ERROR] Failed flushing jsonStore registry:', err.message);
    }

    for (const [label, modulePath, fnName] of SYNC_FLUSHERS) {
      try {
        const mod = require(modulePath);
        if (typeof mod[fnName] === 'function') mod[fnName]();
      } catch (err) {
        console.error(`[SHUTDOWN ERROR] Failed flushing ${label}:`, err.message);
      }
    }

    try {
      const analyticsService = require('../utils/analyticsService.js');
      analyticsService.flushPendingMetrics?.().catch(() => {});
    } catch (_) {}

    if (typeof dashboardServer?.close === 'function') {
      dashboardServer.close();
    }

    try {
      client.destroy();
    } catch (_) {}

    try {
      disconnectDatabase();
    } catch (_) {}

    setTimeout(() => process.exit(0), 1000);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = {
  validateRuntime,
  registerProcessGuards,
  attachCoreServices,
  initCoreServices,
  startWebDashboard,
  registerGracefulShutdown,
};
