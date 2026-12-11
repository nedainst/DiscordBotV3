/**
 * Outbound Webhook Dispatcher
 * Mengirimkan data event bot secara asinkron ke URL Webhook eksternal terdaftar
 * dilengkapi:
 * 1. Proteksi SSRF (Validasi Host, IP privat, Port berbahaya, DNS rebinding)
 * 2. Tanda tangan kriptografis HMAC-SHA256 (X-Hub-Signature-256) dengan perlindungan secret
 * 3. Retry cerdas dengan exponential backoff (hanya retry 5xx & kegagalan jaringan, tidak retry 4xx)
 * 4. Pembatasan ukuran payload (Max 512KB) dan batas waktu koneksi (Timeout 5s)
 * 5. Idempotency Key & header pengiriman terstandar
 * 6. Pencatatan delivery history permanen di basis data.
 */

const crypto = require('crypto');
const { prisma } = require('../db/prismaClient');
const { validateSafeUrl } = require('../security/ssrfGuard');
const eventBus = require('./eventBus');

const MAX_PAYLOAD_BYTES = 512 * 1024; // 512 KB
const DEFAULT_TIMEOUT_MS = 5000;      // 5 Detik

class WebhookDispatcher {
  constructor() {
    this.isListening = false;
    /** @type {Set<string>} Cache deduplikasi idempotency pengiriman: `${endpointId}_${eventId}` */
    this.processedDeliveries = new Set();
  }

  /**
   * Menghubungkan dispatcher dengan Bot Event Bus
   */
  init() {
    if (this.isListening) return;

    const supportedEvents = [
      'MODERATION_ACTION',
      'TICKET_OPENED',
      'TICKET_CLOSED',
      'ECONOMY_TRANSACTION',
      'MEMBER_JOIN',
      'MEMBER_LEAVE',
      'GITHUB_EVENT',
      'RSS_FEED',
      'VERIFICATION_SUCCESS'
    ];

    supportedEvents.forEach((eventName) => {
      eventBus.on(eventName, (payload) => {
        this.dispatch(eventName, payload).catch((err) => {
          console.error(`[WEBHOOK DISPATCHER] Error saat memproses event '${eventName}':`, err.message);
        });
      });
    });

    this.isListening = true;
    console.log('[WEBHOOK DISPATCHER] 🔌 Dispatcher Webhook siap mendengarkan domain events.');
  }

  /**
   * Masking rahasia agar aman ditampilkan di antarmuka publik/log
   * @param {string} secret
   * @returns {string}
   */
  maskSecret(secret) {
    if (!secret) return 'Tidak Disetel';
    if (secret.length <= 6) return '••••••';
    return `${secret.substring(0, 3)}••••••${secret.substring(secret.length - 3)}`;
  }

  /**
   * Mengirimkan payload event ke seluruh endpoint webhook yang berlangganan
   * @param {string} eventType
   * @param {Object} payload
   */
  async dispatch(eventType, payload) {
    const guildId = payload.guildId;
    if (!guildId) return [];

    const endpoints = await prisma.webhookEndpoint.findMany({
      where: {
        guildId,
        active: true
      }
    });

    if (endpoints.length === 0) return [];

    const dispatchPromises = [];

    for (const endpoint of endpoints) {
      let subs = [];
      try {
        subs = JSON.parse(endpoint.eventSubscriptions || '[]');
      } catch (_) {
        subs = [];
      }

      const isSubscribed = subs.includes('*') || subs.includes('ALL') || subs.includes(eventType);
      if (!isSubscribed) continue;

      dispatchPromises.push(
        this.sendWithRetry(endpoint, eventType, payload).catch((err) => {
          console.warn(`[WEBHOOK DISPATCHER] Pengiriman ke '${endpoint.name}' terputus:`, err.message);
        })
      );
    }

    return Promise.all(dispatchPromises);
  }

