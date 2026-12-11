/**
 * In-Memory Sliding Window Rate Limiter
 * Melindungi API Web Dashboard dari spam, brute-force, dan request flood.
 */

class RateLimiter {
  /**
   * @param {Object} options
   * @param {number} [options.windowMs=60000] - Jendela waktu dalam milidetik (default 1 menit)
   * @param {number} [options.max=100] - Maksimal request per jendela waktu
   * @param {string} [options.message='Terlalu banyak permintaan. Silakan coba lagi beberapa saat lagi.']
   */
  constructor(options = {}) {
    this.windowMs = options.windowMs || 60000;
    this.max = options.max || 100;
    this.message = options.message || 'Terlalu banyak permintaan. Silakan coba lagi beberapa saat lagi.';
    /** @type {Map<string, number[]>} IP/Key -> array of timestamps */
    this.requests = new Map();

    // Cleanup interval setiap 2 menit
    this.cleanupTimer = setInterval(() => this._cleanup(), 120000);
    if (this.cleanupTimer.unref) {
      this.cleanupTimer.unref();
    }
  }

  _cleanup() {
    const now = Date.now();
    for (const [key, timestamps] of this.requests.entries()) {
      const valid = timestamps.filter((t) => now - t < this.windowMs);
      if (valid.length === 0) {
        this.requests.delete(key);
      } else {
        this.requests.set(key, valid);
      }
    }
  }

  /**
   * Middleware express
   */
  middleware() {
    return (req, res, next) => {
      // Ambil identifier: IP klien atau user session
      const ip =
        req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
        req.socket?.remoteAddress ||
        'unknown_ip';

      const key = `${ip}:${req.baseUrl || req.path}`;
      const now = Date.now();

      let timestamps = this.requests.get(key) || [];
      // Hapus timestamp yang sudah di luar jendela waktu
      timestamps = timestamps.filter((t) => now - t < this.windowMs);

      if (timestamps.length >= this.max) {
        const oldest = timestamps[0];
        const retryAfterSec = Math.ceil((this.windowMs - (now - oldest)) / 1000);

        res.set('Retry-After', String(retryAfterSec));
        return res.status(429).json({
          error: this.message,
          retryAfterSeconds: retryAfterSec
        });
      }

      timestamps.push(now);
      this.requests.set(key, timestamps);

      res.set('X-RateLimit-Limit', String(this.max));
      res.set('X-RateLimit-Remaining', String(this.max - timestamps.length));

      next();
    };
  }
}

// Default limiter instansiasi
const generalLimiter = new RateLimiter({ windowMs: 60000, max: 120 });
const sensitiveActionLimiter = new RateLimiter({
  windowMs: 60000,
  max: 15,
  message: 'Batas tindakan tercapai. Demi keamanan, tunggu 1 menit sebelum mengirim aksi ini lagi.'
});

module.exports = {
  RateLimiter,
  generalLimiter: generalLimiter.middleware(),
  sensitiveActionLimiter: sensitiveActionLimiter.middleware()
};
