/**
 * Social Media Resolver Registry
 * Mengelola pendaftaran resolver, cache in-memory berbasis SafeLRUCache,
 * dan dispatching resolusi URL ke platform yang tepat.
 */

const SafeLRUCache = require('../safeLRUCache.js');
const { validateSocialUrl } = require('./urlDetector.js');
const YouTubeResolver = require('./resolvers/youtubeResolver.js');
const RedditResolver = require('./resolvers/redditResolver.js');
const TwitterResolver = require('./resolvers/twitterResolver.js');
const TikTokResolver = require('./resolvers/tiktokResolver.js');
const InstagramResolver = require('./resolvers/instagramResolver.js');

class ResolverRegistry {
  constructor({ cacheSize = 500, cacheTtlMs = 300000 } = {}) {
    this.resolvers = new Map();
    this.cache = new SafeLRUCache({ maxSize: cacheSize, ttlMs: cacheTtlMs });

    // Daftarkan 5 resolver platform bawaan
    this.register(new YouTubeResolver());
    this.register(new RedditResolver());
    this.register(new TwitterResolver());
    this.register(new TikTokResolver());
    this.register(new InstagramResolver());
  }

  /**
   * Mendaftarkan resolver baru
   * @param {import('./resolvers/baseResolver')} resolver
   */
  register(resolver) {
    if (!resolver || !resolver.name) {
      throw new Error('Resolver tidak valid untuk didaftarkan.');
    }
    this.resolvers.set(resolver.name.toLowerCase(), resolver);
  }

  /**
   * Mendapatkan resolver berdasarkan nama platform
   * @param {string} platform
   * @returns {import('./resolvers/baseResolver')|null}
   */
  getResolver(platform) {
    if (!platform) return null;
    return this.resolvers.get(platform.toLowerCase()) || null;
  }

  /**
   * Menemukan resolver yang mampu menangani URL
   * @param {string} url
   * @param {string} [platform]
   * @returns {import('./resolvers/baseResolver')|null}
   */
  findResolverForUrl(url, platform = null) {
    if (platform && this.resolvers.has(platform.toLowerCase())) {
      return this.resolvers.get(platform.toLowerCase());
    }

    for (const resolver of this.resolvers.values()) {
      if (resolver.canHandle(url, platform)) {
        return resolver;
      }
    }
    return null;
  }

  /**
   * Menyelesaikan URL postingan menjadi NormalizedEmbedResult dengan caching
   * @param {string} url
   * @param {Object} [options]
   * @param {boolean} [options.bypassCache=false]
   * @param {number} [options.timeoutMs=5000]
   * @returns {Promise<import('./normalizedResult')>}
   */
  async resolve(url, options = {}) {
    // 1. Validasi awal URL & platform
    const validation = validateSocialUrl(url);
    if (!validation.valid) {
      throw new Error(validation.error || 'URL tidak valid.');
    }

    const canonicalUrl = validation.canonicalUrl;

    // 2. Cek Cache (kecuali jika bypassCache diaktifkan)
    if (!options.bypassCache) {
      const cached = this.cache.get(canonicalUrl);
      if (cached) {
        return cached;
      }
    }

    // 3. Temukan resolver
    const resolver = this.getResolver(validation.platform) || this.findResolverForUrl(canonicalUrl, validation.platform);
    if (!resolver) {
      throw new Error(`Tidak ada resolver yang terdaftar untuk platform '${validation.platform}'.`);
    }

    // 4. Eksekusi resolusi
    const result = await resolver.resolve(canonicalUrl, options);

    // 5. Simpan ke Cache
    this.cache.set(canonicalUrl, result);

    return result;
  }

  /**
   * Bersihkan seluruh cache resolver
   */
  clearCache() {
    this.cache.clear();
  }

  /**
   * Ukuran cache saat ini
   */
  get cacheSize() {
    return this.cache.size;
  }
}

// Singleton instance
const registryInstance = new ResolverRegistry();

module.exports = {
  ResolverRegistry,
  resolverRegistry: registryInstance,
};
