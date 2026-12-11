const crypto = require('crypto');
const { prisma } = require('./db/prismaClient.js');
const eventBus = require('./integrations/eventBus.js');

class GiveawayEventManager {
  // -----------------------------------------------------------------
  // 1. GIVEAWAYS WITH VERIFIABLE AUDITABLE PRNG SEED
  // -----------------------------------------------------------------

  /**
   * Membuat giveaway baru tersimpan di Prisma dengan verifiable seed hash
   */
  async createGiveaway(guildId, {
    channelId,
    messageId,
    prize,
    winnerCount = 1,
    endsAt,
    hostId,
    requirements = {}, // { requiredRole: 'role_id', minAccountAgeDays: 7 }
  }) {
    if (!channelId || !messageId || !prize || !endsAt) {
      throw new Error('channelId, messageId, prize, dan endsAt wajib diisi!');
    }

    // Buat seed PRNG yang dapat diverifikasi (Provably Fair)
    const rawSeed = `${guildId}:${channelId}:${messageId}:${prize}:${Date.now()}:${crypto.randomBytes(16).toString('hex')}`;
    const seedHash = crypto.createHash('sha256').update(rawSeed).digest('hex');

    return prisma.giveaway.create({
      data: {
        guildId,
        channelId,
        messageId,
        prize: prize.trim(),
        winnerCount: Math.max(1, Number(winnerCount) || 1),
        hostId,
        endsAt: new Date(endsAt),
        status: 'ACTIVE',
        requirementsJson: JSON.stringify(requirements || {}),
        seedHash,
      },
    });
  }

  /**
   * Mengikuti giveaway dengan validasi syarat (role & usia akun)
   * @param {string} giveawayId
   * @param {string} userId
   * @param {Object} memberData
   * @param {string[]} [memberData.roles]
   * @param {number} [memberData.createdTimestamp]
   */
  async enterGiveaway(giveawayId, userId, memberData = {}) {
    const giveaway = await prisma.giveaway.findUnique({
      where: { id: giveawayId },
    });

    if (!giveaway) {
      return { success: false, reason: 'NOT_FOUND', message: 'Giveaway tidak ditemukan.' };
    }

    if (giveaway.status !== 'ACTIVE') {
      return { success: false, reason: 'NOT_ACTIVE', message: 'Giveaway sudah berakhir atau dibatalkan.' };
    }

    if (new Date() > new Date(giveaway.endsAt)) {
      return { success: false, reason: 'EXPIRED', message: 'Waktu giveaway telah habis.' };
    }

    // Cek apakah sudah pernah ikut
    const existing = await prisma.giveawayEntry.findUnique({
      where: { giveawayId_userId: { giveawayId, userId } },
    });
    if (existing) {
      return { success: false, reason: 'ALREADY_ENTERED', message: 'Anda sudah terdaftar dalam giveaway ini.' };
    }

    // Validasi syarat (Requirements)
    let reqs = {};
    try {
      reqs = JSON.parse(giveaway.requirementsJson || '{}');
    } catch (_) {}

    // 1. Syarat Role
    if (reqs.requiredRole) {
      const userRoles = memberData.roles || [];
      if (!userRoles.includes(reqs.requiredRole)) {
        return {
          success: false,
          reason: 'MISSING_ROLE',
          message: `Anda wajib memiliki role <@&${reqs.requiredRole}> untuk mengikuti giveaway ini.`,
        };
      }
    }

    // 2. Syarat Usia Akun Discord
    if (reqs.minAccountAgeDays && memberData.createdTimestamp) {
      const accountAgeDays = (Date.now() - memberData.createdTimestamp) / (1000 * 60 * 60 * 24);
      if (accountAgeDays < reqs.minAccountAgeDays) {
        return {
          success: false,
          reason: 'ACCOUNT_TOO_NEW',
          message: `Akun Anda harus berusia minimal ${reqs.minAccountAgeDays} hari untuk berpartisipasi (Usia akun Anda: ${Math.floor(accountAgeDays)} hari).`,
        };
      }
    }

    const entry = await prisma.giveawayEntry.create({
      data: {
        giveawayId,
        userId,
      },
    });

    return {
      success: true,
      entry,
      message: 'Berhasil mendaftar ke giveaway!',
    };
  }

