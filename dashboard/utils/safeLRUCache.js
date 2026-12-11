/**
 * SafeLRUCache
 * Implementasi struktur data LRU (Least Recently Used) cache aman memori dengan:
 * - Batas ukuran maksimal (max capacity eviction)
 * - Time-To-Live (TTL) otomatis
 * - Zero external dependencies & O(1) performance via native JavaScript Map
 */
class SafeLRUCache {
  /**
   * @param {Object} options
   * @param {number} [options.maxSize=1000] - Batas maksimal jumlah entri di heap
   * @param {number} [options.ttlMs=60000] - Masa hidup entri (ms)
   */
  constructor({ maxSize = 1000, ttlMs = 60000 } = {}) {
    this.maxSize = Math.max(1, maxSize);
    this.ttlMs = Math.max(0, ttlMs);
    this.map = new Map();
  }

  set(key, value, customTtlMs = null) {
    if (this.map.has(key)) {
      this.map.delete(key);
    }

    // Eviksi entri paling lama (tertua) jika kapasitas penuh
    if (this.map.size >= this.maxSize) {
      const oldestKey = this.map.keys().next().value;
      this.map.delete(oldestKey);
    }

    const ttl = customTtlMs !== null ? customTtlMs : this.ttlMs;
    const expiresAt = ttl > 0 ? Date.now() + ttl : 0;

    this.map.set(key, { value, expiresAt });
    return this;
  }

  get(key) {
    const entry = this.map.get(key);
    if (!entry) return null;

    if (entry.expiresAt > 0 && Date.now() > entry.expiresAt) {
      this.map.delete(key);
      return null;
    }

    // Refresh urutan LRU ke posisi paling baru
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  has(key) {
    return this.get(key) !== null;
  }

  delete(key) {
    return this.map.delete(key);
  }

  clear() {
    this.map.clear();
  }

  get size() {
    return this.map.size;
  }

  /**
   * Pembersihan paksa entri kedaluwarsa secara periodik
   */
  sweepExpired() {
    const now = Date.now();
    for (const [key, entry] of this.map.entries()) {
      if (entry.expiresAt > 0 && now > entry.expiresAt) {
        this.map.delete(key);
      }
    }
  }
}

module.exports = SafeLRUCache;
