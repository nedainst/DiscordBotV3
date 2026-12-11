/**
 * TikTok Platform Resolver
 * Mengambil metadata video dan foto TikTok via Official TikTok oEmbed API.
 */

const BaseResolver = require('./baseResolver.js');
const NormalizedEmbedResult = require('../normalizedResult.js');
const { safeFetch } = require('../ssrfClient.js');

class TikTokResolver extends BaseResolver {
  constructor() {
    super('tiktok');
  }

  canHandle(url, platform) {
    if (platform === 'tiktok') return true;
    return /(?:tiktok\.com\/@[^/]+\/(?:video|photo)\/\d+|vm\.tiktok\.com\/|vt\.tiktok\.com\/)/i.test(url);
  }

  extractInfo(url) {
    try {
      const parsed = new URL(url);
      const videoMatch = parsed.pathname.match(/\/@([^/]+)\/(video|photo)\/(\d+)/i);
      if (videoMatch) {
        return {
          author: videoMatch[1],
          type: videoMatch[2],
          id: videoMatch[3],
          isShortlink: false,
        };
      }
      if (parsed.hostname.includes('vm.tiktok.com') || parsed.hostname.includes('vt.tiktok.com')) {
        return {
          author: null,
          type: 'video',
          id: parsed.pathname.replace(/^\//, ''),
          isShortlink: true,
        };
      }
      return { author: null, type: 'video', id: null, isShortlink: false };
    } catch (_) {
      return { author: null, type: 'video', id: null, isShortlink: false };
    }
  }

  async resolve(url, options = {}) {
    const info = this.extractInfo(url);
    const contentType = info.type === 'photo' ? 'TikTok Photo' : 'TikTok Video';

    // 1. Panggil Official TikTok oEmbed API
    try {
      const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`;
      const res = await safeFetch(oembedUrl, {
        timeoutMs: options.timeoutMs || 5000,
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; DiscordSocialEmbedBot/1.0; +https://discord.com)',
        },
      });

      if (res.ok) {
        const data = res.json();
        const authorName = data.author_name || (info.author ? `@${info.author}` : 'TikTok Creator');
        const authorUrl = data.author_url || (info.author ? `https://www.tiktok.com/@${info.author}` : null);

        return new NormalizedEmbedResult({
          platform: 'tiktok',
          canonicalUrl: url,
          sourceUrl: url,
          contentType,
          title: data.title || null,
          description: null,
          creator: {
            name: authorName,
            handle: info.author ? `@${info.author}` : null,
            url: authorUrl,
          },
          mediaUrl: data.thumbnail_url || null,
          thumbnailUrl: data.thumbnail_url || null,
        });
      }
    } catch (_) {
      // Fallback
    }

    // 2. Fallback jika oEmbed tidak dapat diakses
    return this.createFallback(url, 'Video privat, dihapus, atau dibatasi oleh TikTok', {
      contentType,
      title: info.author ? `TikTok Video oleh @${info.author}` : 'TikTok Video',
      creator: info.author ? {
        name: `@${info.author}`,
        handle: `@${info.author}`,
        url: `https://www.tiktok.com/@${info.author}`,
      } : null,
    });
  }
}

module.exports = TikTokResolver;
