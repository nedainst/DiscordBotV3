const crypto = require('crypto');
const { EmbedBuilder } = require('discord.js');
const { prisma } = require('./db/prismaClient.js');
const webhookDispatcher = require('./integrations/webhookDispatcher.js');
const { validateSafeUrl } = require('./security/ssrfGuard.js');
const { messageRenderer } = require('./messages/messageRenderer.js');

class IntegrationHub {
  // -----------------------------------------------------------------
  // 1. TEMPLATE RENDERING (SAFE STRING & EMBED REPLACEMENT)
  // -----------------------------------------------------------------

  /**
   * Mengganti variabel dalam template teks seperti {{event.title}}, {{user.name}} secara aman
   * (Tanpa evaluasi kode, anti-RCE / anti-injection)
   * @param {string} template
   * @param {Object} context
   */
  renderTemplateString(template, context = {}) {
    if (!template || typeof template !== 'string') return '';

    return template.replace(/{{\s*([\w.]+)\s*}}/g, (match, path) => {
      const parts = path.split('.');
      let val = context;

      for (const p of parts) {
        if (val && typeof val === 'object' && p in val) {
          val = val[p];
        } else {
          return match; // Biarkan utuh jika variabel tidak ditemukan
        }
      }

      return val !== undefined && val !== null ? String(val) : '';
    });
  }

  /**
   * Merender payload embed kustom dari template yang disimpan
   * @param {Object} embedTemplate
   * @param {Object} context
   */
  renderEmbedTemplate(embedTemplate, context = {}) {
    if (!embedTemplate) return null;

    const embed = new EmbedBuilder();

    if (embedTemplate.title) {
      embed.setTitle(this.renderTemplateString(embedTemplate.title, context));
    }
    if (embedTemplate.description) {
      embed.setDescription(this.renderTemplateString(embedTemplate.description, context));
    }
    if (embedTemplate.url) {
      embed.setURL(this.renderTemplateString(embedTemplate.url, context));
    }
    if (embedTemplate.color) {
      embed.setColor(embedTemplate.color);
    }
    if (embedTemplate.thumbnailUrl) {
      embed.setThumbnail(this.renderTemplateString(embedTemplate.thumbnailUrl, context));
    }
    if (embedTemplate.imageUrl) {
      embed.setImage(this.renderTemplateString(embedTemplate.imageUrl, context));
    }
    if (embedTemplate.footer) {
      embed.setFooter({ text: this.renderTemplateString(embedTemplate.footer, context) });
    }
    embed.setTimestamp();

    if (Array.isArray(embedTemplate.fields)) {
      embedTemplate.fields.forEach((f) => {
        if (f.name && f.value) {
          embed.addFields({
            name: this.renderTemplateString(f.name, context),
            value: this.renderTemplateString(f.value, context),
            inline: Boolean(f.inline),
          });
        }
      });
    }

    return embed;
  }

  // -----------------------------------------------------------------
  // 2. YOUTUBE ATOM/RSS FEED PARSER
  // -----------------------------------------------------------------

  /**
   * Parsing XML feed resmi dari channel YouTube
   * Format: https://www.youtube.com/feeds/videos.xml?channel_id=UC...
   */
  parseYouTubeFeed(xmlString) {
    if (!xmlString || typeof xmlString !== 'string') {
      throw new Error('Konten XML feed YouTube kosong.');
    }

    const channelTitleMatch = xmlString.match(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>/i);
    const channelName = channelTitleMatch ? channelTitleMatch[1].trim() : 'YouTube Channel';

    const entries = [];
    const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
    let match;

    while ((match = entryRegex.exec(xmlString)) !== null) {
      const entryContent = match[1];

      const videoIdMatch = entryContent.match(/<yt:videoId>([\s\S]*?)<\/yt:videoId>/i);
      const titleMatch = entryContent.match(/<title>([\s\S]*?)<\/title>/i);
      const linkMatch = entryContent.match(/<link[^>]*href="([^"]*)"/i);
      const publishedMatch = entryContent.match(/<published>([\s\S]*?)<\/published>/i);
      const thumbnailMatch = entryContent.match(/<media:thumbnail[^>]*url="([^"]*)"/i);

