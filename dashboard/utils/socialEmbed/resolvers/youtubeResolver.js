/**
 * YouTube Platform Resolver
 * Mengambil metadata resmi video dan Shorts menggunakan YouTube oEmbed API & Data API v3 jika tersedia.
 */

const BaseResolver = require('./baseResolver.js');
const NormalizedEmbedResult = require('../normalizedResult.js');
const { safeFetch } = require('../ssrfClient.js');

class YouTubeResolver extends BaseResolver {
  constructor() {
    super('youtube');
  }

  canHandle(url, platform) {
    if (platform === 'youtube') return true;
    return /(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)/i.test(url);
  }

  extractVideoId(url) {
    try {
      const parsed = new URL(url);
      if (parsed.hostname.toLowerCase() === 'youtu.be') {
        return parsed.pathname.replace(/^\//, '').split('/')[0];
      }
      if (parsed.pathname.startsWith('/shorts/')) {
        return parsed.pathname.split('/shorts/')[1].split('/')[0];
      }
      if (parsed.pathname.startsWith('/live/')) {
        return parsed.pathname.split('/live/')[1].split('/')[0];
      }
      return parsed.searchParams.get('v') || null;
    } catch (_) {
      return null;
    }
  }

  /**
   * Mengonversi format durasi ISO 8601 (PT1H2M10S) menjadi teks terbaca (01:02:10)
   */
  formatDuration(isoDuration) {
    if (!isoDuration || typeof isoDuration !== 'string') return null;
    const match = isoDuration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!match) return null;

    const hours = parseInt(match[1] || '0', 10);
    const minutes = parseInt(match[2] || '0', 10);
    const seconds = parseInt(match[3] || '0', 10);

    if (hours > 0) {
      return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  async resolve(url, options = {}) {
    const videoId = this.extractVideoId(url);
    const isShorts = url.includes('/shorts/');
    const isLive = url.includes('/live/');
    const contentType = isShorts ? 'YouTube Shorts' : isLive ? 'YouTube Live' : 'YouTube Video';

    // 1. Coba Official YouTube oEmbed Endpoint (Bebas API Key & Resmi Google)
    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
      const res = await safeFetch(oembedUrl, {
        timeoutMs: options.timeoutMs || 5000,
        headers: { 'Accept': 'application/json' },
      });

      if (res.ok) {
        const data = res.json();
        const bestThumbnail = videoId
          ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
          : data.thumbnail_url;

        let metrics = null;
        let publishedAt = null;

        // 2. Jika pengembang menyediakan YOUTUBE_API_KEY, ambil metrik tambahan resmi
        const apiKey = process.env.YOUTUBE_API_KEY;
        if (apiKey && videoId) {
          try {
            const apiRes = await safeFetch(
              `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${videoId}&key=${apiKey}`,
              { timeoutMs: 3000 }
            );
            if (apiRes.ok) {
              const apiData = apiRes.json();
              const item = apiData.items?.[0];
              if (item) {
                publishedAt = item.snippet?.publishedAt || null;
                metrics = {
                  duration: this.formatDuration(item.contentDetails?.duration),
                  views: item.statistics?.viewCount ? parseInt(item.statistics.viewCount, 10) : undefined,
                  likes: item.statistics?.likeCount ? parseInt(item.statistics.likeCount, 10) : undefined,
                  comments: item.statistics?.commentCount ? parseInt(item.statistics.commentCount, 10) : undefined,
                };
              }
            }
          } catch (_) {
            // Biarkan fallback ke data oEmbed jika Data API gagal/rate-limit
          }
        }

        return new NormalizedEmbedResult({
          platform: 'youtube',
          canonicalUrl: url,
          sourceUrl: url,
          contentType,
          title: data.title,
          description: null,
          creator: {
            name: data.author_name,
            url: data.author_url,
          },
          mediaUrl: bestThumbnail,
          thumbnailUrl: data.thumbnail_url,
          publishedAt,
          metrics,
        });
      }
    } catch (err) {
      // oEmbed gagal atau video privat/dihapus
    }

    // 3. Fallback jika oEmbed gagal
    const fallbackThumbnail = videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
    return this.createFallback(url, 'Video privat, dihapus, atau oEmbed dibatasi', {
      contentType,
      title: videoId ? `YouTube Video [ID: ${videoId}]` : 'YouTube Video',
      mediaUrl: fallbackThumbnail,
    });
  }
}

module.exports = YouTubeResolver;
