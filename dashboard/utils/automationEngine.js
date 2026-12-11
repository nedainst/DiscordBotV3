const { prisma } = require('./db/prismaClient.js');
const eventBus = require('./integrations/eventBus.js');
const { messageRenderer } = require('./messages/messageRenderer.js');

const ALLOWED_TRIGGERS = ['MEMBER_JOIN', 'MEMBER_LEAVE', 'MESSAGE_CREATE', 'ROLE_ADD', 'VOICE_JOIN', 'VOICE_LEAVE'];
const ALLOWED_ACTION_TYPES = ['ADD_ROLE', 'REMOVE_ROLE', 'SEND_MESSAGE', 'SEND_DM', 'LOG_AUDIT', 'DELAY'];
const ALLOWED_OPERATORS = ['equals', 'not_equals', 'contains', 'not_contains', 'startsWith'];

const MAX_ACTIONS_PER_RULE = 10;
const MAX_EXECUTION_DEPTH = 5;

class AutomationEngine {
  /**
   * Memvalidasi struktur payload rule otomasi sebelum disimpan
   */
  validateRulePayload({ name, triggerType, conditions = [], actions = [] }) {
    const errors = [];

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      errors.push('Nama aturan otomasi wajib diisi.');
    } else if (name.length > 100) {
      errors.push('Nama aturan maksimal 100 karakter.');
    }

    if (!ALLOWED_TRIGGERS.includes(triggerType)) {
      errors.push(`Tipe pemicu '${triggerType}' tidak valid. Harus salah satu dari: ${ALLOWED_TRIGGERS.join(', ')}.`);
    }

    if (!Array.isArray(conditions)) {
      errors.push('Conditions harus berupa array.');
    } else {
      for (let i = 0; i < conditions.length; i++) {
        const c = conditions[i];
        if (!c.field || !c.operator) {
          errors.push(`Condition #${i + 1}: Field dan operator wajib ditentukan.`);
        } else if (!ALLOWED_OPERATORS.includes(c.operator)) {
          errors.push(`Condition #${i + 1}: Operator '${c.operator}' tidak didukung.`);
        }
      }
    }

