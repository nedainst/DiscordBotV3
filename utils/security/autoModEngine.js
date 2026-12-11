const BotEmbed = require('../embedBuilder.js');
const { addWarning, getWarnings } = require('../../config/database.js');
const moderationCaseManager = require('../moderationCaseManager.js');

// Duplicate spam tracker: `${guildId}:${userId}` -> Array<{ text: string, ts: number }>
const duplicateTracker = new Map();

const DUPLICATE_WINDOW_MS = 30 * 1000;
const DUPLICATE_THRESHOLD = 3;

// Cleanup berkala setiap 5 menit
setInterval(() => {
  const now = Date.now();
  for (const [key, list] of duplicateTracker.entries()) {
    const recent = list.filter((item) => now - item.ts < DUPLICATE_WINDOW_MS);
    if (recent.length === 0) {
      duplicateTracker.delete(key);
    } else {
      duplicateTracker.set(key, recent);
    }
  }
}, 5 * 60 * 1000).unref();

// Domain resmi yang aman (tidak boleh kena false positive typosquatting)
const SAFE_DOMAINS = new Set([
  'discord.com',
  'discordapp.com',
  'discord.gg',
  'discord.media',
  'discordapp.net',
  'discordstatus.com',
  'steamcommunity.com',
  'store.steampowered.com',
  'steampowered.com',
]);

// Pola phishing/scam umum di Discord
const PHISHING_DOMAIN_PATTERNS = [
  /(?:^|\.)(?:dlscord|discorcl|disc0rd|dicsord|discrod|disocrd|discordd|disccord)[a-z0-9-]*\.[a-z]{2,}/i,
  /(?:^|\.)discord-(?:nitro|gift|app|airdrop|promo|steam|drop|free|event)[a-z0-9-]*\.[a-z]{2,}/i,
  /(?:^|\.)(?:free-?nitro|nitro-?gift|nitro-?drop|nitro-?airdrop|airdrop-?nitro)[a-z0-9-]*\.[a-z]{2,}/i,
  /(?:^|\.)(?:steamcornmunity|steancommunity|stearncornmunity|steamcommunlty|steamcommunitiy|steampowerd|steam-?gift)[a-z0-9-]*\.[a-z]{2,}/i,
  /(?:^|\.)(?:roblox-?free|free-?robux|robux-?generator)[a-z0-9-]*\.[a-z]{2,}/i,
];

const URL_REGEX = /https?:\/\/[^\s<>()]+/gi;
const IP_URL_REGEX = /^https?:\/\/(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?:\/|$)/i;

// Daftar kata kasar default (Bahasa Indonesia & Inggris berat) - hanya aktif jika serverConfig.antiBadwords === true
const DEFAULT_BADWORDS = [
  'anjing',
  'anjir',
  'bangsat',
  'bajingan',
  'kontol',
  'memek',
  'jembut',
  'ngentot',
  'ngewe',
  'perek',
  'lonte',
  'pelacur',
  'tolol',
  'goblok',
  'bego',
  'keparat',
  'brengsek',
  'asu',
  'jancok',
  'jancuk',
  'pantek',
  'puki',
  'pukimak',
  'kimak',
  'fuck',
  'fucker',
  'motherfucker',
  'bitch',
  'asshole',
  'cunt',
  'nigger',
  'nigga',
  'faggot',
];

/**
 * Membersihkan zero-width characters untuk mencegah bypass filter
 */
function stripZeroWidth(text) {
  return String(text || '').replace(/[\u200B-\u200D\uFEFF\u2060]/g, '');
}

/**
 * Normalisasi teks untuk deteksi badword (leetspeak + huruf berulang)
 */
function normalizeForBadword(text) {
  return stripZeroWidth(text)
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/3/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/0/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/7/g, 't')
    .replace(/(.)\1{2,}/g, '$1$1') // anjiiiing -> anjiing
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deteksi tautan phishing / scam (Nitro palsu, Steam scam, typosquatting, IP literal)
 * @param {string} content
 * @returns {{ matched: boolean, url?: string, reason?: string }}
 */