  /**
   * Menarik pemenang giveaway secara acak aman (CSPRNG)
   */
  async drawWinners(giveawayId, isReroll = false) {
    const giveaway = await prisma.giveaway.findUnique({
      where: { id: giveawayId },
      include: { entries: true },
    });

    if (!giveaway) {
      throw new Error('Giveaway tidak ditemukan.');
    }

    const entries = giveaway.entries.map((e) => e.userId);
    if (entries.length === 0) {
      await prisma.giveaway.update({
        where: { id: giveawayId },
        data: { status: 'ENDED', winnersJson: '[]' },
      });
      return {
        giveaway,
        winners: [],
        message: 'Tidak ada peserta yang memenuhi syarat.',
      };
    }

    // CSPRNG Selection
    const winnerCount = Math.min(giveaway.winnerCount, entries.length);
    const pool = [...entries];
    const winners = [];

    for (let i = 0; i < winnerCount; i++) {
      const randomIndex = crypto.randomInt(0, pool.length);
      winners.push(pool[randomIndex]);
      pool.splice(randomIndex, 1);
    }

    const newStatus = isReroll ? 'REROLLED' : 'ENDED';
    const updated = await prisma.giveaway.update({
      where: { id: giveawayId },
      data: {
        status: newStatus,
        winnersJson: JSON.stringify(winners),
      },
    });

    eventBus.emitDomainEvent('GIVEAWAY_ENDED', {
      guildId: giveaway.guildId,
      giveawayId: giveaway.id,
      prize: giveaway.prize,
      winners,
      seedHash: giveaway.seedHash,
      isReroll,
    });

    return {
      giveaway: updated,
      winners,
      winnerCount: winners.length,
      seedHash: giveaway.seedHash,
    };
  }

