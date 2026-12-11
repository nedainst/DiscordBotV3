/**
 * Base Platform Resolver Interface
 * Standar kontrak untuk semua platform resolver
 */

const NormalizedEmbedResult = require('../normalizedResult.js');

class BaseResolver {
  constructor(name) {
    if (!name) throw new Error('BaseResolver membutuhkan nama resolver.');
    this.name = name;
  }

  /**
   * Memeriksa apakah resolver ini dapat menangani URL
   * @param {string} url
   * @param {string} [platform]
   * @returns {boolean}
   */
  canHandle(url, platform) {
    throw new Error('Metode canHandle() harus diimplementasikan oleh subclass.');
  }

  /**
   * Menjalankan resolusi metadata untuk URL
   * @param {string} url
   * @param {Object} [options]
   * @returns {Promise<NormalizedEmbedResult>}
   */
  async resolve(url, options = {}) {
    throw new Error('Metode resolve() harus diimplementasikan oleh subclass.');
  }

  /**
   * Menghasilkan fallback yang aman dan jujur saat metadata eksternal tidak dapat diakses
   * @param {string} url
   * @param {string} reason
   * @param {Object} [extra]
   * @returns {NormalizedEmbedResult}
   */
  createFallback(url, reason = 'Akses metadata dibatasi', extra = {}) {
    return new NormalizedEmbedResult({
      platform: this.name,
      canonicalUrl: url,
      sourceUrl: url,
      title: extra.title || null,
      description: extra.description || null,
      creator: extra.creator || null,
      mediaUrl: extra.mediaUrl || null,
      thumbnailUrl: extra.thumbnailUrl || null,
      contentType: extra.contentType || null,
      isFallback: true,
      fallbackReason: reason,
    });
  }
}

module.exports = BaseResolver;