function detectPhishingLink(content) {
  if (!content || typeof content !== 'string') return { matched: false };

  const cleaned = stripZeroWidth(content);
  const urls = cleaned.match(URL_REGEX);
  if (!urls || urls.length === 0) return { matched: false };

  for (const rawUrl of urls) {
    if (IP_URL_REGEX.test(rawUrl)) {
      return { matched: true, url: rawUrl, reason: 'Tautan alamat IP langsung mencurigakan' };
    }

    let hostname = '';
    try {
      const parsed = new URL(rawUrl);
      hostname = parsed.hostname.toLowerCase();
    } catch (_) {
      continue;
    }

    // Lewati domain resmi Discord/Steam
    if (SAFE_DOMAINS.has(hostname) || Array.from(SAFE_DOMAINS).some((d) => hostname.endsWith(`.${d}`))) {
      continue;
    }

    for (const pattern of PHISHING_DOMAIN_PATTERNS) {
      if (pattern.test(hostname)) {
        return { matched: true, url: rawUrl, reason: `Domain terindikasi phishing/scam (${hostname})` };
      }
    }

    // Deteksi kombinasi kata kunci scam pada hostname + path (misal free nitro gift di domain asing)
    const lowerUrl = rawUrl.toLowerCase();
    if (
      (hostname.includes('discord') || hostname.includes('nitro') || hostname.includes('steam')) &&
      (lowerUrl.includes('gift') || lowerUrl.includes('airdrop') || lowerUrl.includes('free-nitro') || lowerUrl.includes('claim'))
    ) {
      return { matched: true, url: rawUrl, reason: `Pola tautan scam terdeteksi (${hostname})` };
    }
  }

  return { matched: false };
}

/**
 * Deteksi pesan duplikat / copy-paste berulang dalam 30 detik
 */
function detectDuplicateSpam(guildId, userId, content) {
  const normalized = stripZeroWidth(content).trim().toLowerCase().replace(/\s+/g, ' ');
  if (normalized.length < 6) return { isDuplicate: false, count: 0 };

  const key = `${guildId}:${userId}`;
  const now = Date.now();
  const existing = (duplicateTracker.get(key) || []).filter((item) => now - item.ts < DUPLICATE_WINDOW_MS);

  existing.push({ text: normalized, ts: now });
  // Simpan maksimal 6 pesan terakhir per user
  const trimmed = existing.slice(-6);
  duplicateTracker.set(key, trimmed);

  const sameCount = trimmed.filter((item) => item.text === normalized).length;
  if (sameCount >= DUPLICATE_THRESHOLD) {
    // Reset agar tidak spam beruntun
    duplicateTracker.delete(key);
    return { isDuplicate: true, count: sameCount };
  }

  return { isDuplicate: false, count: sameCount };
}

/**
 * Deteksi kata terlarang / toksik (mendukung leetspeak dan kata kustom server)
 */
function detectBadword(content, customWords = []) {
  if (!content || typeof content !== 'string') return { matched: false };

  const normalized = normalizeForBadword(content);
  if (!normalized) return { matched: false };

  // Versi tanpa huruf ganda sama sekali untuk menangkap "anjiiing" -> "anjing"
  const collapsed = normalized.replace(/(.)\1+/g, '$1');
  const words = new Set([
    ...DEFAULT_BADWORDS,
    ...(Array.isArray(customWords) ? customWords.map((w) => String(w || '').trim().toLowerCase()).filter(Boolean) : []),
  ]);

  const tokens = normalized.split(' ');
  const collapsedTokens = collapsed.split(' ');

  for (const bad of words) {
    const collapsedBad = bad.replace(/(.)\1+/g, '$1');
    if (tokens.includes(bad) || collapsedTokens.includes(collapsedBad)) {
      return { matched: true, word: bad };
    }
  }

  return { matched: false };
}

/**
 * Hitung total mention (user + role + percobaan everyone/here)
 */
function analyzeMentions(message) {
  const userCount = message.mentions?.users?.size || 0;
  const roleCount = message.mentions?.roles?.size || 0;
  const everyoneAttempt = Boolean(message.mentions?.everyone);
  return {
    userCount,
    roleCount,
    everyoneAttempt,
    total: userCount + roleCount + (everyoneAttempt ? 3 : 0),
  };
}

/**
 * Mencatat strike AutoMod ke sistem Warning + Moderation Case, lalu menjalankan eskalasi hukuman bertahap
 */
