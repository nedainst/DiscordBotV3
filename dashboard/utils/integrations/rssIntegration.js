/**
 * RSS & Atom Feed Integration Service
 * Memvalidasi URL pakan (SSRF protection), mengambil data feed dengan batas waktu dan ukuran payload,
 * mem-parsing XML standar (RSS 2.0 & Atom) tanpa dependency rentan,
 * mendeteksi artikel/video baru, dan memancarkan event ke internal EventBus.
 */

const { EmbedBuilder } = require('discord.js');
const { validateSafeUrl } = require('../security/ssrfGuard');
const eventBus = require('./eventBus');

const MAX_FEED_BYTES = 1024 * 1024; // 1 MB
const DEFAULT_TIMEOUT_MS = 6000;    // 6 Detik

class RssIntegration {
  /**
   * Helper ekstraksi tag XML sederhana berbasis Regex aman
   * @private
   */
  _extractTag(xml, tagName) {
    const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
    const match = xml.match(regex);
    if (!match) return '';
    let val = match[1].trim();
    // Hilangkan pembungkus CDATA jika ada
    if (val.startsWith('<![CDATA[') && val.endsWith(']]>')) {
      val = val.substring(9, val.length - 3).trim();
    }
    return val;
  }

  /**
   * Mem-parsing string XML RSS 2.0 atau Atom ke dalam array objek item terstandar
   * @param {string} xmlString
   * @returns {{ feedTitle: string, feedLink: string, items: Array<Object> }}
   */
  parseFeed(xmlString) {
    if (!xmlString || typeof xmlString !== 'string') {
      return { feedTitle: 'Unknown Feed', feedLink: '', items: [] };
    }

    const feedTitle = this._extractTag(xmlString, 'title') || 'RSS Feed';
    let feedLink = this._extractTag(xmlString, 'link');
    // Jika format Atom: <link href="..." />
    if (!feedLink) {
      const atomLinkMatch = xmlString.match(/<link[^>]+href=["']([^"']+)["']/i);
      if (atomLinkMatch) feedLink = atomLinkMatch[1];
    }

    const items = [];

    // 1. Format RSS 2.0 (<item>...</item>)
    const rssItemRegex = /<item>([\s\S]*?)<\/item>/gi;
    let match;
    while ((match = rssItemRegex.exec(xmlString)) !== null) {
      const itemXml = match[1];
      const title = this._extractTag(itemXml, 'title') || 'Untitled';
      const link = this._extractTag(itemXml, 'link') || '';
      const guid = this._extractTag(itemXml, 'guid') || link || title;
      const pubDate = this._extractTag(itemXml, 'pubDate') || this._extractTag(itemXml, 'dc:date') || '';
      const author = this._extractTag(itemXml, 'author') || this._extractTag(itemXml, 'dc:creator') || '';
      const description = this._extractTag(itemXml, 'description')
        .replace(/<[^>]+>/g, '') // Strip HTML tags
        .substring(0, 300);

      items.push({
        guid,
        title,
        link,
        pubDate: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
        author,
        description
      });
    }

    // 2. Format Atom (<entry>...</entry>) jika format RSS kosong
    if (items.length === 0) {
      const atomEntryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
      while ((match = atomEntryRegex.exec(xmlString)) !== null) {
        const entryXml = match[1];
        const title = this._extractTag(entryXml, 'title') || 'Untitled';
        let link = this._extractTag(entryXml, 'link');
        if (!link) {
          const hrefMatch = entryXml.match(/<link[^>]+href=["']([^"']+)["']/i);
          if (hrefMatch) link = hrefMatch[1];
        }
        const guid = this._extractTag(entryXml, 'id') || link || title;
        const pubDate = this._extractTag(entryXml, 'published') || this._extractTag(entryXml, 'updated') || '';
        const author = this._extractTag(entryXml, 'name') || '';
        const description = (this._extractTag(entryXml, 'summary') || this._extractTag(entryXml, 'content'))
          .replace(/<[^>]+>/g, '')
          .substring(0, 300);

        items.push({
          guid,
          title,
          link,
          pubDate: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
          author,
          description
        });
      }
    }

    return {
      feedTitle,
      feedLink,
      items
    };
  }

