/**
 * Normalized Result Schema for Social Media Embedder
 * Memastikan setiap platform resolver mengembalikan struktur data yang konsisten,
 * tervalidasi, dan bebas dari data palsu (no hallucinations).
 */

class NormalizedEmbedResult {
  /**
   * @param {Object} data
   * @param {string} data.platform - 'youtube' | 'twitter' | 'tiktok' | 'reddit' | 'instagram'
   * @param {string} data.canonicalUrl - Tautan terstandarisasi bebas parameter tracking
   * @param {string} [data.sourceUrl] - URL asli yang diberikan user
   * @param {string} [data.contentType] - Label konten, misal: 'YouTube Video', 'X / Twitter Post'
   * @param {string|null} [data.title=null] - Judul postingan jika tersedia nyata
   * @param {string|null} [data.description=null] - Deskripsi atau teks caption asli
   * @param {Object|null} [data.creator=null] - Informasi pembuat/kreator konten
   * @param {string} [data.creator.name] - Nama akun / channel
   * @param {string} [data.creator.handle] - Username (@handle)
   * @param {string} [data.creator.url] - Tautan profil pembuat
   * @param {string} [data.creator.avatarUrl] - Avatar kreator jika tersedia
   * @param {string|null} [data.mediaUrl=null] - URL media banner utama yang aman
   * @param {string|null} [data.thumbnailUrl=null] - URL thumbnail kecil
   * @param {Date|string|null} [data.publishedAt=null] - Waktu publikasi jika tersedia
   * @param {Object|null} [data.metrics=null] - Metrik riil (views, likes, score, duration)
   * @param {boolean} [data.isFallback=false] - True jika resolver menggunakan fallback jujur
   * @param {string|null} [data.fallbackReason=null] - Alasan fallback jika relevan
   */
  constructor({
    platform,
    canonicalUrl,
    sourceUrl = null,
    contentType = null,
    title = null,
    description = null,
    creator = null,
    mediaUrl = null,
    thumbnailUrl = null,
    publishedAt = null,
    metrics = null,
    isFallback = false,
    fallbackReason = null,
  }) {
    if (!platform || !canonicalUrl) {
      throw new Error('NormalizedEmbedResult membutuhkan platform dan canonicalUrl.');
    }

    this.platform = platform.toLowerCase();
    this.canonicalUrl = canonicalUrl;
    this.sourceUrl = sourceUrl || canonicalUrl;
    this.contentType = contentType || this._defaultContentType(this.platform);
    this.title = title ? String(title).trim() : null;
    this.description = description ? String(description).trim() : null;
    this.creator = creator && typeof creator === 'object' ? {
      name: creator.name ? String(creator.name).trim() : null,
      handle: creator.handle ? String(creator.handle).trim() : null,
      url: creator.url ? String(creator.url).trim() : null,
      avatarUrl: creator.avatarUrl ? String(creator.avatarUrl).trim() : null,
    } : null;
    this.mediaUrl = mediaUrl ? String(mediaUrl).trim() : null;
    this.thumbnailUrl = thumbnailUrl ? String(thumbnailUrl).trim() : null;
    this.publishedAt = publishedAt || null;
    this.metrics = metrics && typeof metrics === 'object' ? metrics : null;
    this.isFallback = Boolean(isFallback);
    this.fallbackReason = fallbackReason || null;
  }

  _defaultContentType(platform) {
    switch (platform) {
      case 'youtube': return 'YouTube Video';
      case 'twitter': return 'X / Twitter Post';
      case 'tiktok': return 'TikTok Video';
      case 'reddit': return 'Reddit Post';
      case 'instagram': return 'Instagram Post';
      default: return 'Social Media Post';
    }
  }

  toJSON() {
    return {
      platform: this.platform,
      canonicalUrl: this.canonicalUrl,
      sourceUrl: this.sourceUrl,
      contentType: this.contentType,
      title: this.title,
      description: this.description,
      creator: this.creator,
      mediaUrl: this.mediaUrl,
      thumbnailUrl: this.thumbnailUrl,
      publishedAt: this.publishedAt,
      metrics: this.metrics,
      isFallback: this.isFallback,
      fallbackReason: this.fallbackReason,
    };
  }
}

module.exports = NormalizedEmbedResult;