    if (!Array.isArray(actions) || actions.length === 0) {
      errors.push('Minimal harus ada 1 aksi (action) dalam aturan.');
    } else if (actions.length > MAX_ACTIONS_PER_RULE) {
      errors.push(`Jumlah aksi maksimal adalah ${MAX_ACTIONS_PER_RULE} langkah per aturan.`);
    } else {
      for (let i = 0; i < actions.length; i++) {
        const a = actions[i];
        if (!ALLOWED_ACTION_TYPES.includes(a.type)) {
          errors.push(`Aksi #${i + 1}: Tipe aksi '${a.type}' tidak diizinkan. Dilarang menjalankan kode kustom.`);
        }
        if (a.type === 'ADD_ROLE' || a.type === 'REMOVE_ROLE') {
          if (!a.roleId) errors.push(`Aksi #${i + 1}: roleId wajib ditentukan.`);
        }
        if (a.type === 'SEND_MESSAGE' && !a.channelId) {
          errors.push(`Aksi #${i + 1}: channelId tujuan pesan wajib ditentukan.`);
        }
        if (a.type === 'DELAY' && (Number(a.seconds) < 1 || Number(a.seconds) > 60)) {
          errors.push(`Aksi #${i + 1}: Delay harus berada dalam rentang 1 - 60 detik.`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Membuat aturan otomasi baru
   */
  async createRule(guildId, {
    name,
    description = null,
    triggerType,
    conditions = [],
    actions = [],
    maxExecutionsPerDay = 1000,
  }) {
    const val = this.validateRulePayload({ name, triggerType, conditions, actions });
    if (!val.valid) {
      throw new Error(`Validasi aturan gagal: ${val.errors.join(', ')}`);
    }

    return prisma.automationRule.create({
      data: {
        guildId,
        name: name.trim(),
        description: description?.trim() || null,
        triggerType,
        conditionsJson: JSON.stringify(conditions),
        actionsJson: JSON.stringify(actions),
        maxExecutionsPerDay: Math.max(1, Math.min(10000, Number(maxExecutionsPerDay) || 1000)),
        enabled: true,
      },
    });
  }

  /**
   * Mengambil daftar aturan otomasi di server
   */
  async getRules(guildId) {
    const rules = await prisma.automationRule.findMany({
      where: { guildId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { executions: true } },
      },
    });

    return rules.map((r) => ({
      ...r,
      conditions: JSON.parse(r.conditionsJson || '[]'),
      actions: JSON.parse(r.actionsJson || '[]'),
      executionsCount: r._count.executions,
    }));
  }

  /**
   * Menghapus aturan otomasi
   */
  async deleteRule(guildId, ruleId) {
    await prisma.automationRule.delete({
      where: { id: ruleId },
    });
    return true;
  }

  /**
   * Mengaktifkan atau menonaktifkan aturan otomasi
   */
  async toggleRule(guildId, ruleId, enabled) {
    return prisma.automationRule.update({
      where: { id: ruleId },
      data: { enabled: Boolean(enabled) },
    });
  }

  /**
   * Mengevaluasi kondisi deklaratif (IF/AND)
   */
  evaluateCondition(condition, context) {
    const { field, operator, value } = condition;
    const actualRaw = context[field];

    if (actualRaw === undefined || actualRaw === null) {
      return operator === 'equals' ? value === null : false;
    }

    const actual = String(actualRaw).toLowerCase();
    const expected = String(value).toLowerCase();

    switch (operator) {
      case 'equals':
        return actual === expected;
      case 'not_equals':
        return actual !== expected;
      case 'contains':
        return actual.includes(expected);
      case 'not_contains':
        return !actual.includes(expected);
      case 'startsWith':
        return actual.startsWith(expected);
      default:
        return false;
    }
  }

  /**
   * Mengganti placeholder aman seperti {{user}}, {{server}}, {{channel}}
   */
  renderText(text, context) {
    if (!text) return '';
    return text
      .replace(/{{user}}/g, context.userTag || context.userId || 'Pengguna')
      .replace(/{{userId}}/g, context.userId || '')
      .replace(/{{server}}/g, context.guildName || 'Server')
      .replace(/{{channel}}/g, context.channelName || '');
  }

  /**
   * Memproses pemicu event dan mengeksekusi aksi deklaratif
   * @param {string} triggerType
   * @param {Object} eventContext
   * @param {Object} [discordHandlers]
   */
  async handleTrigger(triggerType, eventContext = {}, discordHandlers = {}) {
    // 1. Proteksi Anti-Loop: Abaikan aksi yang dipicu oleh bot
    if (eventContext.isBot) {
      return { triggered: false, reason: 'BOT_TRIGGER_IGNORED' };
    }

    const guildId = eventContext.guildId;
    if (!guildId) return { triggered: false, reason: 'NO_GUILD_ID' };

    // 2. Ambil aturan aktif untuk tipe pemicu ini
    const rules = await prisma.automationRule.findMany({
      where: { guildId, triggerType, enabled: true },
    });

    if (rules.length === 0) {
      return { triggered: false, rulesCount: 0 };
    }

    const executionResults = [];

    for (const rule of rules) {
      const conditions = JSON.parse(rule.conditionsJson || '[]');
      const actions = JSON.parse(rule.actionsJson || '[]');

      // 3. Cek batas kuota eksekusi harian
      if (rule.executionsCountToday >= rule.maxExecutionsPerDay) {
        await prisma.automationExecution.create({
          data: {
            ruleId: rule.id,
            guildId,
            triggerEvent: triggerType,
            actorId: eventContext.userId || null,
            status: 'THROTTLED',
            logsJson: JSON.stringify(['Batas kuota eksekusi harian aturan tercapai.']),
          },
        });
        continue;
      }

      // 4. Evaluasi seluruh kondisi (AND logic)
      let allConditionsMet = true;
      for (const cond of conditions) {
        if (!this.evaluateCondition(cond, eventContext)) {
          allConditionsMet = false;
          break;
        }
      }

      if (!allConditionsMet) {
        continue;
      }

      // 5. Eksekusi rantai aksi secara berurutan
      const logs = [];
      let success = true;

      for (let i = 0; i < actions.length; i++) {
        const action = actions[i];

        try {
          if (action.type === 'ADD_ROLE' && discordHandlers.addRole) {
            await discordHandlers.addRole(eventContext.userId, action.roleId);
            logs.push(`Langkah ${i + 1}: Tambahkan role '${action.roleId}' ke user.`);
          } else if (action.type === 'REMOVE_ROLE' && discordHandlers.removeRole) {
            await discordHandlers.removeRole(eventContext.userId, action.roleId);
            logs.push(`Langkah ${i + 1}: Hapus role '${action.roleId}' dari user.`);
          } else if (action.type === 'SEND_MESSAGE' && discordHandlers.sendMessage) {
            let payload;
            if (action.templateKey) {
              payload = await messageRenderer.render(guildId, action.templateKey, {
                ...eventContext,
                ruleName: rule.name,
                triggerEvent: triggerType,
                summary: action.summary || action.content,
              });
            } else {
              const rendered = this.renderText(action.content, eventContext);
              payload = { content: rendered, embed: action.embed };
            }
            await discordHandlers.sendMessage(action.channelId, payload);
            logs.push(`Langkah ${i + 1}: Kirim pesan ke channel '${action.channelId}'.`);
          } else if (action.type === 'SEND_DM' && discordHandlers.sendDm) {
            let payload;
            if (action.templateKey) {
              payload = await messageRenderer.render(guildId, action.templateKey, {
                ...eventContext,
                ruleName: rule.name,
                triggerEvent: triggerType,
                summary: action.summary || action.content,
              });
            } else {
              const rendered = this.renderText(action.content, eventContext);
              payload = { content: rendered, embed: action.embed };
            }
            await discordHandlers.sendDm(eventContext.userId, payload);
            logs.push(`Langkah ${i + 1}: Kirim pesan pribadi (DM) ke user.`);
          } else if (action.type === 'LOG_AUDIT') {
            const auditPayload = await messageRenderer.render(guildId, 'AUTOMATION_AUDIT_LOG', {
              ...eventContext,
              ruleName: rule.name,
              triggerEvent: triggerType,
              actionCount: actions.length,
            });
            if (discordHandlers.logAudit) {
              await discordHandlers.logAudit(guildId, auditPayload, action.channelId);
            } else if (discordHandlers.sendMessage && action.channelId) {
              await discordHandlers.sendMessage(action.channelId, auditPayload);
            }
            logs.push(`Langkah ${i + 1}: Catat audit log otomasi aturan '${rule.name}'.`);
          } else if (action.type === 'DELAY') {
            const delaySec = Math.min(action.seconds || 1, 10);
            logs.push(`Langkah ${i + 1}: Delay ${delaySec} detik.`);
            await new Promise((r) => setTimeout(r, delaySec * 1000));
          }
        } catch (actErr) {
          success = false;
          logs.push(`Langkah ${i + 1} GAGAL: ${actErr.message}`);
          break;
        }
      }

      // 6. Catat log eksekusi ke database
      await prisma.automationExecution.create({
        data: {
          ruleId: rule.id,
          guildId,
          triggerEvent: triggerType,
          actorId: eventContext.userId || null,
          status: success ? 'SUCCESS' : 'FAILED',
          logsJson: JSON.stringify(logs),
        },
      });

      // Update counter eksekusi
      await prisma.automationRule.update({
        where: { id: rule.id },
        data: { executionsCountToday: { increment: 1 } },
      });

      executionResults.push({
        ruleId: rule.id,
        ruleName: rule.name,
        success,
        logs,
      });

      eventBus.emitDomainEvent('AUTOMATION_EXECUTED', {
        guildId,
        ruleId: rule.id,
        ruleName: rule.name,
        status: success ? 'SUCCESS' : 'FAILED',
      });
    }

    return {
      triggered: true,
      executions: executionResults,
    };
  }

  /**
   * Mengambil riwayat eksekusi aturan
   */
  async getExecutionHistory(guildId, ruleId = null, limit = 20) {
    const where = { guildId };
    if (ruleId) where.ruleId = ruleId;

    const list = await prisma.automationExecution.findMany({
      where,
      orderBy: { executedAt: 'desc' },
      take: Math.min(100, Math.max(1, limit)),
    });

    return list.map((e) => ({
      ...e,
      logs: JSON.parse(e.logsJson || '[]'),
    }));
  }
}

const automationEngine = new AutomationEngine();

module.exports = {
  automationEngine,
};