  /**
   * Mengambil dan mem-parsing isi feed dari URL eksternal dengan proteksi SSRF
   * @param {string} feedUrl
   * @param {Object} [options]
   * @returns {Promise<{ success: boolean, feedTitle?: string, feedLink?: string, items?: Array<Object>, error?: string }>}
   */
  async fetchFeed(feedUrl, options = {}) {
    // 1. Validasi Keamanan SSRF
    const ssrfCheck = await validateSafeUrl(feedUrl, options);
    if (!ssrfCheck.safe) {
      return { success: false, error: `SSRF Blocked: ${ssrfCheck.reason}` };
    }

    try {
      const controller = new AbortController();
      const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      const res = await fetch(feedUrl, {
        headers: {
          'User-Agent': 'DiscordBot-RssReader/2.0 (Compatible; +https://discord.com)'
        },
        signal: controller.signal
      });

      clearTimeout(timer);

      if (!res.ok) {
        return { success: false, error: `HTTP ${res.status}: ${res.statusText}` };
      }

      const text = await res.text();
      if (Buffer.byteLength(text, 'utf8') > MAX_FEED_BYTES) {
        return { success: false, error: 'Ukuran feed melebihi batas 1MB.' };
      }

      const parsed = this.parseFeed(text);
      return {
        success: true,
        feedTitle: parsed.feedTitle,
        feedLink: parsed.feedLink,
        items: parsed.items
      };
    } catch (err) {
      return {
        success: false,
        error: err.name === 'AbortError' ? 'Koneksi feed terlampaui (Timeout)' : err.message
      };
    }
  }

  /**
   * Membuat Discord Embed resmi untuk konten RSS baru
   * @param {string} feedTitle
   * @param {Object} item
   * @returns {EmbedBuilder}
   */
  createDiscordEmbed(feedTitle, item) {
    return new EmbedBuilder()
      .setColor('#FF6600') // Warna khas RSS
      .setAuthor({
        name: `📰 Feed: ${feedTitle}`,
        url: item.link || undefined,
        iconURL: 'https://upload.wikimedia.org/wikipedia/commons/4/46/Generic_Feed_icon.svg'
      })
      .setTitle(item.title)
      .setURL(item.link || 'https://discord.com')
      .setDescription(item.description ? `${item.description}...` : '*Klik link di atas untuk membaca selengkapnya.*')
      .addFields(
        { name: 'Penulis', value: item.author || 'Redaksi', inline: true },
        { name: 'Waktu Publikasi', value: item.pubDate ? `<t:${Math.floor(new Date(item.pubDate).getTime() / 1000)}:R>` : 'Baru saja', inline: true }
      )
      .setTimestamp(new Date(item.pubDate || Date.now()));
  }

  /**
   * Memeriksa item baru pada feed dan memancarkan event jika ada artikel/video baru
   * @param {string} guildId
   * @param {string} feedUrl
   * @param {Set<string>} seenGuids
   * @returns {Promise<Array<Object>>} Daftar item baru
   */
  async checkAndDispatchNewItems(guildId, feedUrl, seenGuids = new Set()) {
    const result = await this.fetchFeed(feedUrl);
    if (!result.success || !result.items) return [];

    const newItems = [];
    for (const item of result.items) {
      if (!seenGuids.has(item.guid)) {
        newItems.push(item);
        seenGuids.add(item.guid);

        // Pancarkan event ke internal EventBus
        eventBus.emitDomainEvent('RSS_FEED', {
          guildId,
          feedTitle: result.feedTitle,
          item,
          title: item.title,
          link: item.link
        });
      }
    }

    return newItems;
  }
}

const rssIntegration = new RssIntegration();
module.exports = rssIntegration;
