const fs = require('fs');
const path = require('path');
const config = require('../config.json');

const DATA_DIR = path.join(__dirname, '..', 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'serverConfig.json');
const CONFIG_BAK = path.join(DATA_DIR, 'serverConfig.json.bak');
const WARNINGS_FILE = path.join(DATA_DIR, 'warnings.json');
const WARNINGS_BAK = path.join(DATA_DIR, 'warnings.json.bak');

// In-Memory Caches untuk akses instan tanpa disk I/O blocking
let cachedConfigs = null;
let cachedWarnings = null;

// Timer debounce penulisan disk async agar tidak membebani storage VPS
let configWriteTimer = null;
let warningsWriteTimer = null;

function ensureDataStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(CONFIG_FILE)) {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify({}, null, 2), 'utf-8');
  }
  if (!fs.existsSync(WARNINGS_FILE)) {
    fs.writeFileSync(WARNINGS_FILE, JSON.stringify({}, null, 2), 'utf-8');
  }
}

function loadStorage() {
  ensureDataStorage();
  if (cachedConfigs === null) {
    try {
      const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
      if (!raw.trim() && fs.existsSync(CONFIG_BAK)) {
        cachedConfigs = JSON.parse(fs.readFileSync(CONFIG_BAK, 'utf-8') || '{}');
      } else {
        cachedConfigs = JSON.parse(raw || '{}');
      }
    } catch (e) {
      if (fs.existsSync(CONFIG_BAK)) {
        try {
          cachedConfigs = JSON.parse(fs.readFileSync(CONFIG_BAK, 'utf-8') || '{}');
        } catch (_) {
          cachedConfigs = {};
        }
      } else {
        cachedConfigs = {};
      }
    }
  }
  if (cachedWarnings === null) {
    try {
      const raw = fs.readFileSync(WARNINGS_FILE, 'utf-8');
      if (!raw.trim() && fs.existsSync(WARNINGS_BAK)) {
        cachedWarnings = JSON.parse(fs.readFileSync(WARNINGS_BAK, 'utf-8') || '{}');
      } else {
        cachedWarnings = JSON.parse(raw || '{}');
      }
    } catch (e) {
      if (fs.existsSync(WARNINGS_BAK)) {
        try {
          cachedWarnings = JSON.parse(fs.readFileSync(WARNINGS_BAK, 'utf-8') || '{}');
        } catch (_) {
          cachedWarnings = {};
        }
      } else {
        cachedWarnings = {};
      }
    }
  }
}

// Inisialisasi awal saat start
loadStorage();

/**
 * Menyimpan config ke disk secara Asynchronous & Debounced (Non-blocking)
 */
