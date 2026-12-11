const { prisma } = require('./db/prismaClient.js');
const SafeLRUCache = require('./safeLRUCache.js');
const { messageRenderer } = require('./messages/messageRenderer.js');

// Cooldown tracker per auto-response ID: `${guildId}:${autoResponseId}` -> timestamp
const autoResponseCooldowns = new SafeLRUCache({ maxSize: 1000, ttlMs: 60000 });

// Component spam protection tracker: `${guildId}:${userId}:${action}` -> timestamp
const componentInteractionLimiter = new SafeLRUCache({ maxSize: 2000, ttlMs: 3000 });

class CommunityManager {
  // -----------------------------------------------------------------
  // 1. AUTO-RESPONSE ENGINE
  // -----------------------------------------------------------------

  /**
   * Menambahkan auto-response baru untuk guild
   */
  async createAutoResponse(guildId, {
    triggerPattern,
    isWildcard = false,
    responseText,
    responseEmbedJson = null,
    cooldownSeconds = 5,
  }) {
    if (!triggerPattern || !responseText) {
      throw new Error('triggerPattern dan responseText wajib diisi!');
    }

    return prisma.autoResponse.create({
      data: {
        guildId,
        triggerPattern: triggerPattern.trim().toLowerCase(),
        isWildcard: Boolean(isWildcard),
        responseText: responseText.trim(),
        responseEmbedJson: responseEmbedJson ? JSON.stringify(responseEmbedJson) : null,
        cooldownSeconds: Math.max(1, Math.min(300, Number(cooldownSeconds) || 5)),
        enabled: true,
      },
    });
  }

