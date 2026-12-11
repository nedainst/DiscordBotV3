/**
 * Discord OAuth2 Authentication & Session Manager
 * Mengamankan Web Dashboard dengan otentikasi resmi Discord, verifikasi hak akses guild,
 * dan proteksi sesi menggunakan signed token.
 */

const crypto = require('crypto');

// In-Memory Session Storage: token -> { userId, username, avatar, discriminator, guilds, expiresAt }
const sessions = new Map();

// Session TTL: 7 Hari
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Discord Permissions Bitfield
const PERMISSION_ADMINISTRATOR = 0x8n;
const PERMISSION_MANAGE_GUILD = 0x20n;

/**
 * Cek apakah permission bitfield memiliki izin Admin atau Kelola Server
 * @param {string|number|bigint} permissions
 * @returns {boolean}
 */
function hasAdminPermission(permissions) {
  try {
    const bits = BigInt(permissions || 0);
    return (bits & PERMISSION_ADMINISTRATOR) === PERMISSION_ADMINISTRATOR ||
           (bits & PERMISSION_MANAGE_GUILD) === PERMISSION_MANAGE_GUILD;
  } catch (err) {
    return false;
  }
}

/**
 * Membersihkan sesi yang kadaluarsa
 */
function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [token, session] of sessions.entries()) {
    if (session.expiresAt <= now) {
      sessions.delete(token);
    }
  }
}
const sessionCleanupTimer = setInterval(cleanupExpiredSessions, 3600000); // 1 Jam sekali
if (sessionCleanupTimer.unref) sessionCleanupTimer.unref();

/**
 * Buat sesi baru untuk pengguna yang berhasil login
 */
function createSession(userData, guildsData) {
  const token = crypto.randomBytes(32).toString('hex');
  const session = {
    id: token,
    userId: userData.id,
    username: userData.username,
    discriminator: userData.discriminator,
    avatar: userData.avatar
      ? `https://cdn.discordapp.com/avatars/${userData.id}/${userData.avatar}.png`
      : 'https://cdn.discordapp.com/embed/avatars/0.png',
    guilds: Array.isArray(guildsData)
      ? guildsData.map((g) => ({
          id: g.id,
          name: g.name,
          icon: g.icon
            ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png`
            : null,
          owner: Boolean(g.owner),
          permissions: g.permissions,
          isAdmin: Boolean(g.owner) || hasAdminPermission(g.permissions)
        }))
      : [],
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS
  };

  sessions.set(token, session);
  return session;
}

/**
 * Ambil sesi dari token
 */
function getSession(token) {
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;

  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }

  return session;
}

/**
 * Hapus sesi (Logout)
 */
function destroySession(token) {
  if (!token) return false;
  return sessions.delete(token);
}

/**
 * Middleware untuk mengidentifikasi pengguna dari cookie atau header Authorization
 */
function attachUserSession(req, res, next) {
  const token =
    req.cookies?.bot_dashboard_session ||
    req.headers.authorization?.replace(/^Bearer\s+/i, '');

  if (token) {
    req.user = getSession(token);
  } else {
    req.user = null;
  }
  next();
}

/**
 * Middleware wajib login (Require Auth)
 */
function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      error: 'Otentikasi diperlukan. Silakan login menggunakan akun Discord Anda.',
      loginRequired: true,
      loginUrl: '/api/auth/login'
    });
  }
  next();
}

/**
 * Middleware wajib izin Administrator / Manage Guild di server target
 * @param {import('discord.js').Client} client
 */
function requireGuildAdmin(client) {
  return (req, res, next) => {
    // 1. Wajib sudah terautentikasi
    if (!req.user) {
      return res.status(401).json({
        error: 'Sesi berakhir atau belum login. Silakan login kembali.',
        loginRequired: true,
        loginUrl: '/api/auth/login'
      });
    }

    const { guildId } = req.params;
    if (!guildId) {
      return res.status(400).json({ error: 'Parameter guildId diperlukan.' });
    }

    // 2. Cek apakah bot ada di guild ini
    const guild = client.guilds.cache.get(guildId);
    if (!guild) {
      return res.status(404).json({
        error: 'Server Discord tidak ditemukan atau bot belum dimasukkan ke server tersebut.'
      });
    }

    // 3. Cek apakah pengguna adalah Owner bot
    const botOwnerId = process.env.OWNER_ID || client.application?.owner?.id;
    if (botOwnerId && req.user.userId === botOwnerId) {
      return next(); // Bot owner memiliki akses bypass
    }

    // 4. Cek apakah pengguna adalah Owner Server Discord
    if (guild.ownerId === req.user.userId) {
      return next();
    }

    // 5. Cek izin dari daftar guilds pengguna pada sesi OAuth2
    const userGuild = req.user.guilds.find((g) => g.id === guildId);
    if (userGuild && userGuild.isAdmin) {
      return next();
    }

    // 6. Jika tidak ditemukan di token guilds, cek langsung ke member guild di Discord
    const member = guild.members?.cache?.get(req.user.userId);
    if (member && (member.permissions?.has(PERMISSION_ADMINISTRATOR) || member.permissions?.has(PERMISSION_MANAGE_GUILD))) {
      return next();
    }

    return res.status(403).json({
      error: 'Akses Ditolak: Anda tidak memiliki izin Kelola Server (Manage Server) atau Administrator di server ini.'
    });
  };
}

/**
 * Middleware wajib pemilik bot (System Admin) untuk pengaturan global bot
 * @param {import('discord.js').Client} client
 */
function requireSystemAdmin(client) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Otentikasi diperlukan.', loginRequired: true });
    }

    const botOwnerId = process.env.OWNER_ID || client.application?.owner?.id;
    if (botOwnerId && req.user.userId === botOwnerId) {
      return next();
    }

    // Izinkan jika user adalah admin di setidaknya salah satu server yang dikelola bot
    const hasAnyAdmin = req.user.guilds.some((g) => g.isAdmin && client.guilds.cache.has(g.id));
    if (hasAnyAdmin) {
      return next();
    }

    return res.status(403).json({
      error: 'Akses Ditolak: Halaman ini hanya dapat diakses oleh administrator sistem bot.'
    });
  };
}

module.exports = {
  createSession,
  getSession,
  destroySession,
  hasAdminPermission,
  attachUserSession,
  requireAuth,
  requireGuildAdmin,
  requireSystemAdmin
};