      if (videoIdMatch && titleMatch) {
        const videoId = videoIdMatch[1].trim();
        entries.push({
          videoId,
          title: titleMatch[1].trim(),
          link: linkMatch ? linkMatch[1] : `https://www.youtube.com/watch?v=${videoId}`,
          published: publishedMatch ? new Date(publishedMatch[1].trim()) : new Date(),
          thumbnailUrl: thumbnailMatch ? thumbnailMatch[1] : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          channelName,
        });
      }
    }

    return {
      channelName,
      videos: entries,
    };
  }

  // -----------------------------------------------------------------
  // 3. TWITCH STREAM DATA PARSER
  // -----------------------------------------------------------------

  /**
   * Parsing payload status stream langsung dari Twitch
   */
  parseTwitchStreamData(streamPayload = {}) {
    return {
      streamId: streamPayload.id || 'stream_unknown',
      broadcasterName: streamPayload.user_name || streamPayload.userName || 'Streamer',
      gameName: streamPayload.game_name || streamPayload.gameName || 'Just Chatting',
      title: streamPayload.title || 'Live Stream',
      viewerCount: Number(streamPayload.viewer_count || streamPayload.viewerCount) || 0,
      thumbnailUrl: streamPayload.thumbnail_url
        ? streamPayload.thumbnail_url.replace('{width}', '1280').replace('{height}', '720')
        : 'https://static-cdn.jtvnw.net/previews-ttv/live_user_default-1280x720.jpg',
      url: `https://www.twitch.tv/${(streamPayload.user_login || streamPayload.user_name || '').toLowerCase()}`,
      startedAt: streamPayload.started_at ? new Date(streamPayload.started_at) : new Date(),
    };
  }

  // -----------------------------------------------------------------
  // 4. SSRF-GUARDED ENDPOINT MANAGEMENT
  // -----------------------------------------------------------------

  /**
   * Mendaftarkan webhook endpoint baru dengan validasi SSRF
   */
  async registerEndpoint(guildId, {
    name,
    targetUrl,
    secretKey = null,
    provider = 'CUSTOM',
    eventSubscriptions = [],
    embedTemplate = null,
  }) {
    if (!name || !targetUrl) {
      throw new Error('Nama dan Target URL endpoint wajib diisi!');
    }

    const ssrfCheck = await validateSafeUrl(targetUrl);
    if (!ssrfCheck.safe) {
      throw new Error(`Target URL diblokir oleh SSRF Guard: ${ssrfCheck.reason}`);
    }

    return prisma.webhookEndpoint.create({
      data: {
        guildId,
        name: name.trim(),
        targetUrl: targetUrl.trim(),
        secretKey: secretKey?.trim() || null,
        provider: provider.toUpperCase(),
        eventSubscriptions: JSON.stringify(eventSubscriptions || []),
        embedTemplateJson: embedTemplate ? JSON.stringify(embedTemplate) : null,
        active: true,
      },
    });
  }

  /**
   * Mengambil daftar webhook endpoint di server dengan secret tersamarkan (Masked)
   */
  async getEndpoints(guildId) {
    const list = await prisma.webhookEndpoint.findMany({
      where: { guildId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { deliveries: true } },
      },
    });

    return list.map((ep) => ({
      ...ep,
      maskedSecret: ep.secretKey ? webhookDispatcher.maskSecret(ep.secretKey) : null,
      secretKey: undefined, // Lindungi raw secret dari eksposur API
      eventSubscriptions: JSON.parse(ep.eventSubscriptions || '[]'),
      embedTemplate: ep.embedTemplateJson ? JSON.parse(ep.embedTemplateJson) : null,
      deliveriesCount: ep._count.deliveries,
    }));
  }

  /**
   * Menghapus endpoint
   */
  async deleteEndpoint(guildId, endpointId) {
    await prisma.webhookEndpoint.delete({
      where: { id: endpointId },
    });
    return true;
  }

  // -----------------------------------------------------------------
  // 5. HMAC SIGNATURE VERIFICATION & PROVIDER PAYLOAD PARSERS
  // -----------------------------------------------------------------

  /**
   * Verifikasi tanda tangan kriptografis HMAC-SHA256 secara timing-safe
   * @param {string|Buffer|object} rawBody
   * @param {string} signature - Tanda tangan dari header (e.g. "sha256=abcdef..." atau "abcdef...")
   * @param {string} secretKey - Secret key terdaftar
   * @returns {boolean}
   */
  verifyHmacSignature(rawBody, signature, secretKey) {
    if (!signature || !secretKey) return false;

    try {
      const bodyStr = typeof rawBody === 'string'
        ? rawBody
        : (Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : JSON.stringify(rawBody));

      const cleanSig = signature.replace(/^sha256=/i, '').trim();
      const expectedHex = crypto.createHmac('sha256', secretKey).update(bodyStr).digest('hex');

      const sigBuf = Buffer.from(cleanSig, 'hex');
      const expBuf = Buffer.from(expectedHex, 'hex');

      if (sigBuf.length !== expBuf.length) {
        return false;
      }

      return crypto.timingSafeEqual(sigBuf, expBuf);
    } catch (_) {
      return false;
    }
  }

  /**
   * Ekstraksi konteks terstandarisasi dari payload GitHub webhook
   * @param {string} eventType
   * @param {object} body
   */
  parseGitHubPayload(eventType, body = {}) {
    const repoName = body.repository?.full_name || body.repository?.name || 'GitHub Repo';
    const ref = body.ref || '';
    const branch = ref.replace('refs/heads/', '') || body.pull_request?.head?.ref || 'main';

    let commitMsg = 'Perubahan terdeteksi';
    let commitAuthor = body.sender?.login || 'Pengguna GitHub';

    if (body.head_commit) {
      commitMsg = body.head_commit.message || commitMsg;
      commitAuthor = body.head_commit.author?.name || body.head_commit.committer?.name || commitAuthor;
    } else if (Array.isArray(body.commits) && body.commits.length > 0) {
      commitMsg = body.commits[0].message || commitMsg;
      commitAuthor = body.commits[0].author?.name || commitAuthor;
    } else if (body.pull_request) {
      commitMsg = `PR #${body.pull_request.number}: ${body.pull_request.title}`;
      commitAuthor = body.pull_request.user?.login || commitAuthor;
    } else if (body.issue) {
      commitMsg = `Issue #${body.issue.number}: ${body.issue.title}`;
      commitAuthor = body.issue.user?.login || commitAuthor;
    }

    return {
      repoName,
      branch,
      commitMsg,
      commitAuthor,
      prTitle: body.pull_request?.title || '',
      prNumber: body.pull_request?.number || '',
      issueTitle: body.issue?.title || '',
      issueNumber: body.issue?.number || '',
      event: eventType || 'push',
    };
  }

  /**
   * Ekstraksi konteks terstandarisasi dari payload GitLab webhook
   * @param {string} eventType
   * @param {object} body
   */
  parseGitLabPayload(eventType, body = {}) {
    const repoName = body.project?.path_with_namespace || body.project?.name || 'GitLab Project';
    const ref = body.ref || '';
    const branch = ref.replace('refs/heads/', '') || 'main';
    const commitMsg = body.commits?.[0]?.message || body.object_attributes?.title || 'Pembaruan GitLab';
    const commitAuthor = body.user_name || body.user_username || 'GitLab User';

    return {
      repoName,
      branch,
      commitMsg,
      commitAuthor,
      event: eventType || 'push',
    };
  }

  /**
   * Ekstraksi konteks terstandarisasi dari payload Stripe webhook
   * @param {string} eventType
   * @param {object} body
   */
  parseStripePayload(eventType, body = {}) {
    const obj = body.data?.object || {};
    const customerName = obj.customer_name || obj.billing_details?.name || obj.customer_email || 'Pelanggan';
    const amountVal = obj.amount != null ? (obj.amount / 100).toFixed(2) : '0.00';
    const currency = (obj.currency || 'USD').toUpperCase();

    return {
      customerName,
      paymentAmount: amountVal,
      paymentCurrency: currency,
      event: body.type || eventType || 'payment',
    };
  }

  /**
   * Ekstraksi konteks dari webhook generik kustom
   * @param {string} eventType
   * @param {object} body
   */
  parseGenericPayload(eventType, body = {}) {
    return {
      service: body.service || body.source || 'Generic Webhook',
      details: body.details || body.message || body.text || JSON.stringify(body),
      summary: body.summary || body.title || 'Pemberitahuan Webhook',
      event: eventType || 'dispatch',
    };
  }

  /**
   * Render pesan Discord dari webhook menggunakan Universal Message Engine
   * @param {string} guildId
   * @param {string} provider
   * @param {string} eventType
   * @param {object} rawPayload
   */
  async renderWebhookPayload(guildId, provider, eventType, rawPayload = {}) {
    const prov = String(provider || 'CUSTOM').toUpperCase();
    let context = {};
    let templateKey = 'WEBHOOK_CUSTOM_DISPATCH';

    if (prov === 'GITHUB') {
      context = this.parseGitHubPayload(eventType, rawPayload);
      templateKey = 'WEBHOOK_GITHUB_EVENT';
    } else if (prov === 'GITLAB') {
      context = this.parseGitLabPayload(eventType, rawPayload);
      templateKey = 'WEBHOOK_GITLAB_EVENT';
    } else if (prov === 'STRIPE') {
      context = this.parseStripePayload(eventType, rawPayload);
      templateKey = 'WEBHOOK_STRIPE_PAYMENT';
    } else {
      context = this.parseGenericPayload(eventType, rawPayload);
      templateKey = 'WEBHOOK_CUSTOM_DISPATCH';
    }

    const rendered = await messageRenderer.render(templateKey, guildId, context);
    return {
      ...rendered,
      context,
      templateKey,
    };
  }

  /**
   * Memproses inbound webhook yang diterima oleh dashboard bot
   * @param {string} endpointId
   * @param {object} headers
   * @param {object} body
   * @param {import('discord.js').Client} [client=null]
   */
  async processInboundWebhook(endpointId, headers = {}, body = {}, client = null) {
    const endpoint = await prisma.webhookEndpoint.findUnique({
      where: { id: endpointId },
    });

    if (!endpoint || !endpoint.active) {
      throw new Error('Endpoint webhook tidak ditemukan atau sedang nonaktif.');
    }

    // 1. Validasi HMAC jika secretKey terpasang
    if (endpoint.secretKey) {
      const sig = headers['x-hub-signature-256'] ||
                  headers['x-gitlab-token'] ||
                  headers['stripe-signature'] ||
                  headers['x-signature'];

      let isValid = false;
      if (headers['x-gitlab-token']) {
        isValid = headers['x-gitlab-token'] === endpoint.secretKey;
      } else {
        isValid = this.verifyHmacSignature(body, sig, endpoint.secretKey);
      }

      if (!isValid) {
        throw new Error('Verifikasi tanda tangan webhook gagal (Invalid HMAC Signature).');
      }
    }

    // 2. Deteksi Provider & Event
    const eventType = headers['x-github-event'] || headers['x-gitlab-event'] || body.type || 'webhook';
    const provider = endpoint.provider || (headers['x-github-event'] ? 'GITHUB' : 'CUSTOM');

    // 3. Render pesan melalui Universal Message Engine
    const rendered = await this.renderWebhookPayload(endpoint.guildId, provider, eventType, body);

    // 4. Kirim ke channel Discord jika client terhubung
    let deliveredMessageId = null;
    let targetChannelId = null;

    if (client) {
      const parsedSubs = JSON.parse(endpoint.eventSubscriptions || '[]');
      targetChannelId = parsedSubs.find((s) => s.startsWith('channel:'))?.replace('channel:', '') || null;

      if (!targetChannelId && endpoint.targetUrl && /^\d+$/.test(endpoint.targetUrl)) {
        targetChannelId = endpoint.targetUrl;
      }

      if (targetChannelId && client.channels?.cache) {
        const chan = client.channels.cache.get(targetChannelId);
        if (chan && typeof chan.send === 'function') {
          const sent = await chan.send({
            content: rendered.content || undefined,
            embeds: rendered.embeds || [],
            allowedMentions: rendered.allowedMentions || { parse: [] },
          });
          deliveredMessageId = sent?.id || null;
        }
      }
    }

    // 5. Catat riwayat delivery ke basis data
    await prisma.webhookDelivery.create({
      data: {
        endpointId: endpoint.id,
        eventType: String(eventType).slice(0, 50),
        payload: JSON.stringify(body).slice(0, 10000),
        statusCode: 200,
        responseBody: deliveredMessageId ? `Sent to Discord message ${deliveredMessageId}` : 'Rendered successfully',
        success: true,
        retryCount: 0,
      },
    });

    return {
      success: true,
      delivered: Boolean(deliveredMessageId),
      provider,
      eventType,
      channelId: targetChannelId,
      messageId: deliveredMessageId,
      rendered,
    };
  }
}

const integrationHub = new IntegrationHub();

module.exports = {
  integrationHub,
};