  /**
   * Mengambil semua daftar auto-response di server
   */
  async getAutoResponses(guildId) {
    return prisma.autoResponse.findMany({
      where: { guildId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Menghapus auto-response berdasarkan ID
   */
  async deleteAutoResponse(guildId, id) {
    const existing = await prisma.autoResponse.findFirst({
      where: { id, guildId },
    });
    if (!existing) {
      throw new Error('Auto-response tidak ditemukan atau tidak memiliki hak akses.');
    }

    await prisma.autoResponse.delete({ where: { id } });
    return true;
  }

  /**
   * Mengaktifkan/menonaktifkan auto-response
   */
  async toggleAutoResponse(guildId, id, enabled) {
    return prisma.autoResponse.update({
      where: { id },
      data: { enabled: Boolean(enabled) },
    });
  }

  /**
   * Mencocokkan pesan masuk dengan rule auto-response aktif
   * @param {string} guildId
   * @param {string} rawContent
   */
  async matchMessage(guildId, rawContent) {
    if (!rawContent || typeof rawContent !== 'string') return null;
    const content = rawContent.trim().toLowerCase();

    const rules = await prisma.autoResponse.findMany({
      where: { guildId, enabled: true },
    });

    for (const rule of rules) {
      const pattern = rule.triggerPattern;
      let isMatch = false;

      if (rule.isWildcard) {
        // Mode wildcard / substring match
        isMatch = content.includes(pattern);
      } else {
        // Mode exact match
        isMatch = content === pattern;
      }

      if (isMatch) {
        // Periksa cooldown
        const cacheKey = `${guildId}:${rule.id}`;
        const lastTriggered = autoResponseCooldowns.get(cacheKey);
        const cooldownMs = rule.cooldownSeconds * 1000;

        if (lastTriggered && Date.now() - lastTriggered < cooldownMs) {
          continue; // Masih dalam masa cooldown, lewati
        }

        autoResponseCooldowns.set(cacheKey, Date.now());
        return {
          id: rule.id,
          trigger: rule.triggerPattern,
          responseText: rule.responseText,
          responseEmbed: rule.responseEmbedJson ? JSON.parse(rule.responseEmbedJson) : null,
        };
      }
    }

    return null;
  }

  /**
   * Render respons otomatis melalui Universal Message Engine (dengan fallback)
   */
  async renderAutoResponse(guildId, matchResult, context = {}) {
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      const rendered = await messageRenderer.render(guildId, 'COMMUNITY_AUTO_RESPONSE', {
        ...context,
        trigger: matchResult.trigger,
        reply: matchResult.responseText,
      });

      if (rendered && (rendered.content || rendered.embeds?.length > 0)) {
        return rendered;
      }
    } catch (_) {}

    return {
      content: matchResult.responseText,
      embeds: matchResult.responseEmbed ? [matchResult.responseEmbed] : [],
    };
  }

  // -----------------------------------------------------------------
  // 2. CUSTOM COMMANDS
  // -----------------------------------------------------------------

  /**
   * Membuat custom command baru (misal: /rules, /sosmed, /panduan)
   */
  async createCustomCommand(guildId, {
    name,
    description = 'Perintah kustom komunitas',
    responseText,
    allowedRoles = [],
  }) {
    if (!name || !responseText) {
      throw new Error('Nama command dan teks respons wajib diisi!');
    }

    const cleanName = name.trim().toLowerCase().replace(/^[\/!]/, '');

    return prisma.customCommand.upsert({
      where: { guildId_name: { guildId, name: cleanName } },
      update: {
        description,
        responseText,
        allowedRolesJson: JSON.stringify(allowedRoles || []),
        enabled: true,
      },
      create: {
        guildId,
        name: cleanName,
        description,
        responseText,
        allowedRolesJson: JSON.stringify(allowedRoles || []),
        enabled: true,
      },
    });
  }

  /**
   * Mengambil daftar custom command server
   */
  async getCustomCommands(guildId) {
    const commands = await prisma.customCommand.findMany({
      where: { guildId },
      orderBy: { name: 'asc' },
    });

    return commands.map((c) => ({
      ...c,
      allowedRoles: JSON.parse(c.allowedRolesJson || '[]'),
    }));
  }

  /**
   * Menghapus custom command
   */
  async deleteCustomCommand(guildId, name) {
    const cleanName = name.trim().toLowerCase().replace(/^[\/!]/, '');
    await prisma.customCommand.delete({
      where: { guildId_name: { guildId, name: cleanName } },
    });
    return true;
  }

  /**
   * Mengeksekusi custom command dengan verifikasi role member
   */
  async executeCustomCommand(guildId, name, memberRoles = []) {
    const cleanName = name.trim().toLowerCase().replace(/^[\/!]/, '');
    const cmd = await prisma.customCommand.findUnique({
      where: { guildId_name: { guildId, name: cleanName } },
    });

    if (!cmd || !cmd.enabled) {
      return { success: false, error: 'Command tidak ditemukan atau dinonaktifkan.' };
    }

    const allowedRoles = JSON.parse(cmd.allowedRolesJson || '[]');
    if (allowedRoles.length > 0) {
      const hasPermission = memberRoles.some((r) => allowedRoles.includes(r));
      if (!hasPermission) {
        return { success: false, error: 'Anda tidak memiliki role yang diizinkan untuk perintah ini.' };
      }
    }

    return {
      success: true,
      name: cmd.name,
      responseText: cmd.responseText,
    };
  }

  // -----------------------------------------------------------------
  // 3. FAQ INTERAKTIF
  // -----------------------------------------------------------------

  /**
   * Menambahkan entri FAQ baru
   */
  async createFaq(guildId, { question, answer, category = 'Umum', sortOrder = 0 }) {
    if (!question || !answer) {
      throw new Error('Pertanyaan dan jawaban FAQ wajib diisi!');
    }

    return prisma.faqItem.create({
      data: {
        guildId,
        question: question.trim(),
        answer: answer.trim(),
        category: category.trim() || 'Umum',
        sortOrder: Number(sortOrder) || 0,
      },
    });
  }

  /**
   * Mengambil daftar FAQ berdasarkan kategori
   */
  async getFaqs(guildId, category = null) {
    const where = { guildId };
    if (category) where.category = category;

    return prisma.faqItem.findMany({
      where,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  /**
   * Menghapus item FAQ
   */
  async deleteFaq(guildId, id) {
    await prisma.faqItem.delete({
      where: { id },
    });
    return true;
  }

  /**
   * Pencarian FAQ tertimbang berdasarkan kata kunci & relevansi deterministik
   * @param {string} guildId
   * @param {string} query
   */
  async searchFaq(guildId, query) {
    const all = await this.getFaqs(guildId);
    if (!query || typeof query !== 'string') return all;

    const q = query.trim().toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);

    const scored = all.map((item) => {
      let score = 0;
      const questionLower = (item.question || '').toLowerCase();
      const answerLower = (item.answer || '').toLowerCase();
      const categoryLower = (item.category || '').toLowerCase();

      // Exact match
      if (questionLower === q) score += 100;
      else if (questionLower.startsWith(q)) score += 50;
      else if (questionLower.includes(q)) score += 30;

      // Category match
      if (categoryLower === q) score += 25;
      else if (categoryLower.includes(q)) score += 15;

      // Token matches
      for (const t of tokens) {
        if (questionLower.includes(t)) score += 15;
        if (answerLower.includes(t)) score += 8;
        if (categoryLower.includes(t)) score += 5;
      }

      return { ...item, score };
    });

    return scored
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);
  }

  /**
   * Render satu jawaban FAQ menggunakan Universal Message Engine
   * @param {string} guildId
   * @param {object} faqItem
   */
  async renderFaqAnswer(guildId, faqItem) {
    if (!faqItem) return null;
    return await messageRenderer.render('COMMUNITY_FAQ_ANSWER', guildId, {
      faqQuestion: faqItem.question,
      faqAnswer: faqItem.answer,
      faqCategory: faqItem.category || 'Umum',
    });
  }

  /**
   * Render ringkasan hasil pencarian FAQ menggunakan Universal Message Engine
   * @param {string} guildId
   * @param {string} query
   * @param {Array<object>} matches
   */
  async renderFaqSearchResults(guildId, query, matches = []) {
    const listText = matches.slice(0, 5).map((m, idx) => {
      const shortAns = m.answer.length > 140 ? `${m.answer.slice(0, 137)}...` : m.answer;
      return `**${idx + 1}. ${m.question}** [_${m.category}_]\n> ${shortAns}`;
    }).join('\n\n') || 'Tidak ada topik yang cocok.';

    return await messageRenderer.render('COMMUNITY_FAQ_SEARCH_RESULTS', guildId, {
      faqMatchesCount: matches.length,
      faqList: listText,
      query: query || '',
    });
  }

  // -----------------------------------------------------------------
  // 4. RATE LIMITER INTERAKSI KOMUNITAS (ANTI-SPAM)
  // -----------------------------------------------------------------

  /**
   * Memeriksa apakah user sedang spamming tombol/menu
   * @param {string} guildId
   * @param {string} userId
   * @param {string} action
   * @param {number} cooldownMs
   * @returns {boolean} true jika diizinkan, false jika di-throttle (spam)
   */
  checkRateLimit(guildId, userId, action = 'interaction', cooldownMs = 1500) {
    const key = `${guildId}:${userId}:${action}`;
    const last = componentInteractionLimiter.get(key);
    if (last && Date.now() - last < cooldownMs) {
      return false; // Spam terdeteksi
    }
    componentInteractionLimiter.set(key, Date.now());
    return true;
  }
}

const communityManager = new CommunityManager();

module.exports = {
  communityManager,
  CommunityManager,
};
