/**
 * Instagram Platform Resolver
 * Mengambil metadata postingan dan Reels via Meta Graph API Instagram oEmbed jika token tersedia.
 * Memberikan fallback jujur dan aman tanpa pembajakan sesi atau web scraping ilegal.
 */

const BaseResolver = require('./baseResolver.js');
const NormalizedEmbedResult = require('../normalizedResult.js');
const { safeFetch } = require('../ssrfClient.js');

class InstagramResolver extends BaseResolver {
  constructor() {
    super('instagram');
  }

  canHandle(url, platform) {
    if (platform === 'instagram') return true;
    return /(?:instagram\.com|instagr\.am)\/(?:p|reel|reels|tv)\/[a-zA-Z0-9_-]+/i.test(url);
  }

  extractInfo(url) {
    try {
      const parsed = new URL(url);
      const match = parsed.pathname.match(/\/(p|reel|reels|tv)\/([a-zA-Z0-9_-]+)/i);
      if (match) {
        const rawType = match[1].toLowerCase();
        const shortcode = match[2];
        const isReel = rawType === 'reel' || rawType === 'reels';
        const isTv = rawType === 'tv';
        const contentType = isReel ? 'Instagram Reel' : isTv ? 'Instagram TV' : 'Instagram Post';
        return { shortcode, contentType };
      }
      return { shortcode: null, contentType: 'Instagram Post' };
    } catch (_) {
      return { shortcode: null, contentType: 'Instagram Post' };
    }
  }

  getMetaAccessToken() {
    if (process.env.INSTAGRAM_ACCESS_TOKEN) return process.env.INSTAGRAM_ACCESS_TOKEN;
    if (process.env.META_APP_TOKEN) return process.env.META_APP_TOKEN;
    if (process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET) {
      return `${process.env.INSTAGRAM_APP_ID}|${process.env.INSTAGRAM_APP_SECRET}`;
    }
    return null;
  }

  async resolve(url, options = {}) {
    const { shortcode, contentType } = this.extractInfo(url);
    const metaToken = this.getMetaAccessToken();

    // 1. Jika Meta Graph Access Token tersedia, panggil Official Instagram oEmbed
    if (metaToken) {
      try {
        const oembedUrl = `https://graph.facebook.com/v19.0/instagram_oembed?url=${encodeURIComponent(url)}&access_token=${metaToken}`;
        const res = await safeFetch(oembedUrl, {
          timeoutMs: options.timeoutMs || 5000,
        });

        if (res.ok) {
          const data = res.json();
          return new NormalizedEmbedResult({
            platform: 'instagram',
            canonicalUrl: url,
            sourceUrl: url,
            contentType,
            title: data.author_name ? `${contentType} oleh ${data.author_name}` : contentType,
            description: data.title || null, // Caption Instagram berada pada field title di oEmbed Meta
            creator: {
              name: data.author_name || null,
              url: data.author_url || null,
            },
            thumbnailUrl: data.thumbnail_url || null,
            mediaUrl: data.thumbnail_url || null,
          });
        }
      } catch (_) {
        // Fallback jika token kadaluarsa atau API error
      }
    }

    // 2. Fallback yang jujur dan transparan sesuai batasan platform Meta
    const fallbackReason = metaToken
      ? 'Postingan privat atau dibatasi oleh Instagram'
      : 'Memerlukan INSTAGRAM_ACCESS_TOKEN untuk preview caption otomatis';

    return this.createFallback(url, fallbackReason, {
      contentType,
      title: shortcode ? `${contentType} [${shortcode}]` : contentType,
      description: `[Buka postingan langsung di Instagram](${url})`,
    });
  }
}

module.exports = InstagramResolver;
