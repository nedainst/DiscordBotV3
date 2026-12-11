/**
 * Internal Bot Event Bus
 * Menyediakan publish-subscribe event emitter terpusat untuk komunikasi antar-modul
 * dan memicu dispatcher integrasi eksternal (Outbound Webhooks, Integrations).
 */

const EventEmitter = require('events');
const crypto = require('crypto');

class BotEventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(100);
    /** @type {Array<Object>} Circular buffer riwayat event */
    this.history = [];
    this.maxHistorySize = 50;
  }

  /**
   * Mengirimkan event domain bot dengan payload terstandar
   * @param {string} eventName
   * @param {Object} [payload={}]
   * @returns {Object} Enriched event payload
   */
  emitDomainEvent(eventName, payload = {}) {
    const eventId = payload._eventId || `evt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const traceId = payload._traceId || `trc_${crypto.randomBytes(6).toString('hex')}`;
    const timestamp = payload._timestamp || new Date().toISOString();

    const enrichedPayload = {
      ...payload,
      _eventName: eventName,
      _eventId: eventId,
      _traceId: traceId,
      _timestamp: timestamp
    };

    // Simpan ke circular history buffer
    this.history.unshift({
      eventName,
      eventId,
      guildId: payload.guildId || null,
      timestamp,
      summary: payload.description || payload.action || eventName
    });

    if (this.history.length > this.maxHistorySize) {
      this.history.pop();
    }

    console.log(`[EVENT BUS] 📡 Event '${eventName}' diterbitkan (Guild: ${payload.guildId || 'N/A'}, ID: ${eventId}).`);
    this.emit(eventName, enrichedPayload);
    // Juga pancarkan ke wildcard listener '*' jika ada
    this.emit('*', eventName, enrichedPayload);

    return enrichedPayload;
  }

  /**
   * Berlangganan event dengan pembungkus penanganan error yang aman (non-crashing)
   * @param {string} eventName
   * @param {Function} handler
   */
  subscribe(eventName, handler) {
    const safeHandler = async (...args) => {
      try {
        await handler(...args);
      } catch (err) {
        console.error(`[EVENT BUS ERROR] Handler untuk event '${eventName}' gagal:`, err.message);
      }
    };
    this.on(eventName, safeHandler);
    return safeHandler;
  }

  /**
   * Mengambil riwayat event terbaru yang dipancarkan
   * @param {number} [limit=10]
   */
  getRecentEvents(limit = 10) {
    return this.history.slice(0, limit);
  }

  /**
   * Membersihkan riwayat event
   */
  clearHistory() {
    this.history = [];
  }
}

const eventBus = new BotEventBus();
module.exports = eventBus;
