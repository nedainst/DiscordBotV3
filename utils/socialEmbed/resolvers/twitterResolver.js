/**
 * X / Twitter Platform Resolver
 * Mengambil metadata postingan (Tweet) via Official Twitter Publish oEmbed & API v2 jika tersedia.
 */

const BaseResolver = require('./baseResolver.js');
const NormalizedEmbedResult = require('../normalizedResult.js');
const { safeFetch } = require('../ssrfClient.js');

class TwitterResolver extends BaseResolver {
  constructor() {
    super('twitter');
  }

  canHandle(url, platform) {
    if (platform === 'twitter') return true;
    return /(?:twitter\.com|x\.com)\/[^/]+\/status\/\d+/i.test(url);
  }

  extractInfo(url) {
    try {
      const parsed = new URL(url);
      const match = parsed.pathname.match(/\/([^/]+)\/status\/(\d+)/i);
      if (match) {
        return { username: match[1], tweetId: match[2] };
      }
      return { username: null, tweetId: null };
    } catch (_) {
      return { username: null, tweetId: null };
    }
  }

  /**
   * Membersihkan HTML entitas dan tag dari output blockquote oEmbed
   */
  cleanHtmlText(html) {
    if (!html || typeof html !== 'string') return '';
    return html
      .replace(/<br\s*[\/]?>/gi, '\n')
      .replace(/<a\s+(?:[^>]*?\s+)?href="([^"]*)"[^>]*>(.*?)<\/a>/gi, '$2')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();
  }

  async resolve(url, options = {}) {
    const { username, tweetId } = this.extractInfo(url);

    // 1. Coba Twitter API v2 jika TWITTER_BEARER_TOKEN diatur
    const bearerToken = process.env.TWITTER_BEARER_TOKEN;
    if (bearerToken && tweetId) {
      try {
        const apiUrl = `https://api.twitter.com/2/tweets/${tweetId}?expansions=attachments.media_keys,author_id&media.fields=url,preview_image_url&user.fields=name,username,profile_image_url&tweet.fields=public_metrics,created_at`;
        const res = await safeFetch(apiUrl, {
          timeoutMs: 4000,
          headers: { Authorization: `Bearer ${bearerToken}` },
        });

        if (res.ok) {
          const payload = res.json();
          const tweet = payload.data;
          const user = payload.includes?.users?.[0];
          const media = payload.includes?.media?.[0];

          if (tweet) {
            return new NormalizedEmbedResult({
              platform: 'twitter',
              canonicalUrl: `https://x.com/${user?.username || username || 'i'}/status/${tweetId}`,
              sourceUrl: url,
              contentType: 'X / Twitter Post',
              title: null,
              description: tweet.text,
              creator: user ? {
                name: user.name,
                handle: `@${user.username}`,
                url: `https://x.com/${user.username}`,
                avatarUrl: user.profile_image_url,
              } : null,
              mediaUrl: media?.url || media?.preview_image_url || null,
              publishedAt: tweet.created_at ? new Date(tweet.created_at) : null,
              metrics: tweet.public_metrics ? {
                likes: tweet.public_metrics.like_count,
                comments: tweet.public_metrics.reply_count,
              } : null,
            });
          }
        }
      } catch (_) {
        // Fallback ke publish oEmbed
      }
    }

    // 2. Coba Official Twitter Publish oEmbed Endpoint (Bebas Token & Publik)
    try {
      const oembedUrl = `https://publish.twitter.com/oembed?url=${encodeURIComponent(url)}&omit_script=true`;
      const res = await safeFetch(oembedUrl, {
        timeoutMs: options.timeoutMs || 5000,
      });

      if (res.ok) {
        const data = res.json();
        let tweetText = null;
        let publishedAt = null;

        if (data.html) {
          // Ekstrak teks dalam tag <p>...</p>
          const pMatch = data.html.match(/<p[^>]*>(.*?)<\/p>/is);
          if (pMatch) {
            tweetText = this.cleanHtmlText(pMatch[1]);
          }

          // Ekstrak tanggal dari link terakhir di blockquote
          const dateMatch = data.html.match(/<a[^>]+>([A-Za-z]+ \d{1,2}, \d{4})<\/a><\/blockquote>/i);
          if (dateMatch) {
            const parsedDate = new Date(dateMatch[1]);
            if (!isNaN(parsedDate.getTime())) publishedAt = parsedDate;
          }
        }

        const creatorName = data.author_name || (username ? `@${username}` : 'X User');

        return new NormalizedEmbedResult({
          platform: 'twitter',
          canonicalUrl: url,
          sourceUrl: url,
          contentType: 'X / Twitter Post',
          title: null,
          description: tweetText || null,
          creator: {
            name: creatorName,
            handle: username ? `@${username}` : null,
            url: data.author_url || (username ? `https://x.com/${username}` : null),
          },
          publishedAt,
        });
      }
    } catch (_) {
      // oEmbed dibatasi atau postingan privat
    }

    // 3. Fallback jika oEmbed tidak dapat diakses
    return this.createFallback(url, 'Postingan privat, dihapus, atau dibatasi oleh X', {
      contentType: 'X / Twitter Post',
      title: username ? `Postingan X oleh @${username}` : 'Postingan X / Twitter',
      creator: username ? {
        name: `@${username}`,
        handle: `@${username}`,
        url: `https://x.com/${username}`,
      } : null,
    });
  }
}

module.exports = TwitterResolver;