function scheduleConfigSave() {
  if (configWriteTimer) clearTimeout(configWriteTimer);
  configWriteTimer = setTimeout(async () => {
    try {
      const dataStr = JSON.stringify(cachedConfigs, null, 2);
      await fs.promises.writeFile(CONFIG_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(CONFIG_BAK, dataStr, 'utf-8');
    } catch (err) {
      console.error('[STORAGE ERROR] Gagal menulis serverConfig.json:', err);
    }
  }, 400); // 400ms debounce
}

/**
 * Menyimpan warnings ke disk secara Asynchronous & Debounced (Non-blocking)
 */
function scheduleWarningsSave() {
  if (warningsWriteTimer) clearTimeout(warningsWriteTimer);
  warningsWriteTimer = setTimeout(async () => {
    try {
      const dataStr = JSON.stringify(cachedWarnings, null, 2);
      await fs.promises.writeFile(WARNINGS_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(WARNINGS_BAK, dataStr, 'utf-8');
    } catch (err) {
      console.error('[STORAGE ERROR] Gagal menulis warnings.json:', err);
    }
  }, 400);
}

/**
 * Menyimpan semua cache secara sinkron seketika saat proses dimatikan (Graceful Shutdown)
 */
function flushStorageSync() {
  if (configWriteTimer) {
    clearTimeout(configWriteTimer);
    configWriteTimer = null;
  }
  if (warningsWriteTimer) {
    clearTimeout(warningsWriteTimer);
    warningsWriteTimer = null;
  }
  try {
    if (cachedConfigs) {
      const dataStr = JSON.stringify(cachedConfigs, null, 2);
      fs.writeFileSync(CONFIG_FILE, dataStr, 'utf-8');
      fs.writeFileSync(CONFIG_BAK, dataStr, 'utf-8');
    }
  } catch (err) {
    console.error('[STORAGE FLUSH ERROR] serverConfig.json:', err);
  }
  try {
    if (cachedWarnings) {
      const dataStr = JSON.stringify(cachedWarnings, null, 2);
      fs.writeFileSync(WARNINGS_FILE, dataStr, 'utf-8');
      fs.writeFileSync(WARNINGS_BAK, dataStr, 'utf-8');
    }
  } catch (err) {
    console.error('[STORAGE FLUSH ERROR] warnings.json:', err);
  }
}

const SafeLRUCache = require('../utils/safeLRUCache.js');

// Cache hasil resolve config per guild dengan LRU terikat (maks 500 guild, TTL 5 menit - Anti Memory Leak)
const resolvedConfigCache = new SafeLRUCache({ maxSize: 500, ttlMs: 5 * 60 * 1000 });

// Konfigurasi Server (Ultra Fast Memory Access)
function getServerConfig(guildId) {
  if (guildId && resolvedConfigCache.has(guildId)) {
    return resolvedConfigCache.get(guildId);
  }
  if (!cachedConfigs) loadStorage();
  const server = (guildId && cachedConfigs[guildId]) || {};

  const resolved = {
    verifyChannel: server.verifyChannel || null,
    verifyRole: server.verifyRole || null,
    verifyRemoveRole: server.verifyRemoveRole || null,
    verifyMessageId: server.verifyMessageId || null,
    verifyMode: server.verifyMode || 'image', // 'image', 'emoji', 'math', 'text', 'direct'
    verifyTitle: server.verifyTitle || null,
    verifyDesc: server.verifyDesc || null,
    verifyFooter: server.verifyFooter || null,
    verifyColor: server.verifyColor || null,
    verifyButtonText: server.verifyButtonText || 'Mulai Verifikasi',
    verifyButtonEmoji: server.verifyButtonEmoji || '🛡️',
    verifyButtonStyle: server.verifyButtonStyle || 'Success',
    verifyMinAccountAgeDays: server.verifyMinAccountAgeDays !== undefined ? Number(server.verifyMinAccountAgeDays) : 0,
    verifyMaxAttempts: server.verifyMaxAttempts !== undefined ? Number(server.verifyMaxAttempts) : 3,
    verifyDmWelcome: server.verifyDmWelcome !== undefined ? Boolean(server.verifyDmWelcome) : false,
    verifyDmMessage:
      server.verifyDmMessage ||
      'Selamat, kamu telah berhasil terverifikasi di server **{server}**! 🎉 Nikmati pengalaman berkomunitas bersama kami.',
    verifyManualChannel: server.verifyManualChannel || null,
    verifyStarterRoles: Array.isArray(server.verifyStarterRoles) ? server.verifyStarterRoles : [],
    verifyRulesContent: server.verifyRulesContent || null,
    verifyAltDetectionEnabled: server.verifyAltDetectionEnabled !== undefined ? server.verifyAltDetectionEnabled : true,
    verifyMinTrustScore: server.verifyMinTrustScore !== undefined ? Number(server.verifyMinTrustScore) : 0,
    verifyStrictMode: server.verifyStrictMode !== undefined ? Boolean(server.verifyStrictMode) : true,
    verifyStats: {
      totalVerified: server.verifyStats?.totalVerified || 0,
      totalFailed: server.verifyStats?.totalFailed || 0,
      totalBlockedAlt: server.verifyStats?.totalBlockedAlt || 0,
      lastVerifiedAt: server.verifyStats?.lastVerifiedAt || null,
      ...(server.verifyStats || {}),
    },
    exemptChannels: server.exemptChannels || [],
    hideChannelsEnabled: server.hideChannelsEnabled || false,
    logChannel: server.logChannel || null,
    logJoinChannel: server.logJoinChannel || null,
    logLeaveChannel: server.logLeaveChannel || null,
    logVerifyChannel: server.logVerifyChannel || null,
    logModChannel: server.logModChannel || null,
    logMsgChannel: server.logMsgChannel || null,
    logVoiceChannel: server.logVoiceChannel || null,
    logServerChannel: server.logServerChannel || null,
    antiInvite: server.antiInvite !== undefined ? server.antiInvite : config.securityDefaults.antiInvite,
    antiSpam: server.antiSpam !== undefined ? server.antiSpam : config.securityDefaults.antiSpam,
    antiRaid: server.antiRaid !== undefined ? server.antiRaid : false,
    antiRaidMinAccountAgeDays: server.antiRaidMinAccountAgeDays !== undefined ? Number(server.antiRaidMinAccountAgeDays) : 3,
    antiRaidMinTrustScore: server.antiRaidMinTrustScore !== undefined ? Number(server.antiRaidMinTrustScore) : 30,
    antiRaidAction: server.antiRaidAction || 'timeout', // 'timeout', 'kick', 'alert'
    antiRaidJoinThreshold: server.antiRaidJoinThreshold !== undefined ? Number(server.antiRaidJoinThreshold) : 8,
    antiRaidWindowSec: server.antiRaidWindowSec !== undefined ? Number(server.antiRaidWindowSec) : 15,
    antiRaidAutoLockdown: server.antiRaidAutoLockdown !== undefined ? Boolean(server.antiRaidAutoLockdown) : false,
    antiMassMention: server.antiMassMention !== undefined ? server.antiMassMention : true,
    antiPhishing: server.antiPhishing !== undefined ? server.antiPhishing : true,
    antiDuplicateSpam: server.antiDuplicateSpam !== undefined ? server.antiDuplicateSpam : true,
    antiBadwords: server.antiBadwords !== undefined ? server.antiBadwords : false,
    badwordsList: Array.isArray(server.badwordsList) ? server.badwordsList : [],
    antiInviteWhitelist: Array.isArray(server.antiInviteWhitelist) ? server.antiInviteWhitelist : [],
    autoModStrikeEscalation: server.autoModStrikeEscalation !== undefined ? Boolean(server.autoModStrikeEscalation) : true,
    starboardEnabled: server.starboardEnabled !== undefined ? Boolean(server.starboardEnabled) : false,
    starboardChannel: server.starboardChannel || null,
    starboardThreshold: server.starboardThreshold !== undefined ? Number(server.starboardThreshold) : 3,
    starboardEmoji: server.starboardEmoji || '⭐',
    starboardSelfStar: server.starboardSelfStar !== undefined ? Boolean(server.starboardSelfStar) : false,
    chatDropEnabled: server.chatDropEnabled !== undefined ? Boolean(server.chatDropEnabled) : false,
    chatDropInterval: server.chatDropInterval !== undefined ? Number(server.chatDropInterval) : 35,
    chatDropCooldownSec: server.chatDropCooldownSec !== undefined ? Number(server.chatDropCooldownSec) : 600,
    chatDropDurationSec: server.chatDropDurationSec !== undefined ? Math.max(15, Math.min(300, Number(server.chatDropDurationSec) || 60)) : 60,
    chatDropMode: ['all', 'fastest', 'party', 'challenge'].includes(server.chatDropMode) ? server.chatDropMode : 'all',
    chatDropMultiplier: [1, 1.5, 2].includes(Number(server.chatDropMultiplier)) ? Number(server.chatDropMultiplier) : 1,
    chatDropAutoClean: server.chatDropAutoClean !== undefined ? Boolean(server.chatDropAutoClean) : true,
    chatDropMinUsers: server.chatDropMinUsers !== undefined ? Math.max(1, Math.min(10, Number(server.chatDropMinUsers) || 1)) : 1,
    chatDropChannels: Array.isArray(server.chatDropChannels) ? server.chatDropChannels : [],
    wordChainChannel: server.wordChainChannel || null,
    confessionEnabled: server.confessionEnabled !== undefined ? Boolean(server.confessionEnabled) : false,
    confessionChannel: server.confessionChannel || null,
    confessionPanelChannel: server.confessionPanelChannel || null,
    confessionPanelMessageId: server.confessionPanelMessageId || null,
    confessionLogChannel: server.confessionLogChannel || null,
    confessionCooldownSec: server.confessionCooldownSec !== undefined ? Number(server.confessionCooldownSec) : 60,
    confessionReplyCooldownSec: server.confessionReplyCooldownSec !== undefined ? Number(server.confessionReplyCooldownSec) : 15,
    confessionAllowReplies: server.confessionAllowReplies !== undefined ? Boolean(server.confessionAllowReplies) : true,
    confessionStickyPanel: server.confessionStickyPanel !== undefined ? Boolean(server.confessionStickyPanel) : true,
    confessionAllowPing: server.confessionAllowPing !== undefined ? Boolean(server.confessionAllowPing) : true,
    confessionDmNotify: server.confessionDmNotify !== undefined ? Boolean(server.confessionDmNotify) : false,
    confessionOptOutUsers: Array.isArray(server.confessionOptOutUsers) ? server.confessionOptOutUsers : [],
    confessionBannedUsers: Array.isArray(server.confessionBannedUsers) ? server.confessionBannedUsers : [],
    trapChannel: server.trapChannel || null,
    trapChannelEnabled: Boolean(server.trapChannelEnabled),
    trapAction: ['timeout', 'kick', 'softban', 'ban'].includes(server.trapAction) ? server.trapAction : 'kick',
    trapDmUser: server.trapDmUser !== undefined ? Boolean(server.trapDmUser) : true,
    trapWhitelistRoles: Array.isArray(server.trapWhitelistRoles) ? server.trapWhitelistRoles : [],
    trapWarningMessageId: server.trapWarningMessageId || null,
    trapStats: server.trapStats && typeof server.trapStats === 'object'
      ? {
          caughtCount: Number(server.trapStats.caughtCount) || 0,
          recent: Array.isArray(server.trapStats.recent) ? server.trapStats.recent : [],
        }
      : { caughtCount: 0, recent: [] },
    tempVoiceMasterChannel: server.tempVoiceMasterChannel || null,
    tempVoiceCategory: server.tempVoiceCategory || null,
    tempVoiceEnabled: server.tempVoiceEnabled !== undefined ? server.tempVoiceEnabled : false,
    voiceDefaultName: server.voiceDefaultName || 'Room {user}',
    voiceDefaultLimit: server.voiceDefaultLimit !== undefined ? Math.max(0, Math.min(99, Number(server.voiceDefaultLimit) || 0)) : 0,
    voiceDefaultBitrate: server.voiceDefaultBitrate !== undefined ? Math.max(8000, Math.min(384000, Number(server.voiceDefaultBitrate) || 64000)) : 64000,
    voicePanelTitle: server.voicePanelTitle || null,
    voicePanelDesc: server.voicePanelDesc || null,
    voicePanelFooter: server.voicePanelFooter || 'Temp Voice • Room otomatis terhapus saat seluruh peserta keluar.',
    voicePanelColor: server.voicePanelColor || '#2B2D31',
    welcomeEnabled: server.welcomeEnabled !== undefined ? server.welcomeEnabled : false,
    welcomeChannel: server.welcomeChannel || null,
    welcomeMode: server.welcomeMode || 'embed', // 'embed', 'card', 'both'
    welcomeMessage: server.welcomeMessage || 'Selamat datang {user} di server **{server}**! 🎉',
    welcomeTitle: server.welcomeTitle || '🎉 SELAMAT DATANG!',
    welcomeDescription:
      server.welcomeDescription ||
      'Hai {user}, selamat bergabung di komunitas **{server}**! 🎉\n\n✨ Kamu adalah member ke-**#{memberCount}**\n📜 Silakan baca peraturan server & semoga betah di sini!',
    welcomeColor: server.welcomeColor || '#5865F2',
    welcomeMediaUrl: server.welcomeMediaUrl || null,
    welcomeThumbnail: server.welcomeThumbnail || 'member_avatar', // 'member_avatar', 'server_icon', 'none', or custom URL
    welcomeFooter: server.welcomeFooter || '{server} • Selamat Datang!',
    welcomeCardEnabled: server.welcomeCardEnabled !== undefined ? server.welcomeCardEnabled : true,
    welcomeBgPreset: server.welcomeBgPreset || 'galaxy',
    welcomeCustomBg: server.welcomeCustomBg || null,
    welcomeLayout: server.welcomeLayout || 'modern_left',
    welcomeFont: server.welcomeFont || 'modern',
    welcomeSubtitle: server.welcomeSubtitle || 'Selamat bergabung di komunitas kami!',
    welcomeAutoRole: server.welcomeAutoRole || null,
    welcomeDmEnabled: server.welcomeDmEnabled !== undefined ? server.welcomeDmEnabled : false,
    leaveEnabled: server.leaveEnabled !== undefined ? server.leaveEnabled : false,
    leaveChannel: server.leaveChannel || null,
    leaveMode: server.leaveMode || 'embed', // 'embed', 'card', 'both'
    leaveMessage: server.leaveMessage || 'Selamat tinggal **{username}**, semoga harimu menyenangkan! 👋',
    leaveTitle: server.leaveTitle || '👋 SAMPAI JUMPA!',
    leaveDescription:
      server.leaveDescription ||
      '**{username}** baru saja meninggalkan **{server}**.\n\nSisa anggota server saat ini: **{memberCount}** member.\nTerima kasih atas kebersamaannya! 👋',
    leaveColor: server.leaveColor || '#F43F5E',
    leaveMediaUrl: server.leaveMediaUrl || null,
    leaveThumbnail: server.leaveThumbnail || 'member_avatar', // 'member_avatar', 'server_icon', 'none', or custom URL
    leaveFooter: server.leaveFooter || '{server} • Sampai Jumpa!',
    leaveCardEnabled: server.leaveCardEnabled !== undefined ? server.leaveCardEnabled : true,
    leaveBgPreset: server.leaveBgPreset || 'midnight',
    leaveCustomBg: server.leaveCustomBg || null,
    leaveLayout: server.leaveLayout || 'modern_left',
    leaveFont: server.leaveFont || 'modern',
    leaveSubtitle: server.leaveSubtitle || 'Terima kasih telah menjadi bagian dari kami!',
    logCategories: {
      messages: server.logCategories?.messages !== undefined ? server.logCategories.messages : true,
      members: server.logCategories?.members !== undefined ? server.logCategories.members : true,
      voice: server.logCategories?.voice !== undefined ? server.logCategories.voice : false,
      moderation: server.logCategories?.moderation !== undefined ? server.logCategories.moderation : true,
      channels: server.logCategories?.channels !== undefined ? server.logCategories.channels : true,
      roles: server.logCategories?.roles !== undefined ? server.logCategories.roles : true,
      server: server.logCategories?.server !== undefined ? server.logCategories.server : true,
      ...(server.logCategories || {}),
    },
    ticketPanelChannel: server.ticketPanelChannel || null,
    ticketCategory: server.ticketCategory || null,
    ticketStaffRole: server.ticketStaffRole || null,
    ticketMessageId: server.ticketMessageId || null,
    ticketAutoCloseEnabled: server.ticketAutoCloseEnabled !== undefined ? Boolean(server.ticketAutoCloseEnabled) : false,
    ticketInactivityRemindHours: server.ticketInactivityRemindHours !== undefined ? Number(server.ticketInactivityRemindHours) : 24,
    ticketAutoCloseHours: server.ticketAutoCloseHours !== undefined ? Number(server.ticketAutoCloseHours) : 48,
    ticketTitle: server.ticketTitle || '📩 Pusat Layanan & Tiket Bantuan Server',
    ticketDesc: server.ticketDesc || null,
    ticketFooter: server.ticketFooter || null,
    ticketColor: server.ticketColor || config.colors.primary,
    ticketInsideTitle: server.ticketInsideTitle || null,
    ticketInsideDesc: server.ticketInsideDesc || null,
    ticketInsideFooter: server.ticketInsideFooter || null,
    suggestionFormChannel: server.suggestionFormChannel || null,
    suggestionChannel: server.suggestionChannel || null,
    suggestionStaffChannel: server.suggestionStaffChannel || null,
    suggestionStaffRole: server.suggestionStaffRole || null,
    suggestionAutoThread: server.suggestionAutoThread !== undefined ? server.suggestionAutoThread : true,
    suggestionDirectVote: server.suggestionDirectVote !== undefined ? server.suggestionDirectVote : false,
    suggestionAllowAnonymous: server.suggestionAllowAnonymous !== undefined ? server.suggestionAllowAnonymous : true,
    suggestionNotifyAuthor: server.suggestionNotifyAuthor !== undefined ? server.suggestionNotifyAuthor : true,
    suggestionUpvoteThreshold: server.suggestionUpvoteThreshold !== undefined ? Number(server.suggestionUpvoteThreshold) : 5,
    suggestionFormMessageId: server.suggestionFormMessageId || null,
    suggestionMessageId: server.suggestionMessageId || null,
    suggestionCooldownSec: server.suggestionCooldownSec !== undefined ? Number(server.suggestionCooldownSec) : 30,
    suggestionPreventSelfVote: Boolean(server.suggestionPreventSelfVote),
    suggestionCleanChannel: Boolean(server.suggestionCleanChannel),
    gameEnabled: server.gameEnabled !== undefined ? server.gameEnabled : true,
    gameOnlyInChannels: server.gameOnlyInChannels !== undefined ? server.gameOnlyInChannels : false,
    gameChannels: server.gameChannels || [],
    reportChannel: server.reportChannel || null,
    reportStaffRole: server.reportStaffRole || null,
    reportTitle: server.reportTitle || '🚨 Laporan Pelanggaran Member',
    reportDesc: server.reportDesc || 'Sebuah pengaduan pelanggaran telah diajukan dan membutuhkan penanganan staf moderator.',
    reportFooter: server.reportFooter || '{server} • Silhouette Report System',
    reportColor: server.reportColor || '#EF4444',
    reportAutoThread: server.reportAutoThread !== undefined ? server.reportAutoThread : false,
    reportNotifyReporter: server.reportNotifyReporter !== undefined ? server.reportNotifyReporter : true,
    reportPingStaff: server.reportPingStaff !== undefined ? server.reportPingStaff : true,
    levelingEnabled: server.levelingEnabled !== undefined ? server.levelingEnabled : false,
    levelingChannel: server.levelingChannel || null,
    levelingChannelMode: server.levelingChannelMode || 'current',
    levelingCardMode: ['embed', 'text'].includes(server.levelingCardMode) ? server.levelingCardMode : 'embed',
    levelingMessage: server.levelingMessage || 'Selamat {user}, Anda naik ke **Level {level}** ({tier_name}).',
    levelingTitle: server.levelingTitle || 'Naik Level • Level {level}',
    levelingFooter: server.levelingFooter || '{guild} • Sistem Leveling',
    levelingColor: server.levelingColor || '#2B2D31',
    levelingMinXp: server.levelingMinXp !== undefined ? Number(server.levelingMinXp) : 15,
    levelingMaxXp: server.levelingMaxXp !== undefined ? Number(server.levelingMaxXp) : 25,
    levelingCooldownSec: server.levelingCooldownSec !== undefined ? Number(server.levelingCooldownSec) : 60,
    levelingVoiceEnabled: server.levelingVoiceEnabled !== undefined ? server.levelingVoiceEnabled : true,
    levelingVoiceXpPerMin: server.levelingVoiceXpPerMin !== undefined ? Number(server.levelingVoiceXpPerMin) : 10,
    levelingEcosystemXpEnabled: server.levelingEcosystemXpEnabled !== undefined ? Boolean(server.levelingEcosystemXpEnabled) : true,
    levelingCoinBonusEnabled: server.levelingCoinBonusEnabled !== undefined ? Boolean(server.levelingCoinBonusEnabled) : true,
    levelingCoinBonusBase: server.levelingCoinBonusBase !== undefined ? Math.max(0, Number(server.levelingCoinBonusBase) || 0) : 100,
    levelingGlobalMultiplier: server.levelingGlobalMultiplier !== undefined ? Number(server.levelingGlobalMultiplier) : 1,
    levelingExemptChannels: Array.isArray(server.levelingExemptChannels) ? server.levelingExemptChannels : [],
    levelingExemptRoles: Array.isArray(server.levelingExemptRoles) ? server.levelingExemptRoles : [],
    levelingRoleRewards: server.levelingRoleRewards && typeof server.levelingRoleRewards === 'object' ? server.levelingRoleRewards : {},
    levelingMultipliers: server.levelingMultipliers && typeof server.levelingMultipliers === 'object' ? server.levelingMultipliers : {},
    levelingStackRoles: server.levelingStackRoles !== undefined ? server.levelingStackRoles : true,
    adminRole: server.adminRole || null,
    modRole: server.modRole || null,
    staffRoles: Array.isArray(server.staffRoles) ? server.staffRoles : [],
    logRestrictedAttempts: server.logRestrictedAttempts !== undefined ? server.logRestrictedAttempts : true,
    allowRestrictedRequests: server.allowRestrictedRequests !== undefined ? server.allowRestrictedRequests : true,
    antiNukeEnabled: server.antiNukeEnabled !== undefined ? server.antiNukeEnabled : true,
    antiNukePunishment: ['quarantine', 'kick', 'ban'].includes(server.antiNukePunishment) ? server.antiNukePunishment : 'quarantine',
    antiNukeAutoPanic: server.antiNukeAutoPanic !== undefined ? server.antiNukeAutoPanic : true,
    antiNukeDmOwner: server.antiNukeDmOwner !== undefined ? server.antiNukeDmOwner : true,
    antiNukeBlockBots: server.antiNukeBlockBots !== undefined ? Boolean(server.antiNukeBlockBots) : true,
    antiNukeAntiWebhook: server.antiNukeAntiWebhook !== undefined ? Boolean(server.antiNukeAntiWebhook) : true,
    antiNukeAntiRoleEscalate: server.antiNukeAntiRoleEscalate !== undefined ? Boolean(server.antiNukeAntiRoleEscalate) : true,
    antiNukeWhitelist: Array.isArray(server.antiNukeWhitelist) ? server.antiNukeWhitelist : [],
    antiNukeWhitelistRoles: Array.isArray(server.antiNukeWhitelistRoles) ? server.antiNukeWhitelistRoles : [],
    antiNukeLimits: {
      channelDelete: server.antiNukeLimits?.channelDelete !== undefined ? Number(server.antiNukeLimits.channelDelete) : 3,
      roleDelete: server.antiNukeLimits?.roleDelete !== undefined ? Number(server.antiNukeLimits.roleDelete) : 3,
      banAdd: server.antiNukeLimits?.banAdd !== undefined ? Number(server.antiNukeLimits.banAdd) : 3,
      kickMember: server.antiNukeLimits?.kickMember !== undefined ? Number(server.antiNukeLimits.kickMember) : 3,
      channelCreate: server.antiNukeLimits?.channelCreate !== undefined ? Number(server.antiNukeLimits.channelCreate) : 4,
      roleCreate: server.antiNukeLimits?.roleCreate !== undefined ? Number(server.antiNukeLimits.roleCreate) : 4,
      webhookCreate: server.antiNukeLimits?.webhookCreate !== undefined ? Number(server.antiNukeLimits.webhookCreate) : 2,
      windowSec: server.antiNukeLimits?.windowSec !== undefined ? Number(server.antiNukeLimits.windowSec) : 15,
      ...(server.antiNukeLimits || {}),
    },
    antiNukePanicActive: Boolean(server.antiNukePanicActive),
    antiNukePanicSnapshot: Array.isArray(server.antiNukePanicSnapshot) ? server.antiNukePanicSnapshot : [],
    antiNukeStats: server.antiNukeStats && typeof server.antiNukeStats === 'object'
      ? {
          blockedCount: Number(server.antiNukeStats.blockedCount) || 0,
          recent: Array.isArray(server.antiNukeStats.recent) ? server.antiNukeStats.recent : [],
        }
      : { blockedCount: 0, recent: [] },
    ...server,
  };

  if (guildId) {
    resolvedConfigCache.set(guildId, resolved);
  }
  return resolved;
}

let prismaClientInstance = null;
function getPrisma() {
  if (!prismaClientInstance) {
    try {
      const { prisma } = require('../utils/db/prismaClient.js');
      prismaClientInstance = prisma;
    } catch (_) {}
  }
  return prismaClientInstance;
}

function updateServerConfig(guildId, updates) {
  if (!cachedConfigs) loadStorage();
  cachedConfigs[guildId] = {
    ...(cachedConfigs[guildId] || {}),
    ...updates,
  };
  if (guildId) {
    resolvedConfigCache.delete(guildId);
  }
  scheduleConfigSave();

  // Sinkronisasi Asynchronous ke Basis Data Prisma (Single Source of Truth)
  if (guildId) {
    (async () => {
      try {
        const prisma = getPrisma();
        if (!prisma) return;

        await prisma.guild.upsert({
          where: { id: guildId },
          update: {},
          create: { id: guildId },
        });

        const currentSettings = await prisma.guildSettings.findUnique({ where: { guildId } }).catch(() => null);
        let existingConfigObj = {};
        if (currentSettings?.configJson) {
          try {
            existingConfigObj = JSON.parse(currentSettings.configJson);
          } catch (_) {}
        }

        const mergedConfigJson = JSON.stringify({ ...existingConfigObj, ...updates });

        const relationalUpdates = {
          configJson: mergedConfigJson,
        };

        if (updates.logModChannel !== undefined || updates.logChannel !== undefined) {
          relationalUpdates.logChannel = updates.logModChannel || updates.logChannel || null;
        }
        if (updates.verifyChannel !== undefined) relationalUpdates.verifyChannel = updates.verifyChannel || null;
        if (updates.verifyRole !== undefined) relationalUpdates.verifyRole = updates.verifyRole || null;
        if (updates.ticketCategory !== undefined) relationalUpdates.ticketCategory = updates.ticketCategory || null;
        if (updates.ticketStaffRole !== undefined) relationalUpdates.ticketStaffRole = updates.ticketStaffRole || null;
        if (updates.levelRolesJson !== undefined) {
          relationalUpdates.levelRolesJson = typeof updates.levelRolesJson === 'string'
            ? updates.levelRolesJson
            : JSON.stringify(updates.levelRolesJson);
        }
        if (updates.xpMultiplier !== undefined) relationalUpdates.xpMultiplier = Number(updates.xpMultiplier) || 1.0;

        await prisma.guildSettings.upsert({
          where: { guildId },
          update: relationalUpdates,
          create: {
            guildId,
            ...relationalUpdates,
          },
        });
      } catch (err) {
        console.warn(`[STORAGE PRISMA SYNC WARN] Gagal sinkronisasi config guild ${guildId} ke Prisma:`, err.message);
      }
    })();
  }

  return cachedConfigs[guildId];
}

/**
 * Memuat dan menyelaraskan konfigurasi dari Prisma saat inisialisasi bot
 */
async function preloadConfigsFromPrisma() {
  try {
    const prisma = getPrisma();
    if (!prisma) return;

    const settingsList = await prisma.guildSettings.findMany();
    if (!cachedConfigs) loadStorage();

    for (const row of settingsList) {
      let parsed = {};
      if (row.configJson) {
        try {
          parsed = JSON.parse(row.configJson);
        } catch (_) {}
      }
      if (row.logChannel) parsed.logChannel = row.logChannel;
      if (row.verifyChannel) parsed.verifyChannel = row.verifyChannel;
      if (row.verifyRole) parsed.verifyRole = row.verifyRole;
      if (row.ticketCategory) parsed.ticketCategory = row.ticketCategory;
      if (row.ticketStaffRole) parsed.ticketStaffRole = row.ticketStaffRole;
      if (row.xpMultiplier !== undefined && row.xpMultiplier !== null) parsed.xpMultiplier = row.xpMultiplier;

      cachedConfigs[row.guildId] = {
        ...(cachedConfigs[row.guildId] || {}),
        ...parsed,
      };
      resolvedConfigCache.delete(row.guildId);
    }
    console.log(`[DatabaseConfig] 🔄 Berhasil menyelaraskan ${settingsList.length} konfigurasi guild dari Prisma.`);
  } catch (err) {
    console.warn('[DatabaseConfig] Preload configs dari Prisma dilewati:', err.message);
  }
}

// Sistem Warning Member (Ultra Fast Memory Access)
function getWarnings(guildId, userId) {
  if (!cachedWarnings) loadStorage();
  if (!cachedWarnings[guildId]) return [];
  if (userId) {
    return cachedWarnings[guildId][userId] || [];
  }
  return cachedWarnings[guildId];
}

function addWarning(guildId, userId, warningData) {
  if (!cachedWarnings) loadStorage();
  if (!cachedWarnings[guildId]) cachedWarnings[guildId] = {};
  if (!cachedWarnings[guildId][userId]) cachedWarnings[guildId][userId] = [];

  const newWarning = {
    id: Date.now().toString(36) + Math.random().toString(36).substring(2, 5),
    ...warningData,
    timestamp: new Date().toISOString(),
  };

  cachedWarnings[guildId][userId].push(newWarning);
  scheduleWarningsSave();
  return newWarning;
}

function removeWarning(guildId, userId, warnId) {
  if (!cachedWarnings) loadStorage();
  if (!cachedWarnings[guildId] || !cachedWarnings[guildId][userId]) return false;

  const originalLength = cachedWarnings[guildId][userId].length;
  cachedWarnings[guildId][userId] = cachedWarnings[guildId][userId].filter((w) => w.id !== warnId);
  const isRemoved = cachedWarnings[guildId][userId].length < originalLength;

  if (isRemoved) {
    scheduleWarningsSave();
  }
  return isRemoved;
}

module.exports = {
  getServerConfig,
  updateServerConfig,
  getWarnings,
  addWarning,
  removeWarning,
  flushStorageSync,
  preloadConfigsFromPrisma,
};
