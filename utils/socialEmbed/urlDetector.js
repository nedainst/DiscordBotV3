/**
 * URL Detector & Strict Platform Validator for Social Media Embedder
 * Menemukan, memvalidasi, dan mengklasifikasikan tautan media sosial secara aman.
 * Mencegah domain spoofing, protokol berbahaya, dan payload flood.
 */

const { URL } = require('url');

// Strict hostname sets per platform (Exact match only - NO loose substring matching!)
const PLATFORM_HOSTS = {
  youtube: new Set([
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'youtu.be',
    'music.youtube.com',
  ]),
  twitter: new Set([
    'twitter.com',
    'www.twitter.com',
    'x.com',
    'www.x.com',
    'mobile.twitter.com',
    'mobile.x.com',
    't.co',
  ]),
  tiktok: new Set([
    'tiktok.com',
    'www.tiktok.com',
    'm.tiktok.com',
    'vm.tiktok.com',
    'vt.tiktok.com',
  ]),
  reddit: new Set([
    'reddit.com',
    'www.reddit.com',
    'old.reddit.com',
    'redd.it',
  ]),
  instagram: new Set([
    'instagram.com',
    'www.instagram.com',
    'instagr.am',
  ]),
};

// All allowed hosts combined for fast pre-filtering
const ALL_ALLOWED_HOSTS = new Set();
for (const hostSet of Object.values(PLATFORM_HOSTS)) {
  for (const host of hostSet) {
    ALL_ALLOWED_HOSTS.add(host);
  }
}

// Regex to extract raw URLs with http/https from text
const RAW_URL_REGEX = /https?:\/\/[^\s<>"'`]+/gi;

/**
 * Validasi apakah hostname adalah domain platform resmi
 * @param {string} hostname
 * @returns {string|null} Platform name or null if untrusted
 */
function identifyPlatform(hostname) {
  if (!hostname || typeof hostname !== 'string') return null;
  const lowerHost = hostname.toLowerCase();

  for (const [platform, hosts] of Object.entries(PLATFORM_HOSTS)) {
    if (hosts.has(lowerHost)) {
      return platform;
    }
  }
  return null;
}

/**
 * Validasi dan parse sebuah URL string menjadi objek terverifikasi
 * @param {string} rawUrl
 * @returns {{ valid: boolean, platform?: string, parsedUrl?: URL, canonicalUrl?: string, error?: string }}
 */
function validateSocialUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, error: 'URL kosong atau tidak valid.' };
  }

  // Bersihkan tanda baca di akhir URL jika tertangkap dari teks chat (misal: "lihat https://x.com/abc!")
  let cleanUrl = rawUrl.trim().replace(/[.,;!?)]+$/, '');

  let parsed;
  try {
    parsed = new URL(cleanUrl);
  } catch (err) {
    return { valid: false, error: 'Format URL tidak valid.' };
  }

  // 1. Wajib HTTP atau HTTPS
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: `Protokol '${parsed.protocol}' dilarang. Hanya http/https yang diizinkan.` };
  }

  // 2. Cegah kredensial dalam URL (misal: https://user:pass@youtube.com)
  if (parsed.username || parsed.password) {
    return { valid: false, error: 'URL dengan kredensial otentikasi dilarang.' };
  }

  // 3. Identifikasi platform melalui strict hostname matching
  const platform = identifyPlatform(parsed.hostname);
  if (!platform) {
    return { valid: false, error: `Domain '${parsed.hostname}' bukan merupakan platform media sosial yang didukung.` };
  }

  // 4. Validasi path dan bentuk postingan spesifik tiap platform
  const path = parsed.pathname;

  if (platform === 'youtube') {
    // youtube.com/watch?v=... atau /shorts/... atau youtu.be/... atau /live/...
    const isWatch = path === '/watch' && parsed.searchParams.has('v');
    const isShorts = path.startsWith('/shorts/');
    const isLive = path.startsWith('/live/');
    const isYoutuBe = parsed.hostname.toLowerCase() === 'youtu.be' && path.length > 1;
    const isEmbed = path.startsWith('/embed/');

    if (!isWatch && !isShorts && !isLive && !isYoutuBe && !isEmbed) {
      return { valid: false, error: 'Tautan YouTube harus berupa tautan video, shorts, atau live.' };
    }
  } else if (platform === 'twitter') {
    // twitter.com/user/status/123 atau x.com/user/status/123 atau t.co/abc
    const isStatus = /\/[^/]+\/status\/\d+/i.test(path);
    const isShortTco = parsed.hostname.toLowerCase() === 't.co' && path.length > 1;

    if (!isStatus && !isShortTco) {
      return { valid: false, error: 'Tautan X/Twitter harus berupa tautan postingan/tweet spesifik.' };
    }
  } else if (platform === 'tiktok') {
    // tiktok.com/@user/video/123 atau vm.tiktok.com/abc atau vt.tiktok.com/abc
    const isVideo = /\/@[^/]+\/(video|photo)\/\d+/i.test(path);
    const isShortVm = (parsed.hostname.toLowerCase() === 'vm.tiktok.com' || parsed.hostname.toLowerCase() === 'vt.tiktok.com') && path.length > 1;
    const isShortT = /^\/t\/[a-zA-Z0-9_-]+/i.test(path);

    if (!isVideo && !isShortVm && !isShortT) {
      return { valid: false, error: 'Tautan TikTok harus berupa tautan video atau shortlink yang valid.' };
    }
  } else if (platform === 'reddit') {
    // reddit.com/r/sub/comments/id/... atau redd.it/id atau /user/sub/comments/id
    const isSubmission = /\/r\/[^/]+\/comments\/[a-zA-Z0-9]+/i.test(path) || /\/user\/[^/]+\/comments\/[a-zA-Z0-9]+/i.test(path);
    const isReddIt = parsed.hostname.toLowerCase() === 'redd.it' && path.length > 1;

    if (!isSubmission && !isReddIt) {
      return { valid: false, error: 'Tautan Reddit harus berupa tautan submission atau post.' };
    }
  } else if (platform === 'instagram') {
    // instagram.com/p/id atau /reel/id atau /reels/id atau /tv/id
    const isPost = /^\/(p|reel|reels|tv)\/[a-zA-Z0-9_-]+/i.test(path);

    if (!isPost) {
      return { valid: false, error: 'Tautan Instagram harus berupa tautan post, reel, atau video.' };
    }
  }

  // Canonicalize URL: paksa HTTPS, hilangkan query parameter pelacak yang tidak relevan (seperti igsh, utm_source, s, t)
  const canonicalUrl = buildCanonicalUrl(platform, parsed);

  return {
    valid: true,
    platform,
    parsedUrl: parsed,
    canonicalUrl,
  };
}

