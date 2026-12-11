/**
 * Reddit Platform Resolver
 * Mengambil metadata submission, subreddit, voting, dan media via Reddit JSON API & oEmbed.
 */

const BaseResolver = require('./baseResolver.js');
const NormalizedEmbedResult = require('../normalizedResult.js');
const { safeFetch } = require('../ssrfClient.js');

class RedditResolver extends BaseResolver {
  constructor() {
    super('reddit');
  }

  canHandle(url, platform) {
    if (platform === 'reddit') return true;
    return /(?:reddit\.com\/(?:r|user)\/[^/]+\/comments\/|redd\.it\/)/i.test(url);
  }

  extractInfo(url) {
    try {
      const parsed = new URL(url);
      if (parsed.hostname.toLowerCase() === 'redd.it') {
        const id = parsed.pathname.replace(/^\//, '').split('/')[0];
        return { postId: id, subreddit: null };
      }

      const match = parsed.pathname.match(/\/r\/([^/]+)\/comments\/([a-zA-Z0-9]+)/i);
      if (match) {
        return { subreddit: match[1], postId: match[2] };
      }
      return { subreddit: null, postId: null };
    } catch (_) {
      return { subreddit: null, postId: null };
    }
  }

  async resolve(url, options = {}) {
    const { subreddit, postId } = this.extractInfo(url);

    // 1. Coba Reddit JSON API
    if (postId) {
      try {
        const jsonUrl = subreddit
          ? `https://www.reddit.com/r/${subreddit}/comments/${postId}.json?raw_json=1`
          : `https://www.reddit.com/comments/${postId}.json?raw_json=1`;

        const res = await safeFetch(jsonUrl, {
          timeoutMs: options.timeoutMs || 5000,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; DiscordSocialEmbedBot/1.0; +https://discord.com)',
          },
        });

        if (res.ok) {
          const payload = res.json();
          const postData = payload?.[0]?.data?.children?.[0]?.data;

          if (postData) {
            const title = postData.title;
            const sub = postData.subreddit ? `r/${postData.subreddit}` : subreddit ? `r/${subreddit}` : 'Reddit';
            const author = postData.author ? `u/${postData.author}` : null;
            const description = postData.selftext ? postData.selftext.substring(0, 1500) : null;

            // Resolusi gambar preview terbaik
            let mediaUrl = null;
            if (postData.preview?.images?.[0]?.source?.url) {
              mediaUrl = postData.preview.images[0].source.url.replace(/&amp;/g, '&');
            } else if (postData.url && /\.(jpg|jpeg|png|gif|webp)$/i.test(postData.url)) {
              mediaUrl = postData.url;
            }

            const metrics = {
              score: postData.score || 0,
              comments: postData.num_comments || 0,
            };

            const publishedAt = postData.created_utc ? new Date(postData.created_utc * 1000) : null;

            return new NormalizedEmbedResult({
              platform: 'reddit',
              canonicalUrl: url,
              sourceUrl: url,
              contentType: `Reddit Post • ${sub}`,
              title,
              description,
              creator: {
                name: author || sub,
                handle: author,
                url: author ? `https://www.reddit.com/user/${postData.author}` : `https://www.reddit.com/${sub}`,
              },
              mediaUrl,
              publishedAt,
              metrics,
            });
          }
        }
      } catch (_) {
        // Fallback jika Reddit JSON rate-limit / terblokir
      }
    }

    // 2. Coba Reddit oEmbed Endpoint
    try {
      const oembedUrl = `https://www.reddit.com/oembed?url=${encodeURIComponent(url)}`;
      const res = await safeFetch(oembedUrl, { timeoutMs: 4000 });
      if (res.ok) {
        const data = res.json();
        return new NormalizedEmbedResult({
          platform: 'reddit',
          canonicalUrl: url,
          sourceUrl: url,
          contentType: subreddit ? `Reddit Post • r/${subreddit}` : 'Reddit Post',
          title: data.title || null,
          creator: {
            name: data.author_name ? `u/${data.author_name}` : null,
            url: data.author_url || null,
          },
        });
      }
    } catch (_) {}

    // 3. Fallback jujur jika kedua endpoint di atas gagal
    return this.createFallback(url, 'Postingan privat, NSFW, atau API Reddit dibatasi', {
      contentType: subreddit ? `Reddit Post • r/${subreddit}` : 'Reddit Post',
      title: subreddit ? `Postingan di r/${subreddit}` : 'Reddit Submission',
    });
  }
}

module.exports = RedditResolver;
