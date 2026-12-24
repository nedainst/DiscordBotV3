const express = require('express');
const path = require('path');
const fs = require('fs');
const {
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../config/database.js');
const { generateWelcomeCard } = require('../utils/welcomeCard.js');
const { buildGreetingPayload } = require('../utils/greetingManager.js');
const { getTicketsByGuild, updateTicket } = require('../utils/ticketManager.js');
const { getGiveawaysByGuild, createGiveaway, getGiveaway, updateGiveaway, pickRandomWinners, endGiveaway } = require('../utils/giveawayManager.js');
const { getSuggestionsByGuild, getSuggestion, updateSuggestion } = require('../utils/suggestionManager.js');
const {
  getPanelsByGuild,
  getPanel,
  createPanel,
  updatePanel,
  deletePanel,
  duplicatePanel,
  publishPanel,
  unpublishPanel,
  validateRoleManageable,
  buildPanelPayload,
  parseAndResolveEmoji,
  syncLivePanelMessage,
} = require('../utils/reactionRoleManager.js');
const { LogManager } = require('../utils/logManager.js');
const config = require('../config.json');

const cookieParser = require('cookie-parser');
const {
  createSession,
  getSession,
  destroySession,
  attachUserSession,
  requireAuth,
  requireGuildAdmin,
  requireSystemAdmin,
} = require('./auth.js');
const { generalLimiter, sensitiveActionLimiter } = require('./rateLimiter.js');
const { validateSafeUrl } = require('../utils/security/ssrfGuard.js');
const { validateEmbedPayload } = require('../utils/embedValidator.js');
const { communityManager } = require('../utils/communityManager.js');
const { levelAchievementManager } = require('../utils/levelAchievementManager.js');
const { giveawayEventManager } = require('../utils/giveawayEventManager.js');
const { rpgCraftingManager } = require('../utils/rpgCraftingManager.js');
const { automationEngine } = require('../utils/automationEngine.js');
const { integrationHub } = require('../utils/integrationHub.js');
const analyticsService = require('../utils/analyticsService.js');
const healthMonitor = require('../utils/healthMonitor.js');
const backupService = require('../utils/backupService.js');
const { messageRenderer } = require('../utils/messages/messageRenderer.js');
const placeholderEngine = require('../utils/messages/placeholderEngine.js');

/**
 * Membuat instance Express Web Dashboard App
 * @param {import('discord.js').Client} client
 */
function createDashboardApp(client) {
  const app = express();

  // Folder Penyimpanan File Upload Kustom (Latar Belakang Kartu)
  const uploadsDir = path.join(__dirname, 'public', 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  // Middleware Global Keamanan & Sesi
  app.use(cookieParser());
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));
  app.use(express.static(path.join(__dirname, 'public'), { index: false }));
  app.use(attachUserSession);
  app.use('/api', generalLimiter);

  // ==========================================
  // DISCORD OAUTH2 AUTHENTICATION ENDPOINTS
  // ==========================================

  // 1. Inisiasi Login OAuth2 Discord
  app.get('/api/auth/login', (req, res) => {
    const clientId = process.env.CLIENT_ID || client.user?.id;
    const clientSecret = process.env.DISCORD_CLIENT_SECRET;
    const port = process.env.PORT || process.env.SERVER_PORT || 3000;
    const host = process.env.DASHBOARD_URL || `http://localhost:${port}`;
    const redirectUri = `${host}/api/auth/callback`;

    if (!clientId) {
      return res.status(500).json({ error: 'CLIENT_ID belum disetel di file .env.' });
    }

    // Jika DISCORD_CLIENT_SECRET belum disetel, izinkan mode pengembangan (Dev Mode)
    if (!clientSecret) {
      if (process.env.NODE_ENV !== 'production') {
        const devSession = createSession(
          {
            id: process.env.OWNER_ID || client.application?.owner?.id || 'dev_admin',
            username: 'Administrator (Dev)',
            discriminator: '0000',
            avatar: null,
          },
          client.guilds.cache.map((g) => ({
            id: g.id,
            name: g.name,
            icon: null,
            owner: true,
            permissions: '8', // Administrator
          }))
        );

        res.cookie('bot_dashboard_session', devSession.id, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });

        console.log('[DASHBOARD AUTH] ⚠️ Login Dev Mode otomatis digunakan karena DISCORD_CLIENT_SECRET belum disetel.');
        return res.redirect('/');
      } else {
        return res.status(500).send('DISCORD_CLIENT_SECRET wajib disetel di file .env untuk mode produksi.');
      }
    }

    const discordAuthUrl = `https://discord.com/oauth2/authorize?client_id=${clientId}&response_type=code&redirect_uri=${encodeURIComponent(
      redirectUri
    )}&scope=identify%20guilds`;

    res.redirect(discordAuthUrl);
  });

  // 2. OAuth2 Callback Handler
  app.get('/api/auth/callback', async (req, res) => {
    const { code } = req.query;
    if (!code) {
      return res.redirect('/?auth_error=no_code');
    }

    const clientId = process.env.CLIENT_ID || client.user?.id;
    const clientSecret = process.env.DISCORD_CLIENT_SECRET;
    const port = process.env.PORT || process.env.SERVER_PORT || 3000;
    const host = process.env.DASHBOARD_URL || `http://localhost:${port}`;
    const redirectUri = `${host}/api/auth/callback`;

    try {
      const tokenRes = await fetch('https://discord.com/api/v10/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          grant_type: 'authorization_code',
          code: String(code),
          redirect_uri: redirectUri,
        }),
      });

      if (!tokenRes.ok) {
        const errText = await tokenRes.text();
        console.error('[OAUTH2 TOKEN EXCHANGE FAILED]', errText);
        return res.redirect('/?auth_error=token_failed');
      }

      const tokenData = await tokenRes.json();
      const accessToken = tokenData.access_token;

      // Ambil data user
      const userRes = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const userData = await userRes.json();

      // Ambil data guild user
      const guildsRes = await fetch('https://discord.com/api/v10/users/@me/guilds', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const guildsData = await guildsRes.json();

      const session = createSession(userData, guildsData);

      res.cookie('bot_dashboard_session', session.id, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 7 * 24 * 60 * 60 * 1000,
        sameSite: 'lax',
      });

      res.redirect('/');
    } catch (err) {
      console.error('[OAUTH2 CALLBACK EXCEPTION]', err);
      res.redirect('/?auth_error=server_error');
    }
  });

  // 3. Status Sesi Pengguna Saat Ini
  app.get('/api/auth/me', (req, res) => {
    if (!req.user) {
      return res.json({ authenticated: false, user: null });
    }

    const manageableGuilds = req.user.guilds
      .filter((g) => g.isAdmin && client.guilds.cache.has(g.id))
      .map((g) => {
        const botGuild = client.guilds.cache.get(g.id);
        return {
          id: g.id,
          name: g.name,
          icon: g.icon,
          memberCount: botGuild ? botGuild.memberCount : 0,
        };
      });

    res.json({
      authenticated: true,
      user: {
        userId: req.user.userId,
        username: req.user.username,
        discriminator: req.user.discriminator,
        avatar: req.user.avatar,
        guilds: manageableGuilds,
      },
    });
  });

  // 4. Logout Sesi
  app.post('/api/auth/logout', (req, res) => {
    const token = req.cookies?.bot_dashboard_session;
    if (token) {
      destroySession(token);
    }
    res.clearCookie('bot_dashboard_session');
    res.json({ success: true, message: 'Berhasil logout' });
  });

  // ==========================================
  // API ENDPOINTS
  // ==========================================

  // 0. Production Healthcheck Endpoint (Docker, Railway, UptimeRobot, Render)
  app.get(['/health', '/ping'], (req, res) => {
    const isBotReady = Boolean(client && client.isReady());
    res.status(isBotReady ? 200 : 503).json({
      status: isBotReady ? 'ok' : 'initializing',
      uptime: Math.floor(process.uptime()),
      botTag: client?.user?.tag || null,
      wsPing: client?.ws?.ping >= 0 ? client.ws.ping : null,
      guilds: client?.guilds?.cache?.size || 0,
      timestamp: new Date().toISOString(),
    });
  });

  // 1. Status Umum Bot & Sistem
  app.get('/api/status', (req, res) => {
    const memUsage = process.memoryUsage();
    const uptimeSec = Math.floor(process.uptime());

    const days = Math.floor(uptimeSec / 86400);
    const hours = Math.floor((uptimeSec % 86400) / 3600);
    const minutes = Math.floor((uptimeSec % 3600) / 60);
    const seconds = uptimeSec % 60;
    const uptimeFormatted = `${days > 0 ? days + 'h ' : ''}${hours > 0 ? hours + 'j ' : ''}${minutes}m ${seconds}s`;

    let totalMembers = 0;
    client.guilds.cache.forEach((g) => (totalMembers += g.memberCount || 0));

    res.json({
      online: Boolean(client.isReady()),
      tag: client.user?.tag || 'TestBot#0000',
      id: client.user?.id || '',
      avatar: client.user?.displayAvatarURL({ dynamic: true }) || '',
      ping: Math.round(client.ws.ping) || 0,
      uptime: uptimeFormatted,
      ramMb: (memUsage.rss / 1024 / 1024).toFixed(1),
      heapUsedMb: (memUsage.heapUsed / 1024 / 1024).toFixed(1),
      guildsCount: client.guilds.cache.size,
      totalMembers,
    });
  });

  // 2. Daftar Server yang Terhubung dengan Bot (Khusus Server yang Berhak Dikelola Pengguna)
  app.get('/api/guilds', requireAuth, (req, res) => {
    const user = req.user;
    const botOwnerId = process.env.OWNER_ID || client.application?.owner?.id;
    const isOwner = botOwnerId && user.userId === botOwnerId;

    const list = client.guilds.cache
      .filter((g) => {
        if (isOwner) return true; // Owner bot dapat mengelola semua server
        const userGuild = user.guilds.find((ug) => ug.id === g.id);
        return userGuild && userGuild.isAdmin;
      })
      .map((g) => ({
        id: g.id,
        name: g.name,
        icon: g.iconURL({ dynamic: true }) || '',
        memberCount: g.memberCount,
        ownerId: g.ownerId,
      }));
    res.json(list);
  });

  // ==========================================
  // INBOUND WEBHOOK INGESTION PIPELINE (PUBLIC ENDPOINT)
  // ==========================================
  app.post('/api/webhooks/incoming/:endpointId', async (req, res) => {
    try {
      const result = await integrationHub.processInboundWebhook(
        req.params.endpointId,
        req.headers,
        req.body,
        client
      );
      res.json(result);
    } catch (err) {
      const status = err.message.includes('Invalid HMAC') || err.message.includes('tanda tangan') ? 401 : 400;
      res.status(status).json({ success: false, error: err.message });
    }
  });

  // 🛡️ SECURITY GUARD: Wajib izin Administrator / Manage Guild untuk seluruh rute /api/guild/:guildId/*
  app.use('/api/guild/:guildId', requireGuildAdmin(client));

  // 3. Detail Server (Channels, Roles, Current Configuration)
  app.get('/api/guild/:guildId', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);

    if (!guild) {
      return res.status(404).json({ error: 'Server tidak ditemukan atau bot belum masuk ke server ini.' });
    }

    try {
      // Ambil daftar text channels
      const textChannels = guild.channels.cache
        .filter((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement)
        .map((c) => ({ id: c.id, name: c.name, parentId: c.parentId }));

      // Ambil daftar voice channels
      const voiceChannels = guild.channels.cache
        .filter((c) => c.type === ChannelType.GuildVoice)
        .map((c) => ({ id: c.id, name: c.name, parentId: c.parentId }));

      // Ambil kategori channels
      const categories = guild.channels.cache
        .filter((c) => c.type === ChannelType.GuildCategory)
        .map((c) => ({ id: c.id, name: c.name }));

      // Ambil daftar role (selain @everyone)
      const botMember = guild.members.me;
      const roles = guild.roles.cache
        .filter((r) => r.id !== guild.roles.everyone.id)
        .sort((a, b) => b.position - a.position)
        .map((r) => ({
          id: r.id,
          name: r.name,
          color: r.hexColor,
          position: r.position,
          memberCount: r.members.size,
          isHigherThanBot: botMember ? r.position >= botMember.roles.highest.position : false,
          permissions: {
            admin: r.permissions.has(PermissionFlagsBits.Administrator),
            manageGuild: r.permissions.has(PermissionFlagsBits.ManageGuild),
            manageMessages: r.permissions.has(PermissionFlagsBits.ManageMessages),
            kickMembers: r.permissions.has(PermissionFlagsBits.KickMembers),
            banMembers: r.permissions.has(PermissionFlagsBits.BanMembers),
          },
        }));

      const serverConfig = getServerConfig(guild.id);

      res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.json({
        id: guild.id,
        name: guild.name,
        icon: guild.iconURL({ dynamic: true }) || '',
        memberCount: guild.memberCount,
        channels: {
          text: textChannels,
          voice: voiceChannels,
          categories: categories,
        },
        textChannels,
        voiceChannels,
        categories,
        roles,
        config: serverConfig,
      });
    } catch (err) {
      console.error('[API GUILD DETAIL ERROR]', err);
      res.status(500).json({ error: 'Gagal mengambil detail server' });
    }
  });

  // 3a. Overview Statistik Guild & Log Aktivitas Terkini
  app.get('/api/guild/:guildId/overview', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    try {
      const { prisma } = require('../utils/db/prismaClient.js');

      // Hitung metrik modul aktif
      const allModules = Array.from(client.moduleManager?.modules?.values() || []);
      let activeModulesCount = 0;
      for (const m of allModules) {
        const isEnabled = await client.moduleManager.isModuleEnabled(guildId, m.name);
        if (isEnabled) activeModulesCount++;
      }

      // Hitung total kasus moderasi & tiket
      const [casesCount, ticketsCount, auditLogs] = await Promise.all([
        prisma.moderationCase.count({ where: { guildId } }).catch(() => 0),
        prisma.ticket.count({ where: { guildId } }).catch(() => 0),
        prisma.auditLogEntry.findMany({
          where: { guildId },
          orderBy: { createdAt: 'desc' },
          take: 6,
          select: {
            id: true,
            actorId: true,
            action: true,
            detailsJson: true,
            createdAt: true
          }
        }).catch(() => [])
      ]);

      const textChannelsCount = typeof guild.channels?.cache?.filter === 'function'
        ? guild.channels.cache.filter((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement).size
        : 0;
      const voiceChannelsCount = typeof guild.channels?.cache?.filter === 'function'
        ? guild.channels.cache.filter((c) => c.type === ChannelType.GuildVoice).size
        : 0;
      const rolesCount = Math.max(0, (guild.roles?.cache?.size || 0) - 1); // minus @everyone

      res.json({
        guild: {
          id: guild.id,
          name: guild.name,
          icon: guild.iconURL({ dynamic: true }) || '',
          memberCount: guild.memberCount,
          ownerId: guild.ownerId,
        },
        stats: {
          textChannelsCount,
          voiceChannelsCount,
          rolesCount,
          activeModulesCount,
          totalModulesCount: allModules.length,
          casesCount,
          ticketsCount,
        },
        recentAuditLogs: auditLogs.map(log => {
          let details = {};
          try { details = JSON.parse(log.detailsJson || '{}'); } catch (_) { }
          return {
            id: log.id,
            actorId: log.actorId,
            action: log.action,
            details,
            createdAt: log.createdAt
          };
        })
      });
    } catch (err) {
      console.error('[API GUILD OVERVIEW ERROR]', err);
      res.status(500).json({ error: 'Gagal mengambil data ringkasan server' });
    }
  });

  // 3b. Daftar Status Modul Server
  app.get('/api/guild/:guildId/modules', async (req, res) => {
    const { guildId } = req.params;
    if (!client.moduleManager) {
      return res.status(500).json({ error: 'ModuleManager belum diinisialisasi' });
    }

    try {
      const moduleList = [];
      for (const mod of client.moduleManager.modules.values()) {
        const enabled = await client.moduleManager.isModuleEnabled(guildId, mod.name);
        moduleList.push({
          name: mod.name,
          displayName: mod.displayName,
          version: mod.version,
          description: mod.description,
          commands: mod.commands,
          enabled
        });
      }

      res.json({ guildId, modules: moduleList });
    } catch (err) {
      console.error('[API MODULES LIST ERROR]', err);
      res.status(500).json({ error: 'Gagal mengambil daftar modul server' });
    }
  });

  // 3c. Toggle Status Modul Server (Aktif/Nonaktif)
  app.post('/api/guild/:guildId/modules/:moduleName/toggle', sensitiveActionLimiter, async (req, res) => {
    const { guildId, moduleName } = req.params;
    const { enabled } = req.body;

    if (!client.moduleManager || !client.moduleManager.modules.has(moduleName)) {
      return res.status(404).json({ error: `Modul '${moduleName}' tidak ditemukan dalam bot.` });
    }

    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ error: 'Parameter enabled (boolean true/false) diperlukan.' });
    }

    try {
      await client.moduleManager.setModuleStatus(guildId, moduleName, enabled, req.user.userId);
      res.json({
        success: true,
        guildId,
        moduleName,
        enabled,
        message: `Modul '${moduleName}' berhasil ${enabled ? 'diaktifkan' : 'dinonaktifkan'}!`
      });
    } catch (err) {
      console.error('[API MODULE TOGGLE ERROR]', err);
      res.status(500).json({ error: 'Gagal memperbarui status modul: ' + err.message });
    }
  });

  // 3d. Ambil Konfigurasi Saluran & Peran Server (Aman Tanpa Rahasia)
  app.get('/api/guild/:guildId/channels-roles', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    try {
      const serverConfig = getServerConfig(guildId);

      const textChannels = guild.channels.cache
        .filter((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement)
        .sort((a, b) => a.position - b.position)
        .map((c) => ({ id: c.id, name: c.name, parentId: c.parentId }));

      const categories = guild.channels.cache
        .filter((c) => c.type === ChannelType.GuildCategory)
        .sort((a, b) => a.position - b.position)
        .map((c) => ({ id: c.id, name: c.name }));

      const roles = guild.roles.cache
        .filter((r) => r.id !== guild.roles.everyone.id)
        .sort((a, b) => b.position - a.position)
        .map((r) => ({ id: r.id, name: r.name, color: r.hexColor }));

      res.json({
        channels: {
          text: textChannels,
          categories: categories,
        },
        roles,
        settings: {
          logModChannel: serverConfig.logModChannel || serverConfig.logChannel || '',
          verifyChannel: serverConfig.verifyChannel || '',
          verifyRole: serverConfig.verifyRole || '',
          ticketCategory: serverConfig.ticketCategory || '',
          ticketStaffRole: serverConfig.ticketStaffRole || '',
          modRole: serverConfig.modRole || '',
          adminRole: serverConfig.adminRole || '',
        }
      });
    } catch (err) {
      console.error('[API CHANNELS ROLES GET ERROR]', err);
      res.status(500).json({ error: 'Gagal mengambil pengaturan saluran dan peran' });
    }
  });

  // 3e. Update Konfigurasi Saluran & Peran Server
  app.post('/api/guild/:guildId/channels-roles', sensitiveActionLimiter, async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    try {
      const {
        logModChannel,
        verifyChannel,
        verifyRole,
        ticketCategory,
        ticketStaffRole,
        modRole,
        adminRole
      } = req.body;

      const updates = {};
      if (logModChannel !== undefined) {
        updates.logModChannel = logModChannel || null;
        updates.logChannel = logModChannel || null;
      }
      if (verifyChannel !== undefined) updates.verifyChannel = verifyChannel || null;
      if (verifyRole !== undefined) updates.verifyRole = verifyRole || null;
      if (ticketCategory !== undefined) updates.ticketCategory = ticketCategory || null;
      if (ticketStaffRole !== undefined) updates.ticketStaffRole = ticketStaffRole || null;
      if (modRole !== undefined) updates.modRole = modRole || null;
      if (adminRole !== undefined) updates.adminRole = adminRole || null;

      const updated = updateServerConfig(guildId, updates);

      // Sinkronkan ke database relasional Prisma
      const { prisma } = require('../utils/db/prismaClient.js');
      await prisma.guild.upsert({
        where: { id: guildId },
        update: {},
        create: { id: guildId }
      });

      await prisma.guildSettings.upsert({
        where: { guildId },
        update: {
          logChannel: updates.logModChannel !== undefined ? updates.logModChannel : undefined,
          verifyChannel: updates.verifyChannel !== undefined ? updates.verifyChannel : undefined,
          verifyRole: updates.verifyRole !== undefined ? updates.verifyRole : undefined,
          ticketCategory: updates.ticketCategory !== undefined ? updates.ticketCategory : undefined,
          ticketStaffRole: updates.ticketStaffRole !== undefined ? updates.ticketStaffRole : undefined,
        },
        create: {
          guildId,
          logChannel: updates.logModChannel || null,
          verifyChannel: updates.verifyChannel || null,
          verifyRole: updates.verifyRole || null,
          ticketCategory: updates.ticketCategory || null,
          ticketStaffRole: updates.ticketStaffRole || null,
        }
      });

      // Catat ke Audit Log
      await prisma.auditLogEntry.create({
        data: {
          guildId,
          actorId: req.user.userId,
          action: 'CONFIG_CHANNELS_ROLES_UPDATE',
          detailsJson: JSON.stringify(updates)
        }
      });

      res.json({
        success: true,
        message: 'Pengaturan saluran dan peran berhasil diperbarui!',
        settings: {
          logModChannel: updated.logModChannel,
          verifyChannel: updated.verifyChannel,
          verifyRole: updated.verifyRole,
          ticketCategory: updated.ticketCategory,
          ticketStaffRole: updated.ticketStaffRole,
          modRole: updated.modRole,
          adminRole: updated.adminRole,
        }
      });
    } catch (err) {
      console.error('[API CHANNELS ROLES SAVE ERROR]', err);
      res.status(500).json({ error: 'Gagal menyimpan pengaturan: ' + err.message });
    }
  });

  // 4. Update Konfigurasi Server
  app.post('/api/guild/:guildId/config', (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);

    if (!guild) {
      return res.status(404).json({ error: 'Server tidak ditemukan' });
    }

    try {
      const updates = req.body;
      const updatedConfig = updateServerConfig(guildId, updates);
      res.json({ success: true, message: 'Pengaturan server berhasil disimpan!', config: updatedConfig });
    } catch (err) {
      console.error('[API CONFIG SAVE ERROR]', err);
      res.status(500).json({ error: 'Gagal menyimpan konfigurasi server' });
    }
  });

  // 4b. Jalankan Quick Setup 1-Klik langsung dari Web Dashboard
  app.post('/api/guild/:guildId/quick-setup', sensitiveActionLimiter, async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    try {
      const { executeQuickSetup } = require('../utils/quickSetupManager.js');
      const presetKey = String(req.body?.preset || 'bot_only');
      const result = await executeQuickSetup(guild, presetKey);
      if (!result.success) {
        return res.status(400).json({ success: false, error: result.error });
      }
      res.json({
        success: true,
        message: `Quick Setup (${result.preset.shortLabel}) berhasil diterapkan!`,
        preset: result.preset,
        createdItems: result.createdItems,
        reusedItems: result.reusedItems,
        enabledFeatures: result.enabledFeatures,
        config: getServerConfig(guildId),
      });
    } catch (err) {
      console.error('[API QUICK SETUP ERROR]', err);
      res.status(500).json({ error: 'Gagal menjalankan Quick Setup: ' + err.message });
    }
  });

  // 4c. Pasang Panel Tombol Menfess ke Channel Discord
  app.post('/api/guild/:guildId/deploy-confession', sensitiveActionLimiter, async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const serverConfig = getServerConfig(guildId);
    const channelId = req.body?.channelId || serverConfig.confessionChannel;
    if (!channelId) {
      return res.status(400).json({ error: 'Pilih channel Menfess terlebih dahulu.' });
    }

    const channel = guild.channels.cache.get(channelId) || (await guild.channels.fetch(channelId).catch(() => null));
    if (!channel) return res.status(404).json({ error: 'Channel Menfess tidak ditemukan.' });

    try {
      const { buildConfessionPanel } = require('../utils/confessionManager.js');
      const panel = buildConfessionPanel();
      await channel.send({ embeds: [panel.embed], components: panel.components });
      res.json({ success: true, message: `Panel Menfess berhasil dikirim ke #${channel.name}!` });
    } catch (err) {
      console.error('[API DEPLOY CONFESSION ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim panel Menfess: ' + err.message });
    }
  });

  // 4d. Jatuhkan 1 Peti Harta Karun (Random Chat Drop) ke Channel
  app.post('/api/guild/:guildId/spawn-chatdrop', sensitiveActionLimiter, async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const serverConfig = getServerConfig(guildId);
    const channelId = req.body?.channelId || (serverConfig.chatDropChannels && serverConfig.chatDropChannels[0]);
    if (!channelId) {
      return res.status(400).json({ error: 'Pilih channel target Chat Drop terlebih dahulu.' });
    }

    const channel = guild.channels.cache.get(channelId) || (await guild.channels.fetch(channelId).catch(() => null));
    if (!channel) return res.status(404).json({ error: 'Channel target tidak ditemukan.' });

    try {
      const { spawnChatDrop } = require('../utils/chatDropManager.js');
      const allowedModes = ['fastest', 'party', 'key'];
      const forcedMode = allowedModes.includes(req.body?.mode) ? req.body.mode : null;
      const drop = await spawnChatDrop(channel, guildId, 60, forcedMode);
      if (!drop) return res.status(500).json({ error: 'Gagal menjatuhkan peti harta karun. Periksa izin kirim pesan bot.' });
      res.json({ success: true, message: `${drop.tier.label} (Mode: ${drop.mode}) berhasil dijatuhkan di #${channel.name}!` });
    } catch (err) {
      console.error('[API SPAWN CHATDROP ERROR]', err);
      res.status(500).json({ error: 'Gagal spawn Chat Drop: ' + err.message });
    }
  });

  // 5. Deploy atau Update Panel Verifikasi ke Channel Discord
  app.post('/api/guild/:guildId/deploy-verify', sensitiveActionLimiter, async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);

    if (!guild) {
      return res.status(404).json({ error: 'Server tidak ditemukan' });
    }

    const serverConfig = getServerConfig(guildId);
    const channelId = req.body.channelId || serverConfig.verifyChannel;

    if (!channelId) {
      return res.status(400).json({ error: 'Saluran verifikasi belum dipilih!' });
    }

    const targetChannel = guild.channels.cache.get(channelId);
    if (!targetChannel) {
      return res.status(404).json({ error: 'Saluran Discord tidak ditemukan atau bot tidak memiliki akses.' });
    }

    try {
      const title = req.body.title || serverConfig.verifyTitle || `🛡️ Verifikasi Keamanan • ${guild.name}`;
      const desc = req.body.desc || serverConfig.verifyDesc ||
        `Selamat datang di server **${guild.name}**!\n\n` +
        `Untuk menjaga komunitas tetap aman dan terbebas dari bot spam, silakan selesaikan proses verifikasi berikut untuk membuka seluruh akses server.\n\n` +
        `**📌 Langkah Verifikasi:**\n` +
        `1. Klik tombol **"${req.body.buttonText || serverConfig.verifyButtonText || 'Mulai Verifikasi'}"** di bawah.\n` +
        `2. Ikuti instruksi verifikasi yang muncul.\n` +
        `3. Akses server akan diberikan secara otomatis!`;
      const btnText = req.body.buttonText || serverConfig.verifyButtonText || 'Mulai Verifikasi';
      const btnEmoji = req.body.buttonEmoji || serverConfig.verifyButtonEmoji || '🛡️';
      const color = req.body.color || serverConfig.verifyColor || config.colors.primary;
      const footer = req.body.footer || serverConfig.verifyFooter || `${guild.name} • Sistem Keamanan Terpadu`;
      const thumbnail = req.body.thumbnail !== undefined ? req.body.thumbnail : serverConfig.verifyThumbnail;
      const image = req.body.image !== undefined ? req.body.image : serverConfig.verifyImage;

      const embed = new EmbedBuilder()
        .setColor(color)
        .setTitle(title)
        .setDescription(desc);

      if (thumbnail) {
        embed.setThumbnail(thumbnail);
      } else if (guild.iconURL()) {
        embed.setThumbnail(guild.iconURL({ dynamic: true }));
      }

      if (image) {
        embed.setImage(image);
      }

      embed.setFooter({ text: footer, iconURL: guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      const button = new ButtonBuilder()
        .setCustomId('verify_start_btn')
        .setLabel(btnText)
        .setStyle(ButtonStyle.Success)
        .setEmoji(btnEmoji);

      const row = new ActionRowBuilder().addComponents(button);

      let targetMsg = null;
      let isUpdated = false;

      // Cek apakah pesan sebelumnya sudah ada di channel untuk di-edit langsung
      if (serverConfig.verifyMessageId) {
        targetMsg = await targetChannel.messages.fetch(serverConfig.verifyMessageId).catch(() => null);
        if (targetMsg) {
          await targetMsg.edit({ embeds: [embed], components: [row] });
          isUpdated = true;
        }
      }

      // Jika pesan belum ada atau terhapus, kirim baru
      if (!targetMsg) {
        targetMsg = await targetChannel.send({ embeds: [embed], components: [row] });
      }

      // Simpan konfigurasi
      updateServerConfig(guildId, {
        verifyChannel: channelId,
        verifyMessageId: targetMsg.id,
        verifyTitle: title,
        verifyDesc: desc,
        verifyButtonText: btnText,
        verifyButtonEmoji: btnEmoji,
        verifyColor: color,
        verifyFooter: footer,
        verifyThumbnail: thumbnail || null,
        verifyImage: image || null,
      });

      res.json({
        success: true,
        isUpdated,
        message: isUpdated
          ? `Panel verifikasi yang sudah ada di #${targetChannel.name} berhasil diperbarui langsung!`
          : `Panel verifikasi baru berhasil dipasang di saluran #${targetChannel.name}!`,
        messageId: targetMsg.id,
      });
    } catch (err) {
      console.error('[DEPLOY VERIFY ERROR]', err);
      res.status(500).json({ error: 'Gagal memasang/mengedit panel di Discord: ' + (err.message || 'Periksa izin bot.') });
    }
  });

  // 6. Ambil Pesan Discord yang Ada untuk Di-edit (Fetch Message & Embeds)
  app.get('/api/guild/:guildId/message/:channelId/:messageId', async (req, res) => {
    const { guildId, channelId, messageId } = req.params;
    const guild = client.guilds.cache.get(guildId);

    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const channel = guild.channels.cache.get(channelId);
    if (!channel) return res.status(404).json({ error: 'Saluran tidak ditemukan' });

    try {
      const msg = await channel.messages.fetch(messageId).catch(() => null);
      if (!msg) return res.status(404).json({ error: 'Pesan tidak ditemukan di saluran ini.' });

      const embed = msg.embeds && msg.embeds[0] ? msg.embeds[0] : null;

      res.json({
        success: true,
        messageId: msg.id,
        channelId: channel.id,
        channelName: channel.name,
        isBotMessage: msg.author.id === client.user.id,
        author: {
          id: msg.author.id,
          username: msg.author.username,
        },
        hasEmbed: Boolean(embed),
        embed: embed ? {
          title: embed.title || '',
          description: embed.description || '',
          color: embed.hexColor || '#5865F2',
          authorName: embed.author?.name || '',
          authorIcon: embed.author?.iconURL || '',
          footer: embed.footer?.text || '',
          thumbnailUrl: embed.thumbnail?.url || '',
          imageUrl: embed.image?.url || '',
          fields: embed.fields || [],
        } : null,
      });
    } catch (err) {
      console.error('[FETCH MESSAGE ERROR]', err);
      res.status(500).json({ error: 'Gagal mengambil pesan Discord: ' + err.message });
    }
  });

  // 7. Edit Pesan Embed yang Sudah Ada di Discord
  app.post('/api/guild/:guildId/edit-embed', sensitiveActionLimiter, async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);

    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const {
      channelId,
      messageId,
      title,
      description,
      color,
      footer,
      authorName,
      authorIcon,
      thumbnailUrl,
      imageUrl,
      fields
    } = req.body;

    if (!channelId || !messageId) {
      return res.status(400).json({ error: 'Saluran dan ID pesan harus diisi!' });
    }

    if (thumbnailUrl) {
      const safeCheck = await validateSafeUrl(thumbnailUrl);
      if (!safeCheck.safe) return res.status(400).json({ error: 'Thumbnail URL tidak aman: ' + safeCheck.reason });
    }
    if (imageUrl) {
      const safeCheck = await validateSafeUrl(imageUrl);
      if (!safeCheck.safe) return res.status(400).json({ error: 'Image URL tidak aman: ' + safeCheck.reason });
    }

    const embedValidation = validateEmbedPayload({
      title,
      description,
      authorName,
      footer,
      fields,
    });
    if (!embedValidation.valid) {
      return res.status(400).json({ error: 'Validasi batas embed gagal: ' + embedValidation.errors.join(', ') });
    }

    const channel = guild.channels.cache.get(channelId);
    if (!channel) return res.status(404).json({ error: 'Saluran tidak ditemukan.' });

    try {
      const msg = await channel.messages.fetch(messageId).catch(() => null);
      if (!msg) return res.status(404).json({ error: 'Pesan tidak ditemukan di saluran tersebut.' });

      if (msg.author.id !== client.user.id) {
        return res.status(403).json({
          error: 'Hanya pesan yang dikirim oleh bot ini yang dapat diedit secara langsung.'
        });
      }

      const embed = new EmbedBuilder();

      if (title) embed.setTitle(title);
      if (description) embed.setDescription(description);
      embed.setColor(color || config.colors.primary);

      if (thumbnailUrl) embed.setThumbnail(thumbnailUrl);
      if (imageUrl) embed.setImage(imageUrl);

      if (authorName) {
        embed.setAuthor({
          name: authorName,
          iconURL: authorIcon || undefined,
        });
      }

      if (footer) {
        embed.setFooter({ text: footer });
      }
      embed.setTimestamp();

      if (Array.isArray(fields)) {
        fields.forEach((f) => {
          if (f.name && f.value) {
            embed.addFields({ name: f.name, value: f.value, inline: Boolean(f.inline) });
          }
        });
      }

      // Pertahankan components bawaan jika ada (seperti button/select menu)
      const editOptions = { embeds: [embed] };
      if (msg.components && msg.components.length > 0) {
        editOptions.components = msg.components;
      }

      await msg.edit(editOptions);

      res.json({
        success: true,
        message: `Pesan embed di saluran #${channel.name} berhasil diperbarui di Discord!`
      });
    } catch (err) {
      console.error('[EDIT EMBED ERROR]', err);
      res.status(500).json({ error: 'Gagal mengedit pesan di Discord: ' + (err.message || 'Periksa izin bot.') });
    }
  });

  // 8. Kirim Pesan Embed Baru ke Channel Discord dari Web
  app.post('/api/guild/:guildId/send-embed', sensitiveActionLimiter, async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);

    if (!guild) {
      return res.status(404).json({ error: 'Server tidak ditemukan' });
    }

    const {
      channelId,
      title,
      description,
      color,
      footer,
      authorName,
      authorIcon,
      thumbnailUrl,
      imageUrl,
      fields
    } = req.body;

    if (!channelId) {
      return res.status(400).json({ error: 'Silakan pilih saluran tujuan!' });
    }

    if (thumbnailUrl) {
      const safeCheck = await validateSafeUrl(thumbnailUrl);
      if (!safeCheck.safe) return res.status(400).json({ error: 'Thumbnail URL tidak aman: ' + safeCheck.reason });
    }
    if (imageUrl) {
      const safeCheck = await validateSafeUrl(imageUrl);
      if (!safeCheck.safe) return res.status(400).json({ error: 'Image URL tidak aman: ' + safeCheck.reason });
    }

    const embedValidation = validateEmbedPayload({
      title,
      description,
      authorName,
      footer,
      fields,
    });
    if (!embedValidation.valid) {
      return res.status(400).json({ error: 'Validasi batas embed gagal: ' + embedValidation.errors.join(', ') });
    }

    const targetChannel = guild.channels.cache.get(channelId);
    if (!targetChannel) {
      return res.status(404).json({ error: 'Saluran tujuan tidak ditemukan.' });
    }

    try {
      const embed = new EmbedBuilder();

      if (title) embed.setTitle(title);
      if (description) embed.setDescription(description);
      embed.setColor(color || config.colors.primary);

      if (thumbnailUrl) embed.setThumbnail(thumbnailUrl);
      if (imageUrl) embed.setImage(imageUrl);

      if (footer) embed.setFooter({ text: footer });
      embed.setTimestamp();

      if (authorName) {
        embed.setAuthor({
          name: authorName,
          iconURL: authorIcon || undefined,
        });
      }

      if (Array.isArray(fields)) {
        fields.forEach((f) => {
          if (f.name && f.value) {
            embed.addFields({ name: f.name, value: f.value, inline: Boolean(f.inline) });
          }
        });
      }

      const sentMsg = await targetChannel.send({ embeds: [embed] });

      res.json({
        success: true,
        message: `Pesan embed berhasil dikirim ke #${targetChannel.name}!`,
        messageId: sentMsg.id,
      });
    } catch (err) {
      console.error('[SEND EMBED ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim embed: ' + (err.message || 'Periksa izin bot.') });
    }
  });

  // ==============================================================
  // UNIVERSAL MESSAGE & EMBED CUSTOMIZATION STUDIO REST API
  // ==============================================================

  // 8a. Ambil daftar seluruh template bot untuk server (Default & Custom status)
  app.get('/api/guild/:guildId/templates', async (req, res) => {
    try {
      const { guildId } = req.params;
      const templates = await messageRenderer.listGuildTemplates(guildId);
      res.json({ success: true, templates });
    } catch (err) {
      console.error('[GET TEMPLATES ERROR]', err);
      res.status(500).json({ error: 'Gagal mengambil daftar template: ' + err.message });
    }
  });

  // Alias kompatibilitas
  app.get('/api/guild/:guildId/message-templates', async (req, res) => {
    try {
      const { guildId } = req.params;
      const templates = await messageRenderer.listGuildTemplates(guildId);
      res.json({ success: true, templates });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 8b. Ambil detail template tertentu + daftar placeholder per kategorinya
  app.get('/api/guild/:guildId/templates/:templateKey', async (req, res) => {
    try {
      const { guildId, templateKey } = req.params;
      const effective = await messageRenderer.getEffectiveTemplate(guildId, templateKey);
      if (!effective) {
        return res.status(404).json({ error: `Template '${templateKey}' tidak ditemukan.` });
      }

      const placeholders = placeholderEngine.getAvailablePlaceholders(effective.category);
      res.json({
        success: true,
        template: effective,
        placeholders,
      });
    } catch (err) {
      console.error('[GET TEMPLATE DETAIL ERROR]', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 8c. Simpan / Publikasikan Kustomisasi Template
  app.post('/api/guild/:guildId/templates/:templateKey', sensitiveActionLimiter, async (req, res) => {
    try {
      const { guildId, templateKey } = req.params;
      const { content, embed, allowedMentions, enabled, isDraft, changeNote } = req.body;

      if (embed && typeof embed === 'object') {
        if (embed.thumbnail && typeof embed.thumbnail === 'string') {
          const safeCheck = await validateSafeUrl(embed.thumbnail);
          if (!safeCheck.safe) return res.status(400).json({ error: 'Thumbnail URL tidak aman: ' + safeCheck.reason });
        }
        if (embed.image && typeof embed.image === 'string') {
          const safeCheck = await validateSafeUrl(embed.image);
          if (!safeCheck.safe) return res.status(400).json({ error: 'Image URL tidak aman: ' + safeCheck.reason });
        }

        const validation = validateEmbedPayload(embed);
        if (!validation.valid) {
          return res.status(400).json({ error: 'Validasi batas embed gagal: ' + validation.errors.join(', ') });
        }
      }

      const authorId = req.user?.userId || req.user?.id || 'web-admin';
      const result = await messageRenderer.saveTemplate(
        guildId,
        templateKey,
        { content, embed, allowedMentions, enabled, isDraft },
        authorId,
        changeNote || 'Diperbarui via Web Studio'
      );

      res.json({
        success: true,
        message: `Template ${templateKey} berhasil disimpan!`,
        versionNumber: result.versionNumber,
        template: result.template,
      });
    } catch (err) {
      console.error('[SAVE TEMPLATE ERROR]', err);
      res.status(500).json({ error: 'Gagal menyimpan template: ' + err.message });
    }
  });

  // 8d. Reset Template ke Bawaan Bot
  app.delete('/api/guild/:guildId/templates/:templateKey', sensitiveActionLimiter, async (req, res) => {
    try {
      const { guildId, templateKey } = req.params;
      const result = await messageRenderer.resetToDefault(guildId, templateKey);
      res.json({ success: true, message: result.message });
    } catch (err) {
      console.error('[RESET TEMPLATE ERROR]', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 8e. Riwayat Versi Template
  app.get('/api/guild/:guildId/templates/:templateKey/versions', async (req, res) => {
    try {
      const { guildId, templateKey } = req.params;
      const versions = await messageRenderer.getTemplateHistory(guildId, templateKey);
      res.json({ success: true, versions });
    } catch (err) {
      console.error('[GET VERSIONS ERROR]', err);
      res.status(500).json({ error: err.message });
    }
  });

  // 8f. Rollback ke Versi Tertentu
  app.post('/api/guild/:guildId/templates/:templateKey/rollback', sensitiveActionLimiter, async (req, res) => {
    try {
      const { guildId, templateKey } = req.params;
      const { versionNumber } = req.body;

      if (!versionNumber || isNaN(versionNumber)) {
        return res.status(400).json({ error: 'Nomor versi valid harus dicantumkan.' });
      }

      const authorId = req.user?.userId || req.user?.id || 'web-admin';
      const result = await messageRenderer.rollbackToVersion(
        guildId,
        templateKey,
        parseInt(versionNumber, 10),
        authorId
      );

      res.json({ success: true, message: result.message, versionNumber: result.versionNumber });
    } catch (err) {
      console.error('[ROLLBACK ERROR]', err);
      res.status(500).json({ error: 'Gagal melakukan rollback: ' + err.message });
    }
  });

  // 8g. Live Preview Simulator
  app.post('/api/guild/:guildId/templates-preview', async (req, res) => {
    try {
      const { guildId } = req.params;
      const { content, embed, allowedMentions, sampleContext } = req.body;

      const guild = client.guilds.cache.get(guildId) || { id: guildId, name: 'Sample Server', memberCount: 100 };
      const user = req.user ? { id: req.user.userId || req.user.id, username: req.user.username } : { id: '123456789', username: 'Member' };

      const context = {
        guild,
        user,
        client,
        ...sampleContext,
      };

      const previewResult = messageRenderer.preview({ content, embed, allowedMentions }, context);
      res.json({
        success: true,
        preview: previewResult.payload,
        payload: previewResult.payload,
        validation: previewResult.validation,
      });
    } catch (err) {
      console.error('[PREVIEW ERROR]', err);
      res.status(500).json({ error: 'Gagal membuat preview: ' + err.message });
    }
  });

  // Alias preview dengan templateKey
  app.post('/api/guild/:guildId/templates/:templateKey/preview', async (req, res) => {
    try {
      const { guildId } = req.params;
      const { content, embed, allowedMentions, sampleContext } = req.body;

      const guild = client.guilds.cache.get(guildId) || { id: guildId, name: 'Sample Server', memberCount: 100 };
      const user = req.user ? { id: req.user.userId || req.user.id, username: req.user.username } : { id: '123456789', username: 'Member' };

      const context = {
        guild,
        user,
        client,
        ...sampleContext,
      };

      const previewResult = messageRenderer.preview({ content, embed, allowedMentions }, context);
      res.json({
        success: true,
        preview: previewResult.payload,
        payload: previewResult.payload,
        validation: previewResult.validation,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 8h. Uji Coba Kirim ke Saluran Discord Asli (Test-Send)
  app.post('/api/guild/:guildId/templates/:templateKey/test-send', sensitiveActionLimiter, async (req, res) => {
    try {
      const { guildId, templateKey } = req.params;
      const { channelId, draftPayload } = req.body;

      if (!channelId) {
        return res.status(400).json({ error: 'Saluran tujuan harus dipilih!' });
      }

      const guild = client.guilds.cache.get(guildId);
      if (!guild) {
        return res.status(404).json({ error: 'Server tidak ditemukan di memori bot.' });
      }

      const channel = guild.channels.cache.get(channelId);
      if (!channel) {
        return res.status(404).json({ error: 'Saluran tidak ditemukan di server.' });
      }

      let payload;
      if (draftPayload) {
        const preview = messageRenderer.preview(draftPayload, { guild, user: client.user, client });
        const builder = new EmbedBuilder();
        if (preview.payload.embed) {
          const emb = preview.payload.embed;
          if (emb.title) builder.setTitle(emb.title);
          if (emb.description) builder.setDescription(emb.description);
          if (emb.color) builder.setColor(emb.color);
          if (emb.thumbnail) builder.setThumbnail(emb.thumbnail);
          if (emb.image) builder.setImage(emb.image);
          if (emb.footer) builder.setFooter(typeof emb.footer === 'string' ? { text: emb.footer } : emb.footer);
          if (Array.isArray(emb.fields)) {
            emb.fields.forEach(f => f.name && f.value && builder.addFields({ name: f.name, value: f.value, inline: Boolean(f.inline) }));
          }
        }
        payload = {
          content: preview.payload.content || undefined,
          embeds: builder.data.title || builder.data.description ? [builder] : undefined,
        };
      } else {
        payload = await messageRenderer.render(guildId, templateKey, { guild, user: client.user, client });
      }

      await channel.send(payload);
      res.json({
        success: true,
        message: `Pesan uji coba template '${templateKey}' berhasil dikirim ke #${channel.name}!`,
      });
    } catch (err) {
      console.error('[TEST-SEND ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim pesan uji coba: ' + (err.message || 'Periksa izin bot di saluran tersebut.') });
    }
  });

  // 8i. Dapatkan daftar placeholder per kategori
  app.get('/api/guild/:guildId/placeholders/:category', (req, res) => {
    try {
      const { category } = req.params;
      const placeholders = placeholderEngine.getAvailablePlaceholders(category);
      res.json({ success: true, category, placeholders });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 9. Uji Coba Kirim Welcome Card dari Web Dashboard
  app.post('/api/guild/:guildId/test-welcome', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);

    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const serverConfig = getServerConfig(guildId);
    const channelId = req.body.channelId || serverConfig.welcomeChannel;

    if (!channelId) {
      return res.status(400).json({ error: 'Saluran sambutan (Welcome) belum dipilih!' });
    }

    const channel = guild.channels.cache.get(channelId);
    if (!channel) {
      return res.status(404).json({ error: 'Saluran tidak ditemukan atau bot tidak memiliki akses.' });
    }

    try {
      const botUser = client.user;
      const fakeMember = {
        id: botUser.id,
        user: botUser,
        displayName: botUser.username,
        displayAvatarURL: (opts) => botUser.displayAvatarURL(opts),
        joinedTimestamp: Date.now(),
      };

      const payload = await buildGreetingPayload({
        type: 'welcome',
        member: fakeMember,
        guild,
        isTest: true,
      });

      await channel.send(payload);

      res.json({
        success: true,
        message: `Pesan sambutan uji coba berhasil dikirim ke #${channel.name}!`,
      });
    } catch (err) {
      console.error('[TEST WELCOME ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim pesan sambutan: ' + err.message });
    }
  });

  // 10. Uji Coba Kirim Leave Card dari Web Dashboard
  app.post('/api/guild/:guildId/test-leave', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);

    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const serverConfig = getServerConfig(guildId);
    const channelId = req.body.channelId || serverConfig.leaveChannel || serverConfig.welcomeChannel;

    if (!channelId) {
      return res.status(400).json({ error: 'Saluran perpisahan (Leave) belum dipilih!' });
    }

    const channel = guild.channels.cache.get(channelId);
    if (!channel) {
      return res.status(404).json({ error: 'Saluran tidak ditemukan atau bot tidak memiliki akses.' });
    }

    try {
      const botUser = client.user;
      const fakeMember = {
        id: botUser.id,
        user: botUser,
        displayName: botUser.username,
        displayAvatarURL: (opts) => botUser.displayAvatarURL(opts),
        joinedTimestamp: Date.now(),
      };

      const payload = await buildGreetingPayload({
        type: 'leave',
        member: fakeMember,
        guild,
        isTest: true,
      });

      await channel.send(payload);

      res.json({
        success: true,
        message: `Pesan perpisahan uji coba berhasil dikirim ke #${channel.name}!`,
      });
    } catch (err) {
      console.error('[TEST LEAVE ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim pesan perpisahan: ' + err.message });
    }
  });

  // -------------------------------------------------------------
  // BATCH 1: COMMUNITY TOOLS & LEVELING REST ENDPOINTS
  // -------------------------------------------------------------

  // Auto-Response Endpoints
  app.get('/api/guild/:guildId/auto-responses', async (req, res) => {
    try {
      const items = await communityManager.getAutoResponses(req.params.guildId);
      res.json({ success: true, autoResponses: items });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/auto-responses', async (req, res) => {
    try {
      const created = await communityManager.createAutoResponse(req.params.guildId, req.body);
      res.json({ success: true, autoResponse: created });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/guild/:guildId/auto-responses/:id', async (req, res) => {
    try {
      await communityManager.deleteAutoResponse(req.params.guildId, req.params.id);
      res.json({ success: true, message: 'Auto-response berhasil dihapus.' });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Custom Command Endpoints
  app.get('/api/guild/:guildId/custom-commands', async (req, res) => {
    try {
      const items = await communityManager.getCustomCommands(req.params.guildId);
      res.json({ success: true, customCommands: items });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/custom-commands', async (req, res) => {
    try {
      const created = await communityManager.createCustomCommand(req.params.guildId, req.body);
      res.json({ success: true, customCommand: created });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/guild/:guildId/custom-commands/:name', async (req, res) => {
    try {
      await communityManager.deleteCustomCommand(req.params.guildId, req.params.name);
      res.json({ success: true, message: 'Custom command berhasil dihapus.' });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // FAQ Endpoints
  app.get('/api/guild/:guildId/faqs', async (req, res) => {
    try {
      const items = await communityManager.getFaqs(req.params.guildId, req.query.category);
      res.json({ success: true, faqs: items });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/faqs', async (req, res) => {
    try {
      const created = await communityManager.createFaq(req.params.guildId, req.body);
      res.json({ success: true, faq: created });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/guild/:guildId/faqs/:id', async (req, res) => {
    try {
      await communityManager.deleteFaq(req.params.guildId, req.params.id);
      res.json({ success: true, message: 'FAQ berhasil dihapus.' });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Leveling & Achievement Endpoints
  app.get('/api/guild/:guildId/level-settings', async (req, res) => {
    try {
      const [multiplier, levelRoles] = await Promise.all([
        levelAchievementManager.getXpMultiplier(req.params.guildId),
        levelAchievementManager.getLevelRoles(req.params.guildId),
      ]);
      res.json({ success: true, xpMultiplier: multiplier, levelRoles });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/level-settings', async (req, res) => {
    try {
      const { xpMultiplier, level, roleId, removeLevel } = req.body;
      if (xpMultiplier !== undefined) {
        await levelAchievementManager.setXpMultiplier(req.params.guildId, xpMultiplier);
      }
      if (level !== undefined && roleId) {
        await levelAchievementManager.setLevelRole(req.params.guildId, level, roleId);
      }
      if (removeLevel !== undefined) {
        await levelAchievementManager.removeLevelRole(req.params.guildId, removeLevel);
      }
      const [multiplier, levelRoles] = await Promise.all([
        levelAchievementManager.getXpMultiplier(req.params.guildId),
        levelAchievementManager.getLevelRoles(req.params.guildId),
      ]);
      res.json({ success: true, xpMultiplier: multiplier, levelRoles });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/guild/:guildId/achievements', async (req, res) => {
    try {
      const userId = req.query.userId || req.user?.id || 'admin_query';
      const achievements = await levelAchievementManager.getAchievements(req.params.guildId, userId);
      res.json({ success: true, achievements });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Temp Voice Rooms
  app.get('/api/guild/:guildId/temp-voice-rooms', async (req, res) => {
    try {
      const { tempVoiceBridge } = require('../utils/tempVoiceBridge.js');
      const rooms = await tempVoiceBridge.getActiveRooms(req.params.guildId);
      res.json({ success: true, rooms });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // -------------------------------------------------------------
  // BATCH 2: GIVEAWAYS, EVENTS, CRAFTING & QUESTS REST ENDPOINTS
  // -------------------------------------------------------------

  // Giveaway Endpoints
  app.get('/api/guild/:guildId/giveaways', async (req, res) => {
    try {
      const items = await giveawayEventManager.getGiveaways(req.params.guildId, req.query.status);
      res.json({ success: true, giveaways: items });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/giveaways', async (req, res) => {
    try {
      const created = await giveawayEventManager.createGiveaway(req.params.guildId, {
        ...req.body,
        hostId: req.user?.userId || 'admin_user',
      });
      res.json({ success: true, giveaway: created });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/giveaways/:id/draw', async (req, res) => {
    try {
      const isReroll = req.query.reroll === 'true';
      const result = await giveawayEventManager.drawWinners(req.params.id, isReroll);
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Scheduled Events Endpoints
  app.get('/api/guild/:guildId/events', async (req, res) => {
    try {
      const items = await giveawayEventManager.getEvents(req.params.guildId, req.query.status);
      res.json({ success: true, events: items });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/events', async (req, res) => {
    try {
      const created = await giveawayEventManager.createEvent(req.params.guildId, {
        ...req.body,
        createdById: req.user?.userId || 'admin_user',
      });
      res.json({ success: true, event: created });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/events/:id/rsvp', async (req, res) => {
    try {
      const userId = req.body.userId || req.user?.userId || 'admin_user';
      const rsvp = await giveawayEventManager.rsvpEvent(req.params.id, userId, req.body.status || 'YES');
      res.json({ success: true, rsvp });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Crafting Recipes Endpoints
  app.get('/api/guild/:guildId/recipes', async (req, res) => {
    try {
      const items = await rpgCraftingManager.getRecipes(req.params.guildId);
      res.json({ success: true, recipes: items });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/recipes', async (req, res) => {
    try {
      const created = await rpgCraftingManager.createRecipe(req.params.guildId, req.body);
      res.json({ success: true, recipe: created });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/guild/:guildId/recipes/:resultItem', async (req, res) => {
    try {
      await rpgCraftingManager.deleteRecipe(req.params.guildId, req.params.resultItem);
      res.json({ success: true, message: 'Resep berhasil dihapus.' });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Quests Endpoints
  app.get('/api/guild/:guildId/quests', async (req, res) => {
    try {
      const userId = req.query.userId || req.user?.userId || 'admin_user';
      const items = await rpgCraftingManager.getUserQuests(req.params.guildId, userId);
      res.json({ success: true, quests: items });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/quests/:questId/claim', async (req, res) => {
    try {
      const userId = req.body.userId || req.user?.userId || 'admin_user';
      const result = await rpgCraftingManager.claimQuestReward(req.params.guildId, userId, req.params.questId);
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // -------------------------------------------------------------
  // BATCH 3: AUTOMATION RULES & INTEGRATION HUB REST ENDPOINTS
  // -------------------------------------------------------------

  // Automation Rules Endpoints
  app.get('/api/guild/:guildId/automation-rules', async (req, res) => {
    try {
      const rules = await automationEngine.getRules(req.params.guildId);
      res.json({ success: true, rules });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/automation-rules', async (req, res) => {
    try {
      const created = await automationEngine.createRule(req.params.guildId, req.body);
      res.json({ success: true, rule: created });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/guild/:guildId/automation-rules/:id', async (req, res) => {
    try {
      await automationEngine.deleteRule(req.params.guildId, req.params.id);
      res.json({ success: true, message: 'Aturan otomasi berhasil dihapus.' });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/automation-rules/:id/toggle', async (req, res) => {
    try {
      const updated = await automationEngine.toggleRule(req.params.guildId, req.params.id, req.body.enabled);
      res.json({ success: true, rule: updated });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/guild/:guildId/automation-executions', async (req, res) => {
    try {
      const history = await automationEngine.getExecutionHistory(req.params.guildId, req.query.ruleId);
      res.json({ success: true, executions: history });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Integration Hub Endpoints
  app.get('/api/guild/:guildId/integration-endpoints', async (req, res) => {
    try {
      const endpoints = await integrationHub.getEndpoints(req.params.guildId);
      res.json({ success: true, endpoints });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/integration-endpoints', async (req, res) => {
    try {
      const created = await integrationHub.registerEndpoint(req.params.guildId, req.body);
      res.json({ success: true, endpoint: created });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/guild/:guildId/integration-endpoints/:id', async (req, res) => {
    try {
      await integrationHub.deleteEndpoint(req.params.guildId, req.params.id);
      res.json({ success: true, message: 'Endpoint integrasi berhasil dihapus.' });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/integration-endpoints/test-render', (req, res) => {
    try {
      const { template, embedTemplate, sampleContext } = req.body;
      const renderedText = template ? integrationHub.renderTemplateString(template, sampleContext) : null;
      const renderedEmbed = embedTemplate ? integrationHub.renderEmbedTemplate(embedTemplate, sampleContext) : null;
      res.json({
        success: true,
        renderedText,
        renderedEmbed: renderedEmbed ? renderedEmbed.toJSON() : null,
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ============================================================
  // BATCH 4 EXPANSION: ANALYTICS, HEALTH MONITOR, BACKUP & RESTORE
  // ============================================================

  // 1. Analytics Endpoints
  app.get('/api/guild/:guildId/analytics', async (req, res) => {
    try {
      const days = Math.min(Math.max(parseInt(req.query.days, 10) || 7, 1), 90);
      const data = await analyticsService.getDailyMetrics(req.params.guildId, days);
      res.json({ success: true, ...data });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/guild/:guildId/analytics/export.csv', async (req, res) => {
    try {
      const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 180);
      const csv = await analyticsService.exportCsv(req.params.guildId, days);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="analytics-${req.params.guildId}.csv"`);
      res.send(csv);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 2. Bot Health Monitor Endpoints
  app.get('/api/status/health', requireAuth, async (req, res) => {
    try {
      const health = await healthMonitor.getHealthStatus(client);
      res.json({ success: true, health });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // 3. Server Configuration Backup & Restore Endpoints
  app.get('/api/guild/:guildId/backup/export', async (req, res) => {
    try {
      const actor = req.user?.username || req.user?.userId || 'Dashboard Admin';
      const backup = await backupService.createBackup(req.params.guildId, actor);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="backup-${req.params.guildId}.json"`);
      res.json(backup);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/backup/validate', (req, res) => {
    try {
      if (!req.body.backupArchive) {
        return res.status(400).json({ error: 'Payload backupArchive wajib disertakan.' });
      }
      const result = backupService.validateBackup(req.body.backupArchive, req.params.guildId);
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/guild/:guildId/backup/restore', async (req, res) => {
    try {
      const { backupArchive, confirm } = req.body;
      if (!confirm) {
        return res.status(400).json({ error: 'Konfirmasi pemulihan (confirm: true) wajib diberikan sebelum konfigurasi ditimpa.' });
      }
      const actor = req.user?.username || req.user?.userId || 'Dashboard Admin';
      const result = await backupService.restoreBackup(req.params.guildId, backupArchive, actor, req.ip);
      res.json({ success: true, result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 11. Upload Custom Background Image untuk Kartu Welcome / Leave
  app.post('/api/guild/:guildId/upload-bg', (req, res) => {
    const { guildId } = req.params;
    const { imageBase64, filename } = req.body;

    if (!imageBase64) {
      return res.status(400).json({ error: 'Tidak ada data gambar yang diterima!' });
    }

    try {
      const matches = imageBase64.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      let buffer;
      let ext = '.png';

      if (matches && matches.length === 3) {
        buffer = Buffer.from(matches[2], 'base64');
        const mime = matches[1].toLowerCase();
        if (mime.includes('jpeg') || mime.includes('jpg')) ext = '.jpg';
        else if (mime.includes('webp')) ext = '.webp';
        else if (mime.includes('png')) ext = '.png';
      } else {
        buffer = Buffer.from(imageBase64, 'base64');
      }

      const safeFilename = `bg_${guildId}_${Date.now()}${ext}`;
      const filePath = path.join(uploadsDir, safeFilename);

      fs.writeFileSync(filePath, buffer);

      const fileUrl = `/uploads/${safeFilename}`;
      res.json({
        success: true,
        url: fileUrl,
        filename: safeFilename,
        message: 'Gambar kustom berhasil diunggah dan disimpan!',
      });
    } catch (err) {
      console.error('[UPLOAD BG ERROR]', err);
      res.status(500).json({ error: 'Gagal mengunggah file gambar: ' + err.message });
    }
  });

  // 12a. Uji Coba Log Moderasi dari Web Dashboard
  app.post('/api/guild/:guildId/test-log-mod', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    try {
      const channel = await LogManager.sendTestLog(guild, 'mod', client.user);
      res.json({ success: true, message: `Simulasi log moderasi berhasil dikirim ke #${channel.name}!` });
    } catch (err) {
      console.error('[TEST MOD LOG ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim log moderasi: ' + err.message });
    }
  });

  // 12b. Uji Coba Log Pesan dari Web Dashboard
  app.post('/api/guild/:guildId/test-log-msg', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    try {
      const channel = await LogManager.sendTestLog(guild, 'msg', client.user);
      res.json({ success: true, message: `Simulasi log pesan berhasil dikirim ke #${channel.name}!` });
    } catch (err) {
      console.error('[TEST MSG LOG ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim log pesan: ' + err.message });
    }
  });

  // 12c. Uji Coba Log Voice dari Web Dashboard
  app.post('/api/guild/:guildId/test-log-voice', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    try {
      const channel = await LogManager.sendTestLog(guild, 'voice', client.user);
      res.json({ success: true, message: `Simulasi log voice berhasil dikirim ke #${channel.name}!` });
    } catch (err) {
      console.error('[TEST VOICE LOG ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim log voice: ' + err.message });
    }
  });

  // 12d. Uji Coba Log Server/Saluran/Peran dari Web Dashboard
  app.post('/api/guild/:guildId/test-log-server', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    try {
      const channel = await LogManager.sendTestLog(guild, 'server', client.user);
      res.json({ success: true, message: `Simulasi log server berhasil dikirim ke #${channel.name}!` });
    } catch (err) {
      console.error('[TEST SERVER LOG ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim log server: ' + err.message });
    }
  });

  // 12. Uji Coba Log Masuk dari Web Dashboard
  app.post('/api/guild/:guildId/test-log-join', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const serverConfig = getServerConfig(guildId);
    const channelId = req.body.channelId || serverConfig.logJoinChannel || serverConfig.logChannel;
    if (!channelId) return res.status(400).json({ error: 'Saluran log masuk belum dipilih!' });

    const channel = guild.channels.cache.get(channelId);
    if (!channel) return res.status(404).json({ error: 'Saluran log tidak ditemukan atau bot tidak memiliki akses.' });

    try {
      const user = client.user;
      const createdTime = Math.floor(Date.now() / 1000) - 86400 * 14;
      const embed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('📥 [UJI COBA WEB] Log Member Baru Bergabung')
        .setDescription('Simulasi pencatatan log member baru bergabung dari Web Dashboard.')
        .setThumbnail(user.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: 'Member', value: `${user} (\`${user.tag}\`)`, inline: true },
          { name: 'ID Pengguna', value: `\`${user.id}\``, inline: true },
          { name: 'Usia Akun Discord', value: `<t:${createdTime}:D> (<t:${createdTime}:R>)`, inline: false },
          { name: 'Total Anggota Server', value: `${guild.memberCount} anggota`, inline: true }
        )
        .setFooter({ text: 'Sistem Audit Log Masuk • Web Dashboard' })
        .setTimestamp();

      await channel.send({ embeds: [embed] });
      res.json({ success: true, message: `Simulasi log masuk berhasil dikirim ke #${channel.name}!` });
    } catch (err) {
      console.error('[TEST JOIN LOG ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim log masuk: ' + err.message });
    }
  });

  // 13. Uji Coba Log Keluar dari Web Dashboard
  app.post('/api/guild/:guildId/test-log-leave', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const serverConfig = getServerConfig(guildId);
    const channelId = req.body.channelId || serverConfig.logLeaveChannel || serverConfig.logChannel;
    if (!channelId) return res.status(400).json({ error: 'Saluran log keluar belum dipilih!' });

    const channel = guild.channels.cache.get(channelId);
    if (!channel) return res.status(404).json({ error: 'Saluran log tidak ditemukan atau bot tidak memiliki akses.' });

    try {
      const user = client.user;
      const joinedTime = Math.floor(Date.now() / 1000) - 86400 * 30;
      const embed = new EmbedBuilder()
        .setColor(config.colors.danger)
        .setTitle('📤 [UJI COBA WEB] Log Member Meninggalkan Server')
        .setDescription('Simulasi pencatatan log member meninggalkan server dari Web Dashboard.')
        .setThumbnail(user.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: 'Member', value: `${user} (\`${user.tag}\`)`, inline: true },
          { name: 'ID Pengguna', value: `\`${user.id}\``, inline: true },
          { name: 'Bergabung Pada', value: `<t:${joinedTime}:D> (<t:${joinedTime}:R>)`, inline: false },
          { name: 'Sisa Anggota Server', value: `${guild.memberCount} anggota`, inline: true }
        )
        .setFooter({ text: 'Sistem Audit Log Keluar • Web Dashboard' })
        .setTimestamp();

      await channel.send({ embeds: [embed] });
      res.json({ success: true, message: `Simulasi log keluar berhasil dikirim ke #${channel.name}!` });
    } catch (err) {
      console.error('[TEST LEAVE LOG ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim log keluar: ' + err.message });
    }
  });

  // 14. Uji Coba Log Verifikasi dari Web Dashboard
  app.post('/api/guild/:guildId/test-log-verify', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const serverConfig = getServerConfig(guildId);
    const channelId = req.body.channelId || serverConfig.logVerifyChannel || serverConfig.logChannel;
    if (!channelId) return res.status(400).json({ error: 'Saluran log verifikasi belum dipilih!' });

    const channel = guild.channels.cache.get(channelId);
    if (!channel) return res.status(404).json({ error: 'Saluran log tidak ditemukan atau bot tidak memiliki akses.' });

    try {
      const user = client.user;
      const roleText = serverConfig.verifyRole ? `<@&${serverConfig.verifyRole}>` : '`Role Terverifikasi (Simulasi)`';
      const embed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle('🛡️ [UJI COBA WEB] Log Member Berhasil Verifikasi')
        .setDescription('Simulasi pencatatan log verifikasi member dari Web Dashboard.')
        .setThumbnail(user.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: 'Member', value: `${user} (\`${user.tag}\`)`, inline: true },
          { name: 'ID Pengguna', value: `\`${user.id}\``, inline: true },
          { name: 'Role Diberikan', value: roleText, inline: true },
          { name: 'Metode', value: 'Captcha Teks (Simulasi)', inline: true }
        )
        .setFooter({ text: 'Sistem Audit Log Verifikasi • Web Dashboard' })
        .setTimestamp();

      await channel.send({ embeds: [embed] });
      res.json({ success: true, message: `Simulasi log verifikasi berhasil dikirim ke #${channel.name}!` });
    } catch (err) {
      console.error('[TEST VERIFY LOG ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim log verifikasi: ' + err.message });
    }
  });

  // 15. Uji Coba Log Umum dari Web Dashboard
  app.post('/api/guild/:guildId/test-log-general', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const serverConfig = getServerConfig(guildId);
    const channelId = req.body.channelId || serverConfig.logChannel;
    if (!channelId) return res.status(400).json({ error: 'Saluran log umum belum dipilih!' });

    const channel = guild.channels.cache.get(channelId);
    if (!channel) return res.status(404).json({ error: 'Saluran log tidak ditemukan atau bot tidak memiliki akses.' });

    try {
      const user = client.user;
      const embed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle('📋 [UJI COBA WEB] Log Umum & Moderasi')
        .setDescription('Simulasi pencatatan log aktivitas umum/moderasi server dari Web Dashboard.')
        .setThumbnail(user.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: 'Penguji', value: `${user} (\`${user.tag}\`)`, inline: true },
          { name: 'Saluran Log', value: `${channel}`, inline: true },
          { name: 'Waktu Pengujian', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: false }
        )
        .setFooter({ text: 'Sistem Audit Log Umum • Web Dashboard' })
        .setTimestamp();

      await channel.send({ embeds: [embed] });
      res.json({ success: true, message: `Simulasi log umum berhasil dikirim ke #${channel.name}!` });
    } catch (err) {
      console.error('[TEST GENERAL LOG ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim log umum: ' + err.message });
    }
  });

  // ==========================================
  // 16. SISTEM TIKET BANTUAN (SUPPORT TICKETS)
  // ==========================================
  // Ambil data tiket & konfigurasi tiket untuk server tertentu
  app.get('/api/guild/:guildId/tickets', (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const serverConfig = getServerConfig(guildId);
    const tickets = getTicketsByGuild(guildId);

    res.json({
      success: true,
      tickets,
      config: {
        ticketPanelChannel: serverConfig.ticketPanelChannel || '',
        ticketCategory: serverConfig.ticketCategory || '',
        ticketStaffRole: serverConfig.ticketStaffRole || '',
      },
    });
  });

  // Pasang / Perbarui Panel Tiket dari Web Dashboard
  app.post('/api/guild/:guildId/deploy-ticket-panel', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const serverConfig = getServerConfig(guildId);
    const channelId = req.body.channelId || serverConfig.ticketPanelChannel;
    if (!channelId) return res.status(400).json({ error: 'Saluran panel tiket belum ditentukan!' });

    const targetChannel = guild.channels.cache.get(channelId);
    if (!targetChannel) return res.status(404).json({ error: 'Saluran target tidak ditemukan atau bot tidak memiliki izin.' });

    // Update config jika ada data baru
    const updates = { ticketPanelChannel: channelId };
    if (req.body.categoryId) updates.ticketCategory = req.body.categoryId;
    if (req.body.staffRoleId) updates.ticketStaffRole = req.body.staffRoleId;
    updateServerConfig(guildId, updates);

    try {
      const title = req.body.title || '📩 Pusat Layanan & Tiket Bantuan Server';
      const desc = req.body.desc ||
        `Selamat datang di layanan bantuan resmi **${guild.name}**!\n\n` +
        `Butuh bantuan dari tim moderator, ingin melaporkan pelanggaran, atau mengajukan kerjasama?\n` +
        `Silakan klik salah satu tombol di bawah ini. Anda akan diminta mengisi **formulir singkat**, lalu sistem akan membuatkan **ruang tiket privat** bersama tim staff kami.\n\n` +
        `> 🔒 *Percakapan di dalam tiket bersifat rahasia dan hanya dapat diakses oleh Anda dan tim Staff/Admin.*`;
      const color = req.body.color || config.colors.primary;

      const embed = new EmbedBuilder()
        .setColor(color)
        .setTitle(title)
        .setDescription(desc)
        .addFields(
          { name: '🎫 Tiket Bantuan Umum', value: 'Pertanyaan seputar server, kendala teknis bot, atau panduan.', inline: true },
          { name: '🚨 Laporan Pelanggaran', value: 'Pengaduan perilaku toksik, spammer, penipu, atau rules.', inline: true },
          { name: '🤝 Kerjasama & Partner', value: 'Pengajuan promosi silang, sponsorship, atau kolaborasi.', inline: true }
        )
        .setThumbnail(guild.iconURL({ dynamic: true }) || undefined)
        .setFooter({ text: `${guild.name} • Sistem Tiket Terpadu`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('ticket_open_btn|general')
          .setLabel('Buka Tiket Umum')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🎫'),
        new ButtonBuilder()
          .setCustomId('ticket_open_btn|report')
          .setLabel('Lapor Pelanggaran')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('🚨'),
        new ButtonBuilder()
          .setCustomId('ticket_open_btn|partner')
          .setLabel('Kerjasama')
          .setStyle(ButtonStyle.Success)
          .setEmoji('🤝')
      );

      await targetChannel.send({ embeds: [embed], components: [row] });

      res.json({
        success: true,
        message: `Panel tiket berhasil dipasang ke #${targetChannel.name}!`,
      });
    } catch (err) {
      console.error('[DEPLOY TICKET PANEL ERROR]', err);
      res.status(500).json({ error: 'Gagal memasang panel tiket: ' + err.message });
    }
  });

  // ==========================================
  // 17. SISTEM UNDIAN BERHADIAH (GIVEAWAY)
  // ==========================================
  // Ambil daftar giveaway server
  app.get('/api/guild/:guildId/giveaways', (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const giveaways = getGiveawaysByGuild(guildId);
    res.json({ success: true, giveaways });
  });

  // Luncurkan Giveaway Baru dari Web Dashboard
  app.post('/api/guild/:guildId/create-giveaway', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const { channelId, prize, durationValue, durationUnit, winnersCount, notes, bannerUrl } = req.body;

    if (!channelId || !prize) {
      return res.status(400).json({ error: 'Saluran dan nama hadiah giveaway wajib diisi!' });
    }

    const targetChannel = guild.channels.cache.get(channelId);
    if (!targetChannel) {
      return res.status(404).json({ error: 'Saluran tujuan giveaway tidak ditemukan.' });
    }

    // Hitung durasi milidetik
    const val = parseInt(durationValue, 10) || 10;
    const unit = durationUnit || 'm';
    let durationMs = val * 60 * 1000;
    if (unit === 's') durationMs = val * 1000;
    else if (unit === 'm') durationMs = val * 60 * 1000;
    else if (unit === 'h') durationMs = val * 3600 * 1000;
    else if (unit === 'd') durationMs = val * 86400 * 1000;

    const parsedWinnersCount = Math.max(1, Math.min(20, parseInt(winnersCount, 10) || 1));
    const endsAt = Date.now() + durationMs;
    const endsTimestamp = Math.floor(endsAt / 1000);

    try {
      const embed = new EmbedBuilder()
        .setColor(config.colors.accent || config.colors.primary || '#5865F2')
        .setTitle(`🎉 GIVEAWAY: ${prize}`)
        .setDescription(
          `Klik tombol **🎉 Ikuti Giveaway** di bawah untuk berpartisipasi!\n\n` +
          `• **Diselenggarakan oleh:** ${client.user}\n` +
          `• **Berakhir:** <t:${endsTimestamp}:R> (<t:${endsTimestamp}:f>)\n` +
          `• **Pemenang:** **${parsedWinnersCount} Pemenang**\n` +
          `• **Peserta:** **0 Peserta**` +
          (notes ? `\n\n> 📋 **Catatan / Syarat:**\n> ${notes}` : '')
        )
        .setThumbnail(guild.iconURL({ dynamic: true }))
        .setFooter({ text: 'Semoga beruntung! • Dibuat melalui Web Dashboard' })
        .setTimestamp(new Date(endsAt));

      if (bannerUrl && (bannerUrl.startsWith('http://') || bannerUrl.startsWith('https://'))) {
        embed.setImage(bannerUrl);
      }

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('btn_giveaway_enter|placeholder')
          .setLabel('Ikuti Giveaway')
          .setStyle(ButtonStyle.Success)
          .setEmoji('🎉'),
        new ButtonBuilder()
          .setCustomId('btn_giveaway_list|placeholder')
          .setLabel('Daftar Peserta (0)')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('👥')
      );

      const msg = await targetChannel.send({
        content: '🎉 **GIVEAWAY BARU TELAH DIMULAI!** @everyone',
        embeds: [embed],
        components: [row],
      });

      // Update button customId dengan id pesan nyata
      const updatedRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`btn_giveaway_enter|${msg.id}`)
          .setLabel('Ikuti Giveaway')
          .setStyle(ButtonStyle.Success)
          .setEmoji('🎉'),
        new ButtonBuilder()
          .setCustomId(`btn_giveaway_list|${msg.id}`)
          .setLabel('Daftar Peserta (0)')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('👥')
      );
      await msg.edit({ components: [updatedRow] });

      // Simpan ke storage
      const newGiveaway = createGiveaway(msg.id, {
        guildId,
        channelId,
        prize,
        endsAt,
        winnersCount: parsedWinnersCount,
        hostId: client.user.id,
        notes,
      });

      // Timer otomatis saat giveaway berakhir
      if (durationMs < 2147483647) {
        setTimeout(async () => {
          try {
            await endGiveaway(client, msg.id);
          } catch (timerErr) {
            console.error('[GIVEAWAY AUTO END ERROR]', timerErr);
          }
        }, durationMs);
      }

      res.json({
        success: true,
        message: `Giveaway "${prize}" berhasil diluncurkan ke #${targetChannel.name}!`,
        giveaway: newGiveaway,
      });
    } catch (err) {
      console.error('[CREATE GIVEAWAY ERROR]', err);
      res.status(500).json({ error: 'Gagal membuat giveaway: ' + err.message });
    }
  });

  // Reroll Pemenang Giveaway dari Web Dashboard
  app.post('/api/guild/:guildId/reroll-giveaway', async (req, res) => {
    const { guildId } = req.params;
    const { messageId } = req.body;
    const g = getGiveaway(messageId);

    if (!g || g.guildId !== guildId) {
      return res.status(404).json({ error: 'Data giveaway tidak ditemukan!' });
    }

    if (!g.participants || g.participants.length === 0) {
      return res.status(400).json({ error: 'Giveaway tidak memiliki peserta untuk di-reroll.' });
    }

    const newWinners = pickRandomWinners(g.participants, g.winnersCount || 1);
    updateGiveaway(messageId, { winners: newWinners });

    try {
      const channel = client.channels.cache.get(g.channelId);
      if (channel) {
        await channel.send({
          content: `🎲 **REROLL PEMENANG GIVEAWAY!**\nPemenang baru untuk **${g.prize}** adalah: ${newWinners.map((w) => `<@${w}>`).join(', ')}! 🎁 Selamat!`,
        });
      }
      res.json({ success: true, message: `Berhasil reroll! Pemenang baru: ${newWinners.join(', ')}`, winners: newWinners });
    } catch (err) {
      console.error('[REROLL GIVEAWAY ERROR]', err);
      res.status(500).json({ error: 'Gagal mengirim pengumuman reroll ke Discord: ' + err.message });
    }
  });

  // ==========================================
  // 18. SISTEM KOTAK SARAN & IDE (SUGGESTIONS)
  // ==========================================
  // Ambil daftar saran
  app.get('/api/guild/:guildId/suggestions', (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const serverConfig = getServerConfig(guildId);
    const suggestions = getSuggestionsByGuild(guildId);

    res.json({
      success: true,
      suggestions,
      suggestionChannel: serverConfig.suggestionChannel || '',
    });
  });

  // Pasang Panel Kotak Saran dari Web Dashboard
  app.post('/api/guild/:guildId/deploy-suggestion-panel', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const serverConfig = getServerConfig(guildId);
    const channelId = req.body.channelId || serverConfig.suggestionChannel;
    if (!channelId) return res.status(400).json({ error: 'Saluran saran belum dipilih!' });

    const targetChannel = guild.channels.cache.get(channelId);
    if (!targetChannel) return res.status(404).json({ error: 'Saluran target tidak ditemukan atau bot tidak memiliki akses.' });

    updateServerConfig(guildId, { suggestionChannel: channelId });

    try {
      const embed = new EmbedBuilder()
        .setColor(config.colors.accent || config.colors.primary || '#5865F2')
        .setTitle('💡 Kotak Saran & Umpan Balik Server')
        .setDescription(
          `Punya ide menarik untuk perkembangan server **${guild.name}**?\n` +
          `Ingin menyarankan fitur bot baru, ide event seru, atau perbaikan saluran?\n\n` +
          `Klik tombol **📝 Kirim Saran Baru** di bawah untuk membuka **formulir modal ide**. Setiap saran yang dikirimkan akan dipajang secara otomatis agar dapat divoting (Upvote/Downvote) oleh seluruh anggota dan ditinjau oleh tim moderator!`
        )
        .setThumbnail(guild.iconURL({ dynamic: true }))
        .setFooter({ text: 'Suara dan ide Anda sangat berharga bagi kami • Web Dashboard' })
        .setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('btn_sug_open_modal')
          .setLabel('Kirim Saran Baru')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('📝')
      );

      await targetChannel.send({ embeds: [embed], components: [row] });

      res.json({ success: true, message: `Panel kotak saran berhasil dipasang di #${targetChannel.name}!` });
    } catch (err) {
      console.error('[DEPLOY SUGGESTION PANEL ERROR]', err);
      res.status(500).json({ error: 'Gagal memasang panel saran: ' + err.message });
    }
  });

  // Moderasi Keputusan Saran dari Web Dashboard (Accept / Reject / Consider)
  app.post('/api/guild/:guildId/moderate-suggestion', async (req, res) => {
    const { guildId } = req.params;
    const { sugId, status, note } = req.body;

    const sug = getSuggestion(sugId);
    if (!sug || sug.guildId !== guildId) {
      return res.status(404).json({ error: 'Data saran tidak ditemukan!' });
    }

    let statusKey = 'considered';
    let statusLabel = '🟡 Sedang Dipertimbangkan';
    let embedColor = '#F59E0B';

    if (status === 'accepted') {
      statusKey = 'accepted';
      statusLabel = '🟢 Disetujui & Diterima';
      embedColor = '#10B981';
    } else if (status === 'rejected') {
      statusKey = 'rejected';
      statusLabel = '🔴 Ditolak';
      embedColor = '#EF4444';
    } else if (status === 'implemented') {
      statusKey = 'implemented';
      statusLabel = '🚀 Selesai Diimplementasikan (Rilis)';
      embedColor = '#06B6D4';
    } else if (status === 'duplicate') {
      statusKey = 'duplicate';
      statusLabel = '📑 Duplikat Ide Sebelumnya';
      embedColor = '#6B7280';
    }

    const updated = updateSuggestion(sugId, {
      status: statusKey,
      moderatorNote: note || 'Ditinjau melalui Web Dashboard',
      moderatorId: client.user.id,
    });

    // Update Embed & Tombol pada pesan Discord publik
    try {
      const channel = client.channels.cache.get(sug.channelId) || (await client.channels.fetch(sug.channelId).catch(() => null));
      if (channel && sug.messageId) {
        const msg = await channel.messages.fetch(sug.messageId).catch(() => null);
        if (msg) {
          const { generateSuggestionEmbed, generateSuggestionButtons } = require('../utils/suggestionManager.js');
          const embed = generateSuggestionEmbed(updated);
          const components = generateSuggestionButtons(
            sugId,
            statusKey,
            (updated.upvotes || []).length,
            (updated.downvotes || []).length
          );
          await msg.edit({ embeds: [embed], components });
        }
      }
    } catch (err) {
      console.warn('[UPDATE SUGGESTION DISCORD EMBED WARN]', err.message);
    }

    // Update pesan di staff review channel jika ada
    if (sug.staffChannelId && sug.staffMessageId) {
      try {
        const staffChan = client.channels.cache.get(sug.staffChannelId) || (await client.channels.fetch(sug.staffChannelId).catch(() => null));
        if (staffChan) {
          const staffMsg = await staffChan.messages.fetch(sug.staffMessageId).catch(() => null);
          if (staffMsg) {
            const { generateStaffReviewEmbed, generateStaffReviewButtons } = require('../utils/suggestionManager.js');
            const staffEmbed = generateStaffReviewEmbed(updated);
            const staffButtons = generateStaffReviewButtons(sugId, statusKey);
            await staffMsg.edit({ embeds: [staffEmbed], components: staffButtons });
          }
        }
      } catch (err) {
        console.warn('[UPDATE STAFF REVIEW EMBED WARN]', err.message);
      }
    }

    // Notifikasi DM ke pembuat saran (non-blocking)
    try {
      const author = await client.users.fetch(sug.authorId).catch(() => null);
      if (author) {
        const isAccept = statusKey === 'accepted';
        const isReject = statusKey === 'rejected';
        const dmTitle = isAccept
          ? '🎉 Usulan Anda Disetujui & Diterima!'
          : isReject
            ? '❌ Usulan Anda Belum Dapat Diterima'
            : '📢 Pembaruan Status Usulan Anda';

        const dmColor = isAccept ? '#10B981' : isReject ? '#EF4444' : '#F59E0B';
        const guildObj = client.guilds.cache.get(guildId);
        const serverName = guildObj ? guildObj.name : 'Server';

        const dmEmbed = new EmbedBuilder()
          .setColor(dmColor)
          .setTitle(dmTitle)
          .setDescription(
            `Halo! Usulan/Kritik Anda mengenai **"${sug.title}"** di server **${serverName}** kini berstatus **${statusLabel}**.\n\n` +
            `📝 **Catatan Moderator / Staff:**\n> ${note || 'Ditinjau melalui Web Dashboard'}`
          )
          .setFooter({ text: serverName })
          .setTimestamp();

        await author.send({ embeds: [dmEmbed] }).catch(() => { });
      }
    } catch (err) {
      console.warn('[NOTIFY AUTHOR DM WARN]', err.message);
    }

    res.json({
      success: true,
      message: `Saran #${sugId} berhasil diubah statusnya menjadi "${statusLabel}"!`,
      suggestion: updated,
    });
  });

  // ==========================================
  // 19. STUDIO PENGUMUMAN & POLLING SERVER
  // ==========================================
  // Broadcast Pengumuman Resmi dari Web Dashboard
  app.post('/api/guild/:guildId/broadcast-announcement', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const { channelId, title, content, color, pingType, imageUrl, thumbnailUrl, footer, pinMessage } = req.body;

    if (!channelId || !title || !content) {
      return res.status(400).json({ error: 'Saluran tujuan, judul, dan isi pengumuman wajib diisi!' });
    }

    const targetChannel = guild.channels.cache.get(channelId);
    if (!targetChannel) return res.status(404).json({ error: 'Saluran tujuan pengumuman tidak ditemukan.' });

    let pingContent = '';
    if (pingType === 'everyone') pingContent = '@everyone';
    else if (pingType === 'here') pingContent = '@here';
    else if (pingType && pingType !== 'none') pingContent = `<@&${pingType}>`;

    try {
      const embed = new EmbedBuilder()
        .setColor(color || config.colors.primary)
        .setTitle(`📢 ${title}`)
        .setDescription(content)
        .setAuthor({
          name: guild.name,
          iconURL: guild.iconURL({ dynamic: true }) || undefined,
        })
        .setFooter({
          text: footer || `Diumumkan melalui Web Dashboard • ${guild.name}`,
          iconURL: client.user.displayAvatarURL({ dynamic: true }),
        })
        .setTimestamp();

      if (thumbnailUrl && (thumbnailUrl.startsWith('http://') || thumbnailUrl.startsWith('https://'))) {
        embed.setThumbnail(thumbnailUrl);
      }
      if (imageUrl && (imageUrl.startsWith('http://') || imageUrl.startsWith('https://'))) {
        embed.setImage(imageUrl);
      }

      const sendOptions = { embeds: [embed] };
      if (pingContent) sendOptions.content = pingContent;

      const sentMsg = await targetChannel.send(sendOptions);

      if (pinMessage) {
        await sentMsg.pin().catch(() => null);
      }

      res.json({
        success: true,
        message: `Pengumuman resmi berhasil disiarkan ke #${targetChannel.name}!`,
        messageId: sentMsg.id,
      });
    } catch (err) {
      console.error('[BROADCAST ANNOUNCEMENT ERROR]', err);
      res.status(500).json({ error: 'Gagal menyiarkan pengumuman: ' + err.message });
    }
  });

  // Broadcast Polling Interaktif dari Web Dashboard
  app.post('/api/guild/:guildId/broadcast-poll', async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const { channelId, question, optA, optB, optC, optD } = req.body;

    if (!channelId || !question || !optA || !optB) {
      return res.status(400).json({ error: 'Saluran, pertanyaan, serta minimal Opsi A dan Opsi B wajib diisi!' });
    }

    const targetChannel = guild.channels.cache.get(channelId) || (await guild.channels.fetch(channelId).catch(() => null));
    if (!targetChannel) return res.status(404).json({ error: 'Saluran target polling tidak ditemukan.' });

    try {
      const { registerPoll, buildPollEmbed, buildPollButtons } = require('../utils/pollManager.js');

      const pollData = {
        guildId,
        channelId: targetChannel.id,
        creatorId: client.user.id,
        creatorTag: client.user.tag,
        creatorAvatar: client.user.displayAvatarURL({ dynamic: true }),
        question: question.trim(),
        options: {
          A: optA.trim(),
          B: optB.trim(),
          ...(optC && optC.trim() ? { C: optC.trim() } : {}),
          ...(optD && optD.trim() ? { D: optD.trim() } : {}),
        },
        votes: {},
        closed: false,
        createdAt: Date.now(),
      };

      const embed = buildPollEmbed(pollData);
      const components = buildPollButtons(pollData);

      const msg = await targetChannel.send({ embeds: [embed], components });
      registerPoll(msg.id, { ...pollData, id: msg.id });

      res.json({
        success: true,
        message: `Polling berhasil diluncurkan ke #${targetChannel.name}!`,
        messageId: msg.id,
      });
    } catch (err) {
      console.error('[BROADCAST POLL ERROR]', err);
      res.status(500).json({ error: 'Gagal meluncurkan polling: ' + err.message });
    }
  });

  // ==========================================
  // 17. ROLE PANELS (REACTION ROLES) API
  // ==========================================

  // Ambil daftar panel role
  app.get(['/api/guild/:guildId/reaction-roles', '/api/guild/:guildId/role-panels'], (req, res) => {
    const { guildId } = req.params;
    const panels = getPanelsByGuild(guildId);
    res.json({ success: true, panels });
  });

  // Validasi pra-pemeriksaan apakah bot dapat memberikan suatu role
  app.post(['/api/guild/:guildId/reaction-roles/validate-role', '/api/guild/:guildId/role-panels/validate-role'], (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const { roleId } = req.body;
    if (!roleId) return res.status(400).json({ error: 'roleId wajib disertakan' });

    const check = validateRoleManageable(guild, roleId);
    res.json({
      success: true,
      manageable: check.manageable,
      reason: check.reason || null,
      roleName: check.role?.name || null,
      roleColor: check.role?.hexColor || null,
      position: check.role?.position || 0,
    });
  });

  // Buat dan pasang panel role baru dari web dashboard
  app.post(['/api/guild/:guildId/reaction-roles', '/api/guild/:guildId/role-panels'], async (req, res) => {
    const { guildId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const {
      channelId,
      name,
      title,
      description,
      customContent,
      mode,
      type,
      color,
      roles,
      imageUrl,
      thumbnailUrl,
      authorName,
      authorIconUrl,
      footerText,
      footerIconUrl,
      showTimestamp,
      dmNotify,
      showMemberCount,
      showRoleList,
      allowResetButton,
      maxSelect,
      minSelect,
      requiredRoles,
      blacklistedRoles,
      exclusiveGroups,
      customFooter,
      publish = true, // default: pasang langsung ke Discord
    } = req.body;

    if (!Array.isArray(roles) || roles.length === 0) {
      return res.status(400).json({ error: 'Harap tambahkan minimal 1 role ke dalam panel!' });
    }

    // SSRF Guard pada URL media
    const urlList = [imageUrl, thumbnailUrl, authorIconUrl, footerIconUrl];
    for (const u of urlList) {
      if (u && typeof u === 'string' && u.trim()) {
        const ssrf = validateSafeUrl(u.trim());
        if (!ssrf.safe) {
          return res.status(400).json({ error: `URL tidak aman atau terlarang: ${ssrf.reason}` });
        }
      }
    }

    try {
      const resolvedRoles = roles.map((r) => {
        const emojiInfo = parseAndResolveEmoji(r.emoji, guild);
        return {
          ...r,
          label: r.label || r.roleName || 'Role',
          emoji: emojiInfo.formatted,
          emojiId: emojiInfo.id,
          emojiName: emojiInfo.name,
          enabled: r.enabled !== false,
        };
      });

      const panel = createPanel(guildId, {
        channelId: channelId || null,
        name: name || title || 'Panel Peran',
        title: title || '🎭 Ambil Role Server',
        description: description !== undefined ? description : 'Pilih role yang Anda inginkan di bawah ini.',
        customContent: customContent || null,
        mode: mode || 'button',
        type: type || 'toggle',
        color: color || '#5865F2',
        imageUrl: imageUrl || null,
        thumbnailUrl: thumbnailUrl || null,
        authorName: authorName || null,
        authorIconUrl: authorIconUrl || null,
        footerText: footerText || customFooter || null,
        footerIconUrl: footerIconUrl || null,
        showTimestamp: Boolean(showTimestamp),
        dmNotify: Boolean(dmNotify),
        showMemberCount: Boolean(showMemberCount),
        showRoleList: Boolean(showRoleList),
        allowResetButton: allowResetButton !== undefined ? Boolean(allowResetButton) : true,
        maxSelect: maxSelect ? parseInt(maxSelect, 10) : null,
        minSelect: minSelect ? parseInt(minSelect, 10) : null,
        requiredRoles: Array.isArray(requiredRoles) ? requiredRoles : [],
        blacklistedRoles: Array.isArray(blacklistedRoles) ? blacklistedRoles : [],
        exclusiveGroups: Array.isArray(exclusiveGroups) ? exclusiveGroups : [],
        customFooter: customFooter || footerText || null,
        roles: resolvedRoles,
        status: 'draft',
      });

      if (publish && channelId) {
        const pubResult = await publishPanel(panel.id, client, channelId);
        if (!pubResult.success) {
          return res.status(400).json({
            success: false,
            panelId: panel.id,
            error: pubResult.error || 'Gagal mempublikasikan ke Discord',
          });
        }
        return res.json({
          success: true,
          message: `Panel Role berhasil dibuat dan dipasang ke saluran Discord!`,
          panelId: panel.id,
          messageUrl: pubResult.messageUrl,
        });
      }

      res.json({
        success: true,
        message: 'Draf Panel Role berhasil disimpan!',
        panelId: panel.id,
        panel,
      });
    } catch (err) {
      console.error('[WEB RR CREATE ERROR]', err);
      res.status(500).json({ error: 'Gagal membuat panel: ' + err.message });
    }
  });

  // Edit panel role dari web dashboard
  app.put(['/api/guild/:guildId/reaction-roles/:panelId', '/api/guild/:guildId/role-panels/:panelId'], async (req, res) => {
    const { guildId, panelId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return res.status(404).json({ error: 'Server tidak ditemukan' });

    const panel = getPanel(panelId);
    if (!panel || panel.guildId !== guildId) {
      return res.status(404).json({ error: 'Panel role tidak ditemukan di server ini' });
    }

    const {
      channelId,
      name,
      title,
      description,
      customContent,
      mode,
      type,
      color,
      roles,
      imageUrl,
      thumbnailUrl,
      authorName,
      authorIconUrl,
      footerText,
      footerIconUrl,
      showTimestamp,
      dmNotify,
      showMemberCount,
      showRoleList,
      allowResetButton,
      maxSelect,
      minSelect,
      requiredRoles,
      blacklistedRoles,
      exclusiveGroups,
      customFooter,
    } = req.body;

    if (roles !== undefined && (!Array.isArray(roles) || roles.length === 0)) {
      return res.status(400).json({ error: 'Harap sertakan minimal 1 role!' });
    }

    // SSRF Guard pada URL media
    const urlList = [imageUrl, thumbnailUrl, authorIconUrl, footerIconUrl];
    for (const u of urlList) {
      if (u && typeof u === 'string' && u.trim()) {
        const ssrf = validateSafeUrl(u.trim());
        if (!ssrf.safe) {
          return res.status(400).json({ error: `URL tidak aman atau terlarang: ${ssrf.reason}` });
        }
      }
    }

    try {
      let resolvedRoles = panel.roles;
      if (Array.isArray(roles)) {
        resolvedRoles = roles.map((r) => {
          const emojiInfo = parseAndResolveEmoji(r.emoji, guild);
          return {
            ...r,
            label: r.label || r.roleName || 'Role',
            emoji: emojiInfo.formatted,
            emojiId: emojiInfo.id,
            emojiName: emojiInfo.name,
            enabled: r.enabled !== false,
          };
        });
      }

      const updates = {
        channelId: channelId !== undefined ? channelId : panel.channelId,
        name: name !== undefined ? name : panel.name,
        title: title || panel.title,
        description: description !== undefined ? description : panel.description,
        customContent: customContent !== undefined ? customContent : panel.customContent,
        mode: mode || panel.mode,
        type: type || panel.type,
        color: color || panel.color,
        imageUrl: imageUrl !== undefined ? (imageUrl || null) : panel.imageUrl,
        thumbnailUrl: thumbnailUrl !== undefined ? (thumbnailUrl || null) : panel.thumbnailUrl,
        authorName: authorName !== undefined ? (authorName || null) : panel.authorName,
        authorIconUrl: authorIconUrl !== undefined ? (authorIconUrl || null) : panel.authorIconUrl,
        footerText: footerText !== undefined ? (footerText || null) : panel.footerText,
        footerIconUrl: footerIconUrl !== undefined ? (footerIconUrl || null) : panel.footerIconUrl,
        showTimestamp: showTimestamp !== undefined ? Boolean(showTimestamp) : panel.showTimestamp,
        dmNotify: dmNotify !== undefined ? Boolean(dmNotify) : panel.dmNotify,
        showMemberCount: showMemberCount !== undefined ? Boolean(showMemberCount) : panel.showMemberCount,
        showRoleList: showRoleList !== undefined ? Boolean(showRoleList) : panel.showRoleList,
        allowResetButton: allowResetButton !== undefined ? Boolean(allowResetButton) : panel.allowResetButton,
        maxSelect: maxSelect !== undefined ? (maxSelect ? parseInt(maxSelect, 10) : null) : panel.maxSelect,
        minSelect: minSelect !== undefined ? (minSelect ? parseInt(minSelect, 10) : null) : panel.minSelect,
        requiredRoles: Array.isArray(requiredRoles) ? requiredRoles : panel.requiredRoles,
        blacklistedRoles: Array.isArray(blacklistedRoles) ? blacklistedRoles : panel.blacklistedRoles,
        exclusiveGroups: Array.isArray(exclusiveGroups) ? exclusiveGroups : (panel.exclusiveGroups || []),
        customFooter: customFooter !== undefined ? (customFooter || null) : panel.customFooter,
        roles: resolvedRoles,
      };

      updatePanel(panelId, updates);

      // Sinkronkan ke Discord jika aktif
      let messageUrl = null;
      if (panel.status === 'active' && panel.messageId) {
        const syncRes = await syncLivePanelMessage(panelId, guild, client);
        if (syncRes.success) {
          messageUrl = syncRes.message.url;
        }
      }

      res.json({
        success: true,
        message: 'Panel role berhasil diperbarui dan disinkronkan ke Discord!',
        panelId,
        messageUrl,
      });
    } catch (err) {
      console.error('[WEB RR UPDATE ERROR]', err);
      res.status(500).json({ error: 'Gagal memperbarui panel: ' + err.message });
    }
  });

  // Duplikasi panel role
  app.post(['/api/guild/:guildId/reaction-roles/:panelId/duplicate', '/api/guild/:guildId/role-panels/:panelId/duplicate'], (req, res) => {
    const { guildId, panelId } = req.params;
    const panel = getPanel(panelId);

    if (!panel || panel.guildId !== guildId) {
      return res.status(404).json({ error: 'Panel role tidak ditemukan di server ini' });
    }

    const { newTitle } = req.body || {};
    const cloned = duplicatePanel(panelId, newTitle);
    if (!cloned) {
      return res.status(500).json({ error: 'Gagal menduplikasi panel' });
    }

    res.json({
      success: true,
      message: `Panel berhasil diduplikasi sebagai draf baru!`,
      panel: cloned,
    });
  });

  // Publikasikan / Pasang / Pasang Ulang Panel ke Discord
  app.post(['/api/guild/:guildId/reaction-roles/:panelId/publish', '/api/guild/:guildId/role-panels/:panelId/publish'], async (req, res) => {
    const { guildId, panelId } = req.params;
    const panel = getPanel(panelId);

    if (!panel || panel.guildId !== guildId) {
      return res.status(404).json({ error: 'Panel role tidak ditemukan di server ini' });
    }

    const { targetChannelId } = req.body || {};
    const channelId = targetChannelId || panel.channelId;
    if (!channelId) {
      return res.status(400).json({ error: 'Saluran tujuan wajib ditentukan untuk mempublikasikan panel!' });
    }

    const pubResult = await publishPanel(panelId, client, channelId);
    if (!pubResult.success) {
      return res.status(400).json({ error: pubResult.error || 'Gagal mempublikasikan panel ke Discord' });
    }

    res.json({
      success: true,
      message: pubResult.isEdit
        ? 'Pesan panel di Discord berhasil diperbarui secara instan!'
        : 'Panel berhasil dipasang ke saluran Discord!',
      panel: pubResult.panel,
      messageId: pubResult.messageId,
      channelId: pubResult.channelId,
      messageUrl: pubResult.messageUrl,
    });
  });

  // Unpublish panel (Nonaktifkan panel di Discord)
  app.post(['/api/guild/:guildId/reaction-roles/:panelId/unpublish', '/api/guild/:guildId/role-panels/:panelId/unpublish'], async (req, res) => {
    const { guildId, panelId } = req.params;
    const panel = getPanel(panelId);

    if (!panel || panel.guildId !== guildId) {
      return res.status(404).json({ error: 'Panel role tidak ditemukan di server ini' });
    }

    const unpubResult = await unpublishPanel(panelId, client);
    if (!unpubResult.success) {
      return res.status(500).json({ error: unpubResult.error || 'Gagal menonaktifkan panel' });
    }

    res.json({
      success: true,
      message: 'Panel berhasil dinonaktifkan (Unpublished).',
      panel: unpubResult.panel,
    });
  });

  // Hapus panel reaction roles
  app.delete(['/api/guild/:guildId/reaction-roles/:panelId', '/api/guild/:guildId/role-panels/:panelId'], async (req, res) => {
    const { guildId, panelId } = req.params;
    const guild = client.guilds.cache.get(guildId);
    const panel = getPanel(panelId);

    if (!panel || panel.guildId !== guildId) {
      return res.status(404).json({ error: 'Panel role tidak ditemukan di server ini' });
    }

    if (guild && panel.channelId && panel.messageId) {
      const chan = guild.channels.cache.get(panel.channelId);
      if (chan) {
        try {
          const msg = await chan.messages.fetch(panel.messageId).catch(() => null);
          if (msg) await msg.delete().catch(() => { });
        } catch (_) { }
      }
    }

    deletePanel(panelId);
    res.json({ success: true, message: 'Panel role berhasil dihapus!' });
  });

  // Halaman Setup Studio Baru (Default di / dan /setup; Dashboard lama tetap tersedia di /legacy)
  app.get(['/', '/setup'], (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'setup.html'));
  });

  app.get('/legacy', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  // Fallback route untuk SPA (Express 5 compatible)
  app.use((req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'setup.html'));
  });

  // Global Error Handler Middleware
  app.use((err, req, res, next) => {
    console.error('[EXPRESS ERROR]', err);
    if (err.type === 'entity.too.large' || err.status === 413) {
      return res.status(413).json({
        error: 'Ukuran file melebihi kapasitas yang diizinkan! Silakan gunakan gambar yang lebih ringkas.',
      });
    }
    res.status(err.status || 500).json({
      error: err.message || 'Terjadi kesalahan pada server web dashboard.',
    });
  });

  return app;
}

/**
 * Memulai Web Dashboard Express Server
 * @param {import('discord.js').Client} client
 * @param {number} [customPort]
 * @param {string} [customHost]
 */
function startDashboard(client, customPort, customHost) {
  const app = createDashboardApp(client);
  const PORT = customPort || process.env.PORT || process.env.SERVER_PORT || 3000;
  const HOST = customHost || process.env.HOST || '0.0.0.0';

  const server = app.listen(PORT, HOST, () => {
    console.log(`🌐 [WEB DASHBOARD] Dashboard aktif di http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`[WEB DASHBOARD] Port ${PORT} sedang digunakan, mencoba port ${Number(PORT) + 1}...`);
      const fallbackServer = app.listen(Number(PORT) + 1, HOST, () => {
        console.log(`🌐 [WEB DASHBOARD] Dashboard aktif di http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${Number(PORT) + 1}`);
      });
      fallbackServer.on('error', (fallbackErr) => {
        console.error('[WEB DASHBOARD ERROR]', fallbackErr.message);
      });
    } else {
      console.error('[WEB DASHBOARD ERROR]', err);
    }
  });

  return server;
}

module.exports = { startDashboard, createDashboardApp };