/**
 * Menghapus query tracking (utm_*, igsh, ref, fbclid, s, t) dan membuat canonical URL bersih
 * @param {string} platform
 * @param {URL} parsed
 * @returns {string}
 */
function buildCanonicalUrl(platform, parsed) {
  const url = new URL(parsed.toString());
  url.protocol = 'https:';

  // Hapus parameter umum tracking
  const trackingParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'igsh', 'feature', 'ref', 'source'];
  for (const param of trackingParams) {
    url.searchParams.delete(param);
  }

  if (platform === 'youtube') {
    if (url.hostname.toLowerCase() === 'youtu.be') {
      const vidId = url.pathname.replace(/^\//, '').split('/')[0];
      return `https://www.youtube.com/watch?v=${vidId}`;
    }
    // Pertahankan 'v' dan 't' jika ada
    const v = url.searchParams.get('v');
    if (v) {
      const t = url.searchParams.get('t');
      return t ? `https://www.youtube.com/watch?v=${v}&t=${t}` : `https://www.youtube.com/watch?v=${v}`;
    }
  } else if (platform === 'twitter') {
    // Normalisasi x.com / mobile.twitter.com ke twitter.com atau x.com
    url.searchParams.delete('s');
    url.searchParams.delete('t');
    url.hostname = 'x.com';
  } else if (platform === 'instagram') {
    url.hostname = 'www.instagram.com';
    url.search = '';
  } else if (platform === 'tiktok') {
    if (url.hostname.toLowerCase() === 'm.tiktok.com') {
      url.hostname = 'www.tiktok.com';
    }
    url.search = '';
  } else if (platform === 'reddit') {
    url.hostname = 'www.reddit.com';
    url.search = '';
  }

  return url.toString();
}

/**
 * Ekstrak tautan media sosial dari pesan chat dengan batas maksimal dan deduplikasi
 * @param {string} text
 * @param {Object} [options]
 * @param {number} [options.maxUrls=3]
 * @param {Object} [options.enabledPlatforms]
 * @returns {Array<{ rawUrl: string, canonicalUrl: string, platform: string, parsedUrl: URL }>}
 */
function extractSocialUrls(text, options = {}) {
  if (!text || typeof text !== 'string') return [];

  const maxUrls = Math.max(1, Math.min(options.maxUrls || 3, 5));
  const enabledPlatforms = options.enabledPlatforms || {
    youtube: true,
    twitter: true,
    tiktok: true,
    reddit: true,
    instagram: true,
  };

  const matches = text.match(RAW_URL_REGEX);
  if (!matches) return [];

  const results = [];
  const seenCanonical = new Set();

  for (const raw of matches) {
    if (results.length >= maxUrls) break;

    const validated = validateSocialUrl(raw);
    if (!validated.valid) continue;

    // Cek apakah platform aktif dalam konfigurasi
    if (enabledPlatforms[validated.platform] === false) continue;

    // Deduplikasi
    if (seenCanonical.has(validated.canonicalUrl)) continue;

    seenCanonical.add(validated.canonicalUrl);
    results.push({
      rawUrl: raw,
      canonicalUrl: validated.canonicalUrl,
      platform: validated.platform,
      parsedUrl: validated.parsedUrl,
    });
  }

  return results;
}

module.exports = {
  PLATFORM_HOSTS,
  ALL_ALLOWED_HOSTS,
  identifyPlatform,
  validateSocialUrl,
  buildCanonicalUrl,
  extractSocialUrls,
};