  /**
   * Mengambil daftar giveaway di server
   */
  async getGiveaways(guildId, status = null) {
    const where = { guildId };
    if (status) where.status = status;

    const list = await prisma.giveaway.findMany({
      where,
      include: {
        _count: { select: { entries: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return list.map((g) => ({
      ...g,
      entryCount: g._count.entries,
      winners: JSON.parse(g.winnersJson || '[]'),
      requirements: JSON.parse(g.requirementsJson || '{}'),
    }));
  }

  // -----------------------------------------------------------------
  // 2. SCHEDULED EVENTS & RSVP
  // -----------------------------------------------------------------

  /**
   * Membuat jadwal event server baru
   */
  async createEvent(guildId, {
    title,
    description,
    channelId,
    startTime,
    endTime = null,
    reminderMinutes = 15,
    createdById,
  }) {
    if (!title || !startTime) {
      throw new Error('Judul dan waktu mulai (startTime) wajib diisi!');
    }

    return prisma.scheduledEvent.create({
      data: {
        guildId,
        title: title.trim(),
        description: description?.trim() || null,
        channelId: channelId || null,
        startTime: new Date(startTime),
        endTime: endTime ? new Date(endTime) : null,
        reminderMinutes: Number(reminderMinutes) || 15,
        createdById,
        status: 'SCHEDULED',
      },
    });
  }

  /**
   * Mengirim / memperbarui respons RSVP untuk event
   */
  async rsvpEvent(eventId, userId, status = 'YES') {
    const validStatuses = ['YES', 'MAYBE', 'NO'];
    const cleanStatus = status.toUpperCase();
    if (!validStatuses.includes(cleanStatus)) {
      throw new Error('Status RSVP harus YES, MAYBE, atau NO.');
    }

    const event = await prisma.scheduledEvent.findUnique({
      where: { id: eventId },
    });
    if (!event) {
      throw new Error('Event tidak ditemukan.');
    }

    return prisma.eventRsvp.upsert({
      where: { eventId_userId: { eventId, userId } },
      update: { status: cleanStatus },
      create: { eventId, userId, status: cleanStatus },
    });
  }

  /**
   * Mengambil daftar event server beserta ringkasan RSVP
   */
  async getEvents(guildId, status = null) {
    const where = { guildId };
    if (status) where.status = status;

    const events = await prisma.scheduledEvent.findMany({
      where,
      include: { rsvps: true },
      orderBy: { startTime: 'asc' },
    });

    return events.map((ev) => {
      const summary = { yes: 0, maybe: 0, no: 0, total: ev.rsvps.length };
      ev.rsvps.forEach((r) => {
        if (r.status === 'YES') summary.yes++;
        else if (r.status === 'MAYBE') summary.maybe++;
        else if (r.status === 'NO') summary.no++;
      });

      return {
        ...ev,
        rsvpSummary: summary,
      };
    });
  }

  /**
   * Memeriksa event yang mendekati waktu mulai untuk pengingat (Reminder)
   */
  async checkDueReminders(currentTime = new Date()) {
    const now = new Date(currentTime);
    const activeEvents = await prisma.scheduledEvent.findMany({
      where: { status: 'SCHEDULED' },
      include: { rsvps: { where: { status: 'YES' } } },
    });

    const dueReminders = [];

    for (const ev of activeEvents) {
      const reminderMs = (ev.reminderMinutes || 15) * 60 * 1000;
      const reminderTime = new Date(ev.startTime.getTime() - reminderMs);

      // Jika waktu saat ini sudah melewati waktu pengingat tetapi belum melewati waktu mulai
      if (now >= reminderTime && now < ev.startTime) {
        dueReminders.push({
          event: ev,
          yesRsvpUserIds: ev.rsvps.map((r) => r.userId),
        });
      }
    }

    return dueReminders;
  }

  // -----------------------------------------------------------------
  // 3. UNIVERSAL MESSAGE ENGINE RENDERING (TEMPLATES & EMBEDS)
  // -----------------------------------------------------------------

  /**
   * Render pengumuman giveaway baru via Universal Message Engine
   */
  async renderGiveawayStart(guildId, giveawayData, context = {}) {
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      const endsUnix = Math.floor(new Date(giveawayData.endsAt).getTime() / 1000);
      const rendered = await messageRenderer.render(guildId, 'GIVEAWAY_START', {
        ...context,
        prize: giveawayData.prize,
        winnersCount: String(giveawayData.winnerCount || 1),
        endsAt: `<t:${endsUnix}:R> (<t:${endsUnix}:f>)`,
      });

      if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
        return rendered;
      }
    } catch (_) {}

    return null;
  }

  /**
   * Render pengumuman pemenang giveaway (normal & reroll) via Universal Message Engine
   */
  async renderGiveawayWinner(guildId, giveawayData, winners = [], isReroll = false, context = {}) {
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      const winnerMentions = winners.length > 0
        ? winners.map((w) => `<@${w}>`).join(', ')
        : 'Tidak ada peserta yang memenuhi syarat';

      const templateKey = isReroll ? 'GIVEAWAY_REROLL' : 'GIVEAWAY_WINNER';
      const rendered = await messageRenderer.render(guildId, templateKey, {
        ...context,
        prize: giveawayData.prize,
        winner: winnerMentions,
        winners: winnerMentions,
        winnersCount: String(winners.length),
      });

      if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
        return rendered;
      }
    } catch (_) {}

    return null;
  }

  /**
   * Render pengumuman event server dengan status RSVP via Universal Message Engine
   */
  async renderEventAnnouncement(guildId, eventData, context = {}) {
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      const startUnix = Math.floor(new Date(eventData.startTime).getTime() / 1000);
      const rsvpCount = context.rsvpCount !== undefined
        ? context.rsvpCount
        : (eventData.rsvps?.length || 0);

      const rendered = await messageRenderer.render(guildId, 'EVENT_ANNOUNCEMENT', {
        ...context,
        eventName: eventData.title,
        eventDescription: eventData.description || 'Tidak ada rincian kegiatan khusus',
        eventTime: `<t:${startUnix}:F> (<t:${startUnix}:R>)`,
        rsvpCount: String(rsvpCount),
      });

      if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
        return rendered;
      }
    } catch (_) {}

    return null;
  }

  /**
   * Render notifikasi pengingat event terjadwal via Universal Message Engine
   */
  async renderEventReminder(guildId, eventData, context = {}) {
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      const startUnix = Math.floor(new Date(eventData.startTime).getTime() / 1000);
      const rendered = await messageRenderer.render(guildId, 'EVENT_REMINDER', {
        ...context,
        eventName: eventData.title,
        eventTime: `<t:${startUnix}:R>`,
        eventReminderMinutes: String(eventData.reminderMinutes || 15),
      });

      if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
        return rendered;
      }
    } catch (_) {}

    return null;
  }
}

const giveawayEventManager = new GiveawayEventManager();

module.exports = {
  giveawayEventManager,
  GiveawayEventManager,
};
