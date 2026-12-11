/**
 * Universal Message & Embed Renderer
 * Layanan terpusat untuk me-render pesan dan embed Discord dinamis per-guild
 * dengan resolusi placeholder aman, validasi Discord API v10, cache LRU, dan versioning.
 */

const { EmbedBuilder } = require('discord.js');
const { prisma } = require('../db/prismaClient');
const SafeLRUCache = require('../safeLRUCache');
const { validateEmbedPayload } = require('../embedValidator');
const placeholderEngine = require('./placeholderEngine');
const { DEFAULT_TEMPLATES, getAllCategories, getTemplatesByCategory } = require('./defaultTemplates');

class MessageRenderer {
  constructor() {
    // Cache LRU untuk menyimpan template aktif per guild (maks 500 entri, TTL 15 menit)
    this.cache = new SafeLRUCache({ maxSize: 500, ttlMs: 15 * 60 * 1000 });
  }

  /**
   * Helper internal untuk cache key
   */
  _getCacheKey(guildId, templateKey) {
    return `${guildId}:${templateKey}`;
  }

  /**
   * Mengambil template efektif untuk guild tertentu (Custom DB -> Fallback ke Default)
   * @param {string} guildId
   * @param {string} templateKey
   * @returns {Promise<Object|null>}
   */
  async getEffectiveTemplate(arg1, arg2) {
    let guildId = arg1;
    let templateKey = arg2;

    if (typeof arg1 === 'string' && typeof arg2 === 'string') {
      if (DEFAULT_TEMPLATES[arg1] || (!DEFAULT_TEMPLATES[arg2] && /^[A-Z0-9_]+$/.test(arg1) && /^\d+$/.test(arg2))) {
        templateKey = arg1;
        guildId = arg2;
      }
    }

    if (!guildId || !templateKey) return null;

    const cacheKey = this._getCacheKey(guildId, templateKey);
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const defaultTpl = DEFAULT_TEMPLATES[templateKey] || null;

    try {
      const customRecord = await prisma.messageTemplate.findUnique({
        where: {
          guildId_templateKey: {
            guildId,
            templateKey,
          },
        },
      });

      if (customRecord) {
        let embed = null;
        if (customRecord.embedJson) {
          try {
            embed = JSON.parse(customRecord.embedJson);
          } catch (_) {
            embed = null;
          }
        }

        let allowedMentions = null;
        if (customRecord.allowedMentionsJson) {
          try {
            allowedMentions = JSON.parse(customRecord.allowedMentionsJson);
          } catch (_) {
            allowedMentions = null;
          }
        }

        const effective = {
          key: customRecord.templateKey,
          category: customRecord.category,
          name: defaultTpl?.name || customRecord.templateKey,
          description: defaultTpl?.description || '',
          content: customRecord.content != null ? customRecord.content : (defaultTpl?.content || ''),
          embed: embed || (customRecord.content ? null : defaultTpl?.embed || null),
          allowedMentions: allowedMentions || defaultTpl?.allowedMentions || { parse: ['users'] },
          enabled: customRecord.enabled,
          isCustom: true,
          updatedAt: customRecord.updatedAt,
        };

        this.cache.set(cacheKey, effective);
        return effective;
      }
    } catch (err) {
      console.warn(`[MessageRenderer] Gagal membaca template custom dari DB (${guildId}/${templateKey}):`, err.message);
    }

    if (defaultTpl) {
      const effectiveDefault = {
        ...defaultTpl,
        enabled: true,
        isCustom: false,
      };
      this.cache.set(cacheKey, effectiveDefault);
      return effectiveDefault;
    }

    return null;
  }