  /**
   * Mengirim request HTTP POST ke endpoint dengan retry exponential backoff
   * @param {import('@prisma/client').WebhookEndpoint} endpoint
   * @param {string} eventType
   * @param {Object} payload
   * @param {Object} [options]
   * @param {number} [options.maxRetries=3]
   * @param {number} [options.initialBackoffMs=1000]
   * @param {number} [options.timeoutMs=5000]
   * @param {boolean} [options.allowLoopback=false]
   * @returns {Promise<Object>} Delivery result
   */
  async sendWithRetry(endpoint, eventType, payload, options = {}) {
    const maxRetries = options.maxRetries !== undefined ? options.maxRetries : 3;
    const initialBackoffMs = options.initialBackoffMs !== undefined ? options.initialBackoffMs : 1000;
    const timeoutMs = options.timeoutMs !== undefined ? options.timeoutMs : DEFAULT_TIMEOUT_MS;
    const allowLoopback = options.allowLoopback || false;

    const eventId = payload._eventId || `evt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const dedupeKey = `${endpoint.id}_${eventId}`;

    // 1. Idempotency Check: Cegah pengiriman ganda event yang sama ke endpoint yang sama
    if (this.processedDeliveries.has(dedupeKey)) {
      console.log(`[WEBHOOK DISPATCHER] ⏩ Event '${eventId}' telah berhasil dikirim ke '${endpoint.name}'. Melewati duplikat.`);
      return { skippedDuplicate: true, eventId };
    }

    // 2. Proteksi SSRF (Validasi Host, IP privat & Port)
    const ssrfCheck = await validateSafeUrl(endpoint.targetUrl, { allowLoopback });
    if (!ssrfCheck.safe) {
      const blockedDelivery = await this._logDelivery({
        endpointId: endpoint.id,
        eventType,
        payload: JSON.stringify(payload),
        statusCode: 400,
        responseBody: `SSRF Blocked: ${ssrfCheck.reason}`,
        success: false,
        retryCount: 0
      });

      console.warn(`[WEBHOOK SSRF BLOCKED] Target URL '${endpoint.targetUrl}' diblokir: ${ssrfCheck.reason}`);
      return { success: false, statusCode: 400, reason: ssrfCheck.reason, deliveryId: blockedDelivery?.id };
    }

    // 3. Batasi Ukuran Payload (Payload Size Limit)
    const payloadObject = {
      event: eventType,
      eventId,
      timestamp: new Date().toISOString(),
      data: payload
    };
    const payloadString = JSON.stringify(payloadObject);
    const payloadBytes = Buffer.byteLength(payloadString, 'utf8');

    if (payloadBytes > MAX_PAYLOAD_BYTES) {
      const oversizedDelivery = await this._logDelivery({
        endpointId: endpoint.id,
        eventType,
        payload: `[Payload Oversized: ${payloadBytes} bytes]`,
        statusCode: 413,
        responseBody: `Payload Too Large (${payloadBytes} bytes). Batas maksimum adalah ${MAX_PAYLOAD_BYTES} bytes.`,
        success: false,
        retryCount: 0
      });

      console.warn(`[WEBHOOK OVERSIZED] Payload untuk '${endpoint.name}' melebihi batas (${payloadBytes} bytes).`);
      return { success: false, statusCode: 413, reason: 'Payload Too Large', deliveryId: oversizedDelivery?.id };
    }

    // 4. Header & HMAC-SHA256 Signature (Secret Protection)
    const headers = {
      'Content-Type': 'application/json',
      'User-Agent': 'DiscordBot-WebhookDispatcher/2.0',
      'X-Event-Type': eventType,
      'X-Event-Id': eventId,
      'X-Idempotency-Key': eventId
    };

    if (endpoint.secretKey) {
      const signature = crypto
        .createHmac('sha256', endpoint.secretKey)
        .update(payloadString)
        .digest('hex');
      headers['X-Hub-Signature-256'] = `sha256=${signature}`;
    }

    // 5. Eksekusi dengan Exponential Backoff & Timeout
    let attempt = 0;
    let success = false;
    let statusCode = null;
    let responseBody = null;

    while (attempt < maxRetries && !success) {
      attempt++;
      try {
        const controller = new AbortController();
        const timeoutTimer = setTimeout(() => controller.abort(), timeoutMs);

        const res = await fetch(endpoint.targetUrl, {
          method: 'POST',
          headers,
          body: payloadString,
          signal: controller.signal
        });

        clearTimeout(timeoutTimer);
        statusCode = res.status;
        const text = await res.text().catch(() => '');
        responseBody = text.substring(0, 1500);

        if (res.ok) {
          success = true;
          break;
        }

        // Kebijakan Retry: Jika status adalah 4xx Client Error (kecuali 429 Rate Limit),
        // JANGAN RETRY karena kesalahan berada pada klien/format request.
        if (statusCode >= 400 && statusCode < 500 && statusCode !== 429) {
          console.log(`[WEBHOOK DISPATCHER] Status HTTP ${statusCode} (Client Error). Tidak melakukan retry ke '${endpoint.name}'.`);
          break;
        }
      } catch (reqErr) {
        if (reqErr.name === 'AbortError') {
          responseBody = `Batas waktu koneksi terlampaui (Timeout ${timeoutMs}ms)`;
          statusCode = 504;
        } else {
          responseBody = reqErr.message;
          statusCode = 503;
        }
      }

      // Tunggu exponential backoff jika belum berhasil dan masih ada sisa percobaan
      if (attempt < maxRetries && !success) {
        const backoffMs = Math.min(initialBackoffMs * Math.pow(2, attempt - 1), 30000);
        console.log(`[WEBHOOK RETRY] Percobaan ke-${attempt} gagal (${statusCode}). Menunggu backoff ${backoffMs}ms...`);
        await new Promise((r) => setTimeout(r, backoffMs));
      }
    }

    // 6. Catat riwayat pengiriman ke basis data
    const deliveryRecord = await this._logDelivery({
      endpointId: endpoint.id,
      eventType,
      payload: payloadString,
      statusCode,
      responseBody,
      success,
      retryCount: attempt - 1
    });

    if (success) {
      // Simpan ke deduplikasi set
      this.processedDeliveries.add(dedupeKey);
      if (this.processedDeliveries.size > 1000) {
        // Bersihkan entri lama jika terlalu besar
        const first = this.processedDeliveries.values().next().value;
        this.processedDeliveries.delete(first);
      }
      console.log(`[WEBHOOK DISPATCHER] ✅ Berhasil terkirim ke '${endpoint.name}' (${statusCode}).`);
    } else {
      console.warn(`[WEBHOOK DISPATCHER] ❌ Gagal terkirim ke '${endpoint.name}' setelah ${attempt} percobaan (${statusCode}).`);
    }

    return {
      success,
      statusCode,
      retryCount: attempt - 1,
      responseBody,
      deliveryId: deliveryRecord?.id
    };
  }

  /**
   * Helper pencatatan delivery ke database
   * @private
   */
  async _logDelivery(data) {
    try {
      return await prisma.webhookDelivery.create({ data });
    } catch (err) {
      console.warn('[WEBHOOK LOG DB ERROR]', err.message);
      return null;
    }
  }

  /**
   * Mengambil riwayat pengiriman untuk endpoint tertentu
   * @param {string} endpointId
   * @param {number} [limit=10]
   */
  async getDeliveryHistory(endpointId, limit = 10) {
    return prisma.webhookDelivery.findMany({
      where: { endpointId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 50)
    });
  }

  /**
   * Menghapus seluruh riwayat pengiriman untuk endpoint tertentu
   * @param {string} endpointId
   */
  async clearDeliveryHistory(endpointId) {
    return prisma.webhookDelivery.deleteMany({
      where: { endpointId }
    });
  }
}

const webhookDispatcher = new WebhookDispatcher();
module.exports = webhookDispatcher;