async function recordAutoModStrike(message, member, serverConfig, { ruleType, reason, details }) {
  const guild = message.guild;
  const user = message.author;
  const botUser = message.client?.user;

  // 1. Tambah warning ke database lokal
  addWarning(guild.id, user.id, {
    moderatorId: botUser?.id || 'AUTOMOD',
    moderatorTag: botUser?.tag || 'AutoMod',
    reason: `[AutoMod: ${ruleType}] ${reason}`,
    source: 'AUTOMOD',
    ruleType,
  });

  // 2. Catat Case di Prisma ModerationCaseManager (non-blocking)
  moderationCaseManager.createCase(guild.id, {
    targetId: user.id,
    targetTag: user.tag,
    moderatorId: botUser?.id || 'AUTOMOD',
    moderatorTag: botUser?.tag || 'AutoMod',
    action: 'WARN',
    reason: `[AutoMod: ${ruleType}] ${reason}`,
  }).catch(() => {});

  // 3. Hitung jumlah strike AutoMod dalam 24 jam terakhir
  const allWarnings = getWarnings(guild.id, user.id);
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  const recentStrikes = allWarnings.filter((w) => {
    const ts = w.timestamp ? new Date(w.timestamp).getTime() : 0;
    return ts >= cutoff;
  }).length;

  let escalationText = `Peringatan tercatat (Strike ke-${recentStrikes} dalam 24 jam).`;
  let escalatedAction = 'WARN';

  // 4. Jalankan eskalasi hukuman jika diaktifkan
  if (serverConfig.autoModStrikeEscalation !== false && member) {
    try {
      if (recentStrikes >= 7 && member.kickable) {
        await member.send({
          embeds: [
            BotEmbed.error(
              'Dikeluarkan dari Server (AutoMod Strike Escalation)',
              `Anda telah dikeluarkan dari **${guild.name}** karena mencapai **${recentStrikes} pelanggaran AutoMod** dalam 24 jam.\n` +
              `**Pelanggaran terakhir:** ${reason}`
            ),
          ],
        }).catch(() => {});
        await member.kick(`[AutoMod Escalation] Mencapai ${recentStrikes} strike dalam 24 jam (${ruleType})`);
        escalatedAction = 'KICK';
        escalationText = `👢 **Auto-Kick** dieksekusi (Strike ke-${recentStrikes}/7).`;
      } else if (recentStrikes >= 5 && member.moderatable) {
        await member.timeout(60 * 60 * 1000, `[AutoMod Escalation] Strike ke-${recentStrikes} (${ruleType})`);
        escalatedAction = 'TIMEOUT_1H';
        escalationText = `⏳ **Auto-Timeout 1 Jam** dieksekusi (Strike ke-${recentStrikes}).`;
      } else if (recentStrikes >= 3 && member.moderatable) {
        await member.timeout(15 * 60 * 1000, `[AutoMod Escalation] Strike ke-${recentStrikes} (${ruleType})`);
        escalatedAction = 'TIMEOUT_15M';
        escalationText = `⏳ **Auto-Timeout 15 Menit** dieksekusi (Strike ke-${recentStrikes}).`;
      }
    } catch (escErr) {
      console.warn('[AUTOMOD ESCALATION ERROR]', escErr.message);
    }
  }

  // 5. Kirim Log Keamanan
  const logChanId = serverConfig.logModChannel || serverConfig.logChannel;
  if (logChanId) {
    const logChan = guild.channels.cache.get(logChanId);
    if (logChan) {
      logChan.send({
        embeds: [
          BotEmbed.securityLog(
            `AutoMod: ${ruleType}`,
            user,
            message.channel,
            `${details}\n**Status Eskalasi:** ${escalationText}`,
            guild
          ),
        ],
      }).catch(() => {});
    }
  }

  return {
    recentStrikes,
    escalatedAction,
    escalationText,
  };
}

function resetDuplicateTracker() {
  duplicateTracker.clear();
}

module.exports = {
  detectPhishingLink,
  detectDuplicateSpam,
  detectBadword,
  analyzeMentions,
  recordAutoModStrike,
  resetDuplicateTracker,
  DEFAULT_BADWORDS,
};