  /**
   * Render pesan dan embed Discord lengkap berdasarkan guild dan templateKey
   * @param {string} guildId
   * @param {string} templateKey
   * @param {Object} [context={}] Data context Discord (user, guild, member, mod, ticket, dll)
   * @param {Object} [overrides={}] Override tambahan (components, files, content, dll)
   * @returns {Promise<{ content?: string, embeds?: EmbedBuilder[], allowedMentions?: Object, components?: any[], files?: any[] }>}
   */
  async render(arg1, arg2, context = {}, overrides = {}) {
    let guildId = arg1;
    let templateKey = arg2;

    if (typeof arg1 === 'string' && typeof arg2 === 'string') {
      if (DEFAULT_TEMPLATES[arg1] || (!DEFAULT_TEMPLATES[arg2] && /^[A-Z0-9_]+$/.test(arg1) && /^\d+$/.test(arg2))) {
        templateKey = arg1;
        guildId = arg2;
      }
    }

    const template = await this.getEffectiveTemplate(guildId, templateKey);

    // Jika template dinonaktifkan secara eksplisit oleh admin server
    if (template && template.enabled === false) {
      return {
        content: overrides.content || '',
        embeds: [],
        components: overrides.components || [],
        files: overrides.files || [],
      };
    }

    const tplData = template || (overrides.content !== undefined || overrides.embed !== undefined
      ? {
          content: overrides.content || '',
          embed: overrides.embed || null,
          allowedMentions: { parse: ['users'] },
        }
      : DEFAULT_TEMPLATES.GENERAL_ERROR);

    const varMap = placeholderEngine.buildVariableMap(context);

    // 1. Render & Sanitasi Content
    let rawContent = overrides.content !== undefined ? overrides.content : (tplData.content || '');
    if (rawContent) {
      rawContent = placeholderEngine.resolve(rawContent, varMap);
    }

    // 2. Render & Validasi Embed
    const rawEmbed = overrides.embed !== undefined ? overrides.embed : tplData.embed;
    const embeds = [];

    if (rawEmbed && typeof rawEmbed === 'object') {
      const resolvedEmbed = placeholderEngine.resolveObject(rawEmbed, varMap);

      // Validasi batas karakter Discord v10
      const validation = validateEmbedPayload(resolvedEmbed);
      if (!validation.valid) {
        console.warn(`[MessageRenderer] Peringatan validasi embed untuk ${templateKey}:`, validation.errors);
      }

      const builder = new EmbedBuilder();

      if (resolvedEmbed.title && typeof resolvedEmbed.title === 'string') {
        builder.setTitle(resolvedEmbed.title.slice(0, 256));
      }
      if (resolvedEmbed.description && typeof resolvedEmbed.description === 'string') {
        builder.setDescription(resolvedEmbed.description.slice(0, 4096));
      }
      if (resolvedEmbed.color) {
        try {
          builder.setColor(resolvedEmbed.color);
        } catch (_) {
          builder.setColor('#5865F2');
        }
      }

      if (resolvedEmbed.thumbnail && typeof resolvedEmbed.thumbnail === 'string') {
        const thumbUrl = resolvedEmbed.thumbnail.trim();
        if (thumbUrl.startsWith('http://') || thumbUrl.startsWith('https://')) {
          builder.setThumbnail(thumbUrl);
        }
      }

      if (resolvedEmbed.image && typeof resolvedEmbed.image === 'string') {
        const imgUrl = resolvedEmbed.image.trim();
        if (imgUrl.startsWith('http://') || imgUrl.startsWith('https://')) {
          builder.setImage(imgUrl);
        }
      }

      if (resolvedEmbed.footer) {
        if (typeof resolvedEmbed.footer === 'string') {
          builder.setFooter({ text: resolvedEmbed.footer.slice(0, 2048) });
        } else if (typeof resolvedEmbed.footer === 'object' && resolvedEmbed.footer.text) {
          builder.setFooter({
            text: String(resolvedEmbed.footer.text).slice(0, 2048),
            iconURL: resolvedEmbed.footer.iconURL || undefined,
          });
        }
      }

      if (resolvedEmbed.author) {
        if (typeof resolvedEmbed.author === 'string') {
          builder.setAuthor({ name: resolvedEmbed.author.slice(0, 256) });
        } else if (typeof resolvedEmbed.author === 'object' && resolvedEmbed.author.name) {
          builder.setAuthor({
            name: String(resolvedEmbed.author.name).slice(0, 256),
            iconURL: resolvedEmbed.author.iconURL || undefined,
            url: resolvedEmbed.author.url || undefined,
          });
        }
      }

      if (resolvedEmbed.timestamp) {
        builder.setTimestamp(typeof resolvedEmbed.timestamp === 'number' || resolvedEmbed.timestamp instanceof Date ? new Date(resolvedEmbed.timestamp) : new Date());
      }

      if (Array.isArray(resolvedEmbed.fields)) {
        const safeFields = resolvedEmbed.fields
          .slice(0, 25)
          .filter((f) => f && f.name && f.value)
          .map((f) => ({
            name: String(f.name).slice(0, 256),
            value: String(f.value).slice(0, 1024),
            inline: Boolean(f.inline),
          }));

        if (safeFields.length > 0) {
          builder.addFields(safeFields);
        }
      }

      // Pastikan embed tidak kosong sebelum dimasukkan
      if (
        builder.data.title ||
        builder.data.description ||
        builder.data.fields?.length > 0 ||
        builder.data.image ||
        builder.data.thumbnail ||
        builder.data.footer
      ) {
        embeds.push(builder);
      }
    }

    // 3. Allowed Mentions
    const allowedMentions = overrides.allowedMentions || tplData.allowedMentions || { parse: ['users'] };

    return {
      content: rawContent || undefined,
      embeds: embeds.length > 0 ? embeds : undefined,
      allowedMentions,
      components: overrides.components || undefined,
      files: overrides.files || undefined,
    };
  }

  /**
   * Preview langsung dari draft input tanpa menyimpan ke database (Live Preview)
   * @param {Object} draftPayload { content, embed, allowedMentions }
   * @param {Object} [context={}]
   * @returns {{ payload: Object, validation: Object }}
   */
  preview(draftPayload = {}, context = {}) {
    const varMap = placeholderEngine.buildVariableMap(context);

    let rawContent = draftPayload.content || '';
    if (rawContent) {
      rawContent = placeholderEngine.resolve(rawContent, varMap);
    }

    let resolvedEmbed = null;
    let validation = { valid: true, errors: [], totalCharacters: 0 };

    if (draftPayload.embed && typeof draftPayload.embed === 'object') {
      resolvedEmbed = placeholderEngine.resolveObject(draftPayload.embed, varMap);
      validation = validateEmbedPayload(resolvedEmbed);
    }

    return {
      payload: {
        content: rawContent,
        embed: resolvedEmbed,
        allowedMentions: draftPayload.allowedMentions || { parse: ['users'] },
      },
      validation,
    };
  }

  /**
   * Simpan atau perbarui custom template untuk server tertentu
   * @param {string} guildId
   * @param {string} templateKey
   * @param {Object} data { content, embed, allowedMentions, enabled, category }
   * @param {string} [authorId]
   * @param {string} [changeNote]
   */
  async saveTemplate(guildId, templateKey, data = {}, authorId = null, changeNote = null) {
    if (!guildId || !templateKey) {
      throw new Error('guildId dan templateKey wajib disertakan.');
    }

    const defaultTpl = DEFAULT_TEMPLATES[templateKey];
    const category = data.category || defaultTpl?.category || 'GENERAL';

    // Validasi embed jika disediakan
    if (data.embed && typeof data.embed === 'object') {
      const validation = validateEmbedPayload(data.embed);
      if (!validation.valid) {
        const err = new Error(`Validasi embed gagal: ${validation.errors.join('; ')}`);
        err.validationErrors = validation.errors;
        throw err;
      }
    }

    // Pastikan Guild ada di database relasional
    await prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId, name: `Guild-${guildId}` },
    });

    const content = data.content !== undefined ? data.content : (defaultTpl?.content || null);
    const embedJson = data.embed ? JSON.stringify(data.embed) : null;
    const allowedMentionsJson = data.allowedMentions ? JSON.stringify(data.allowedMentions) : null;
    const enabled = data.enabled !== undefined ? Boolean(data.enabled) : true;
    const isDraft = Boolean(data.isDraft);

    // Dapatkan record eksisting untuk hitung versioning
    const existing = await prisma.messageTemplate.findUnique({
      where: {
        guildId_templateKey: { guildId, templateKey },
      },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
    });

    const nextVersion = (existing?.versions?.[0]?.versionNumber || 0) + 1;

    // Upsert Template
    const template = await prisma.messageTemplate.upsert({
      where: {
        guildId_templateKey: { guildId, templateKey },
      },
      create: {
        guildId,
        templateKey,
        category,
        enabled,
        content,
        embedJson,
        allowedMentionsJson,
        isDraft,
      },
      update: {
        category,
        enabled,
        content,
        embedJson,
        allowedMentionsJson,
        isDraft,
      },
    });

    // Catat versi jika bukan draft sementara
    if (!isDraft) {
      await prisma.templateVersion.create({
        data: {
          templateId: template.id,
          versionNumber: nextVersion,
          content,
          embedJson,
          allowedMentionsJson,
          authorId,
          changeNote: changeNote || (existing ? `Pembaruan versi ${nextVersion}` : 'Versi awal kustomisasi'),
        },
      });
    }

    // Hapus dari cache agar render berikutnya langsung mengambil versi terbaru
    this.cache.delete(this._getCacheKey(guildId, templateKey));

    return {
      success: true,
      template,
      versionNumber: nextVersion,
    };
  }

  /**
   * Alias untuk saveTemplate
   */
  async saveCustomTemplate(guildId, templateKey, data = {}, options = {}) {
    const authorId = typeof options === 'string' ? options : (options?.authorId || null);
    const changeNote = typeof options === 'object' ? options?.changeNote : null;
    return this.saveTemplate(guildId, templateKey, data, authorId, changeNote);
  }

  /**
   * Reset template kustom server kembali ke default bawaan bot
   * @param {string} guildId
   * @param {string} templateKey
   */
  async resetToDefault(guildId, templateKey) {
    if (!guildId || !templateKey) {
      throw new Error('guildId dan templateKey wajib diisi.');
    }

    await prisma.messageTemplate.deleteMany({
      where: { guildId, templateKey },
    });

    this.cache.delete(this._getCacheKey(guildId, templateKey));

    return {
      success: true,
      message: `Template ${templateKey} berhasil di-reset ke bawaan bot.`,
    };
  }

  /**
   * Dapatkan riwayat versi template untuk audit dan rollback
   * @param {string} guildId
   * @param {string} templateKey
   */
  async getTemplateHistory(guildId, templateKey) {
    const template = await prisma.messageTemplate.findUnique({
      where: {
        guildId_templateKey: { guildId, templateKey },
      },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
        },
      },
    });

    if (!template) return [];
    return template.versions;
  }

  /**
   * Kembalikan (rollback) template ke nomor versi tertentu
   * @param {string} guildId
   * @param {string} templateKey
   * @param {number} targetVersionNumber
   * @param {string} [authorId]
   */
  async rollbackToVersion(guildId, templateKey, targetVersionNumber, authorId = null) {
    const template = await prisma.messageTemplate.findUnique({
      where: {
        guildId_templateKey: { guildId, templateKey },
      },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
        },
      },
    });

    if (!template) {
      throw new Error(`Template ${templateKey} tidak ditemukan di server ini.`);
    }

    const targetVersion = template.versions.find((v) => v.versionNumber === Number(targetVersionNumber));
    if (!targetVersion) {
      throw new Error(`Versi #${targetVersionNumber} tidak ditemukan untuk template ${templateKey}.`);
    }

    const currentLatest = template.versions[0]?.versionNumber || 0;
    const newVersionNumber = currentLatest + 1;

    await prisma.messageTemplate.update({
      where: { id: template.id },
      data: {
        content: targetVersion.content,
        embedJson: targetVersion.embedJson,
        allowedMentionsJson: targetVersion.allowedMentionsJson,
      },
    });

    await prisma.templateVersion.create({
      data: {
        templateId: template.id,
        versionNumber: newVersionNumber,
        content: targetVersion.content,
        embedJson: targetVersion.embedJson,
        allowedMentionsJson: targetVersion.allowedMentionsJson,
        authorId,
        changeNote: `Rollback ke versi #${targetVersionNumber}`,
      },
    });

    this.cache.delete(this._getCacheKey(guildId, templateKey));

    return {
      success: true,
      message: `Berhasil rollback ke versi #${targetVersionNumber}. Versi baru dicatat sebagai #${newVersionNumber}.`,
      versionNumber: newVersionNumber,
    };
  }

  /**
   * Dapatkan seluruh daftar template untuk server (Kombinasi Default + Status Kustomisasi)
   * @param {string} guildId
   */
  async listGuildTemplates(guildId) {
    const customRecords = await prisma.messageTemplate.findMany({
      where: { guildId },
      include: {
        versions: {
          orderBy: { versionNumber: 'desc' },
          take: 1,
        },
      },
    });

    const customMap = new Map();
    customRecords.forEach((r) => customMap.set(r.templateKey, r));

    return Object.values(DEFAULT_TEMPLATES).map((defaultTpl) => {
      const custom = customMap.get(defaultTpl.key);
      return {
        key: defaultTpl.key,
        category: defaultTpl.category,
        name: defaultTpl.name,
        description: defaultTpl.description,
        isCustom: Boolean(custom),
        enabled: custom ? custom.enabled : true,
        currentVersion: custom?.versions?.[0]?.versionNumber || 1,
        updatedAt: custom?.updatedAt || null,
      };
    });
  }

  /**
   * Hapus cache memory untuk guild tertentu atau seluruh cache
   * @param {string} [guildId]
   */
  clearGuildCache(guildId) {
    if (!guildId) {
      this.cache.clear();
      return;
    }
    const prefix = `${guildId}:`;
    if (typeof this.cache.keys === 'function') {
      for (const key of this.cache.keys()) {
        if (key.startsWith(prefix)) {
          this.cache.delete(key);
        }
      }
    } else {
      this.cache.clear();
    }
  }
}

// Singleton Instance
const messageRenderer = new MessageRenderer();

module.exports = {
  MessageRenderer,
  messageRenderer,
};
