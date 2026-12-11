const fs = require('fs');
const path = require('path');
const { PermissionFlagsBits } = require('discord.js');
const { prisma } = require('./db/prismaClient.js');
const eventBus = require('./integrations/eventBus.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const TICKETS_FILE = path.join(DATA_DIR, 'tickets.json');
const TICKETS_BAK = path.join(DATA_DIR, 'tickets.json.bak');

let ticketsCache = null;

function loadTickets() {
  if (ticketsCache !== null) return ticketsCache;
  try {
    if (!fs.existsSync(TICKETS_FILE)) {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(TICKETS_FILE, JSON.stringify({ counter: {}, list: {} }, null, 2), 'utf-8');
      ticketsCache = { counter: {}, list: {} };
    } else {
      const raw = fs.readFileSync(TICKETS_FILE, 'utf-8');
      if (!raw.trim() && fs.existsSync(TICKETS_BAK)) {
        ticketsCache = JSON.parse(fs.readFileSync(TICKETS_BAK, 'utf-8') || '{"counter":{},"list":{}}');
      } else {
        ticketsCache = JSON.parse(raw || '{"counter":{},"list":{}}');
      }
      if (!ticketsCache.counter) ticketsCache.counter = {};
      if (!ticketsCache.list) ticketsCache.list = {};
    }
  } catch (err) {
    console.error('[TICKET STORAGE ERROR]', err);
    if (fs.existsSync(TICKETS_BAK)) {
      try {
        ticketsCache = JSON.parse(fs.readFileSync(TICKETS_BAK, 'utf-8') || '{"counter":{},"list":{}}');
      } catch (_) {
        ticketsCache = { counter: {}, list: {} };
      }
    } else {
      ticketsCache = { counter: {}, list: {} };
    }
  }
  return ticketsCache;
}

let ticketSaveTimeout = null;

function scheduleSaveTickets() {
  if (ticketSaveTimeout) clearTimeout(ticketSaveTimeout);
  ticketSaveTimeout = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
      }
      const dataStr = JSON.stringify(ticketsCache || { counter: {}, list: {} }, null, 2);
      await fs.promises.writeFile(TICKETS_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(TICKETS_BAK, dataStr, 'utf-8').catch(() => {});
    } catch (err) {
      console.error('[ASYNC SAVE TICKETS ERROR]', err);
    }
  }, 150);
}

function saveTickets() {
  scheduleSaveTickets();
}

function flushTicketsSync() {
  if (ticketSaveTimeout) {
    clearTimeout(ticketSaveTimeout);
    ticketSaveTimeout = null;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const dataStr = JSON.stringify(ticketsCache || { counter: {}, list: {} }, null, 2);
    fs.writeFileSync(TICKETS_FILE, dataStr, 'utf-8');
    fs.writeFileSync(TICKETS_BAK, dataStr, 'utf-8');
  } catch (err) {
    console.error('[FLUSH TICKETS ERROR]', err);
  }
}

function getNextTicketNumber(guildId) {
  const data = loadTickets();
  const current = data.counter[guildId] || 0;
  const next = current + 1;
  data.counter[guildId] = next;
  saveTickets();
  return String(next).padStart(4, '0');
}

function createTicket(channelId, ticketData) {
  const data = loadTickets();
  data.list[channelId] = {
    ...ticketData,
    channelId,
    createdAt: Date.now(),
    status: 'open',
    claimedBy: null,
    participants: [],
  };
  saveTickets();
  return data.list[channelId];
}

function getTicket(channelId) {
  const data = loadTickets();
  return data.list[channelId] || null;
}

function isTicketChannel(channelId) {
  const ticket = getTicket(channelId);
  return Boolean(ticket);
}

function updateTicket(channelId, updates) {
  const data = loadTickets();
  if (!data.list[channelId]) return null;
  data.list[channelId] = { ...data.list[channelId], ...updates };
  saveTickets();
  return data.list[channelId];
}

function deleteTicket(channelId) {
  const data = loadTickets();
  if (data.list[channelId]) {
    delete data.list[channelId];
    saveTickets();
  }
}

function getTicketsByGuild(guildId) {
  const data = loadTickets();
  return Object.values(data.list).filter(t => t.guildId === guildId);
}

/**
 * Klaim tiket oleh staff
 */
async function claimTicket(channelId, staffUser) {
  const ticket = getTicket(channelId);
  if (!ticket) {
    return { success: false, error: 'Data tiket tidak ditemukan.' };
  }

  if (ticket.status === 'closed') {
    return { success: false, error: 'Tidak dapat mengklaim tiket yang sudah ditutup.' };
  }

  if (ticket.userId && ticket.userId === staffUser.id) {
    return { success: false, error: 'Anda tidak dapat mengklaim tiket milik Anda sendiri.' };
  }

  if (ticket.claimedBy) {
    return { success: false, error: `Tiket ini sudah diklaim oleh <@${ticket.claimedBy}>.` };
  }

  const updated = updateTicket(channelId, {
    claimedBy: staffUser.id,
    claimedAt: Date.now(),
    status: 'in_progress',
  });

  try {
    await prisma.ticket.updateMany({
      where: { channelId },
      data: { claimedById: staffUser.id },
    });

    const dbTicket = await prisma.ticket.findUnique({
      where: { channelId },
    });

    if (dbTicket) {
      await prisma.ticketEvent.create({
        data: {
          ticketId: dbTicket.id,
          action: 'CLAIMED',
          actorId: staffUser.id,
          details: `Tiket diklaim oleh ${staffUser.tag || staffUser.username}`,
        },
      });
    }
  } catch (err) {
    console.warn('[CLAIM TICKET DB WARN]', err.message);
  }

  try {
    eventBus.emitDomainEvent('TICKET_CLAIMED', {
      guildId: ticket.guildId,
      channelId,
      ticketNumber: ticket.ticketNumber,
      claimedBy: staffUser.id,
      claimedByTag: staffUser.tag || staffUser.username,
    });
  } catch (_) {}

  return { success: true, ticket: updated };
}

/**
 * Lepas klaim tiket
 */
async function unclaimTicket(channelId, staffUser, isForceAdmin = false) {
  const ticket = getTicket(channelId);
  if (!ticket) {
    return { success: false, error: 'Data tiket tidak ditemukan.' };
  }

  if (!ticket.claimedBy) {
    return { success: false, error: 'Tiket ini belum diklaim oleh siapa pun.' };
  }

  if (ticket.claimedBy !== staffUser.id && !isForceAdmin) {
    return {
      success: false,
      error: 'Hanya staf yang mengklaim tiket ini atau Administrator yang dapat melepas klaim.',
    };
  }

  const previousClaimant = ticket.claimedBy;
  const updated = updateTicket(channelId, {
    claimedBy: null,
    claimedAt: null,
    status: 'open',
  });

  try {
    await prisma.ticket.updateMany({
      where: { channelId },
      data: { claimedById: null },
    });

    const dbTicket = await prisma.ticket.findUnique({
      where: { channelId },
    });

    if (dbTicket) {
      await prisma.ticketEvent.create({
        data: {
          ticketId: dbTicket.id,
          action: 'UNCLAIMED',
          actorId: staffUser.id,
          details: `Klaim dilepas oleh ${staffUser.tag || staffUser.username} (sebelumnya diklaim oleh ${previousClaimant})`,
        },
      });
    }
  } catch (err) {
    console.warn('[UNCLAIM TICKET DB WARN]', err.message);
  }

  try {
    eventBus.emitDomainEvent('TICKET_UNCLAIMED', {
      guildId: ticket.guildId,
      channelId,
      ticketNumber: ticket.ticketNumber,
      unclaimedBy: staffUser.id,
      previousClaimant,
    });
  } catch (_) {}

  return { success: true, ticket: updated };
}

/**
 * Tambah partisipan ke saluran tiket privat
 */
async function addParticipant(channel, targetUser, actorUser) {
  const ticket = getTicket(channel.id);
  if (!ticket) {
    return { success: false, error: 'Saluran ini bukan saluran tiket yang terdaftar.' };
  }

  try {
    if (typeof channel.permissionOverwrites?.edit === 'function') {
      await channel.permissionOverwrites.edit(targetUser.id, {
        [PermissionFlagsBits.ViewChannel]: true,
        [PermissionFlagsBits.SendMessages]: true,
        [PermissionFlagsBits.ReadMessageHistory]: true,
        [PermissionFlagsBits.AttachFiles]: true,
        [PermissionFlagsBits.EmbedLinks]: true,
      });
    }

    const participants = ticket.participants || [];
    if (!participants.includes(targetUser.id)) {
      participants.push(targetUser.id);
      updateTicket(channel.id, { participants });
    }

    try {
      const dbTicket = await prisma.ticket.findUnique({
        where: { channelId: channel.id },
      });
      if (dbTicket) {
        await prisma.ticketEvent.create({
          data: {
            ticketId: dbTicket.id,
            action: 'PARTICIPANT_ADDED',
            actorId: actorUser.id,
            details: `Menambahkan ${targetUser.tag || targetUser.username} (${targetUser.id}) ke tiket`,
          },
        });
      }
    } catch (_) {}

    try {
      eventBus.emitDomainEvent('TICKET_PARTICIPANT_ADDED', {
        guildId: ticket.guildId,
        channelId: channel.id,
        targetUserId: targetUser.id,
        actorId: actorUser.id,
      });
    } catch (_) {}

    return { success: true, targetUser };
  } catch (err) {
    console.error('[ADD PARTICIPANT ERROR]', err);
    return { success: false, error: `Gagal menambahkan partisipan: ${err.message}` };
  }
}

/**
 * Hapus partisipan dari saluran tiket privat
 */
async function removeParticipant(channel, targetUser, actorUser) {
  const ticket = getTicket(channel.id);
  if (!ticket) {
    return { success: false, error: 'Saluran ini bukan saluran tiket yang terdaftar.' };
  }

  if (ticket.userId === targetUser.id) {
    return { success: false, error: 'Tidak dapat mengeluarkan pembuat tiket dari salurannya sendiri.' };
  }

  if (targetUser.id === channel.client?.user?.id) {
    return { success: false, error: 'Tidak dapat mengeluarkan bot dari saluran tiket.' };
  }

  try {
    if (typeof channel.permissionOverwrites?.delete === 'function') {
      await channel.permissionOverwrites.delete(targetUser.id).catch(async () => {
        if (typeof channel.permissionOverwrites?.edit === 'function') {
          await channel.permissionOverwrites.edit(targetUser.id, {
            [PermissionFlagsBits.ViewChannel]: false,
          });
        }
      });
    }

    const participants = (ticket.participants || []).filter((id) => id !== targetUser.id);
    updateTicket(channel.id, { participants });

    try {
      const dbTicket = await prisma.ticket.findUnique({
        where: { channelId: channel.id },
      });
      if (dbTicket) {
        await prisma.ticketEvent.create({
          data: {
            ticketId: dbTicket.id,
            action: 'PARTICIPANT_REMOVED',
            actorId: actorUser.id,
            details: `Mengeluarkan ${targetUser.tag || targetUser.username} (${targetUser.id}) dari tiket`,
          },
        });
      }
    } catch (_) {}

    try {
      eventBus.emitDomainEvent('TICKET_PARTICIPANT_REMOVED', {
        guildId: ticket.guildId,
        channelId: channel.id,
        targetUserId: targetUser.id,
        actorId: actorUser.id,
      });
    } catch (_) {}

    return { success: true, targetUser };
  } catch (err) {
    console.error('[REMOVE PARTICIPANT ERROR]', err);
    return { success: false, error: `Gagal mengeluarkan partisipan: ${err.message}` };
  }
}

/**
 * Tutup tiket bantuan
 */
async function closeTicket(channel, actorUser, reason = null) {
  const ticket = getTicket(channel.id);
  if (!ticket) {
    return { success: false, error: 'Saluran ini bukan saluran tiket yang terdaftar.' };
  }

  if (ticket.status === 'closed') {
    return { success: false, error: 'Tiket ini sudah ditutup sebelumnya.' };
  }

  let transcriptResult = null;
  try {
    const { generateHtmlTranscript } = require('./ticketTranscriptGenerator.js');
    transcriptResult = await generateHtmlTranscript(channel, ticket);
  } catch (err) {
    console.warn('[CLOSE TICKET TRANSCRIPT WARN]', err.message);
  }

  const closedTime = Date.now();
  const updated = updateTicket(channel.id, {
    status: 'closed',
    closedBy: actorUser.id,
    closedAt: closedTime,
    closedReason: reason || 'Ditutup oleh staff',
    transcriptUrl: transcriptResult?.webUrl || null,
  });

  // Kunci izin kirim pesan pembuat tiket
  try {
    if (ticket.userId && typeof channel.permissionOverwrites?.edit === 'function') {
      await channel.permissionOverwrites.edit(ticket.userId, {
        [PermissionFlagsBits.SendMessages]: false,
        [PermissionFlagsBits.ViewChannel]: true,
      });
    }
  } catch (e) {
    console.warn('[TICKET CLOSE PERM WARN]', e.message);
  }

  try {
    await prisma.ticket.updateMany({
      where: { channelId: channel.id },
      data: {
        status: 'CLOSED',
        closedAt: new Date(closedTime),
        transcriptUrl: transcriptResult?.webUrl || null,
      },
    });

    const dbTicket = await prisma.ticket.findUnique({
      where: { channelId: channel.id },
    });

    if (dbTicket) {
      await prisma.ticketEvent.create({
        data: {
          ticketId: dbTicket.id,
          action: 'CLOSED',
          actorId: actorUser.id,
          details: reason || `Tiket ditutup oleh ${actorUser.tag || actorUser.username}`,
        },
      });
    }
  } catch (err) {
    console.warn('[CLOSE TICKET DB WARN]', err.message);
  }

  try {
    eventBus.emitDomainEvent('TICKET_CLOSED', {
      guildId: ticket.guildId,
      channelId: channel.id,
      ticketNumber: ticket.ticketNumber,
      category: ticket.category,
      closedBy: actorUser.id,
      closedByTag: actorUser.tag || actorUser.username,
      reason,
      transcriptUrl: transcriptResult?.webUrl || null,
    });
  } catch (_) {}

  return { success: true, ticket: updated, transcriptResult };
}

/**
 * Buka kembali tiket yang telah ditutup
 */
async function reopenTicket(channel, actorUser) {
  const ticket = getTicket(channel.id);
  if (!ticket) {
    return { success: false, error: 'Saluran ini bukan saluran tiket yang terdaftar.' };
  }

  if (ticket.status !== 'closed') {
    return { success: false, error: 'Tiket ini sedang aktif dan belum ditutup.' };
  }

  // Pulihkan izin kirim pesan pembuat tiket
  try {
    if (ticket.userId && typeof channel.permissionOverwrites?.edit === 'function') {
      await channel.permissionOverwrites.edit(ticket.userId, {
        [PermissionFlagsBits.SendMessages]: true,
        [PermissionFlagsBits.ViewChannel]: true,
      });
    }
  } catch (e) {
    console.warn('[TICKET REOPEN PERM WARN]', e.message);
  }

  const updated = updateTicket(channel.id, {
    status: 'open',
    reopenedBy: actorUser.id,
    reopenedAt: Date.now(),
  });

  try {
    await prisma.ticket.updateMany({
      where: { channelId: channel.id },
      data: {
        status: 'OPEN',
        closedAt: null,
      },
    });

    const dbTicket = await prisma.ticket.findUnique({
      where: { channelId: channel.id },
    });

    if (dbTicket) {
      await prisma.ticketEvent.create({
        data: {
          ticketId: dbTicket.id,
          action: 'REOPENED',
          actorId: actorUser.id,
          details: `Tiket dibuka kembali oleh ${actorUser.tag || actorUser.username}`,
        },
      });
    }
  } catch (err) {
    console.warn('[REOPEN TICKET DB WARN]', err.message);
  }

  try {
    eventBus.emitDomainEvent('TICKET_REOPENED', {
      guildId: ticket.guildId,
      channelId: channel.id,
      ticketNumber: ticket.ticketNumber,
      reopenedBy: actorUser.id,
      reopenedByTag: actorUser.tag || actorUser.username,
    });
  } catch (_) {}

  return { success: true, ticket: updated };
}

/**
 * Simpan penilaian kepuasan CSAT
 */
async function submitCsatRating(channelId, user, rating, feedback = '') {
  const ticket = getTicket(channelId);
  if (!ticket) {
    return { success: false, error: 'Data tiket tidak ditemukan.' };
  }

  if (ticket.userId && ticket.userId !== user.id) {
    return { success: false, error: 'Hanya pembuat tiket yang berhak mengisi evaluasi kepuasan.' };
  }

  const numRating = Math.max(1, Math.min(5, parseInt(rating, 10) || 5));

  updateTicket(channelId, {
    rating: numRating,
    ratingFeedback: feedback || 'Tanpa ulasan tertulis',
  });

  try {
    await prisma.ticket.updateMany({
      where: { channelId },
      data: {
        rating: numRating,
        ratingFeedback: feedback || 'Tanpa ulasan tertulis',
      },
    });

    const dbTicket = await prisma.ticket.findUnique({
      where: { channelId },
    });

    if (dbTicket) {
      await prisma.ticketEvent.create({
        data: {
          ticketId: dbTicket.id,
          action: 'RATED',
          actorId: user.id,
          details: `Penilaian: ${numRating}/5 Bintang - "${feedback || 'Tanpa ulasan'}"`,
        },
      });
    }
  } catch (err) {
    console.warn('[CSAT RATING DB WARN]', err.message);
  }

  try {
    eventBus.emitDomainEvent('TICKET_RATED', {
      guildId: ticket.guildId,
      channelId,
      rating: numRating,
      feedback,
      userId: user.id,
    });
  } catch (_) {}

  return { success: true, rating: numRating, feedback };
}

/**
 * Mengambil ringkasan statistik tiket server
 */
async function getTicketStats(guildId) {
  try {
    const [total, open, closed, claimed, rated] = await Promise.all([
      prisma.ticket.count({ where: { guildId } }).catch(() => 0),
      prisma.ticket.count({ where: { guildId, status: 'OPEN' } }).catch(() => 0),
      prisma.ticket.count({ where: { guildId, status: 'CLOSED' } }).catch(() => 0),
      prisma.ticket.count({ where: { guildId, claimedById: { not: null } } }).catch(() => 0),
      prisma.ticket.findMany({
        where: { guildId, rating: { not: null } },
        select: { rating: true },
      }).catch(() => []),
    ]);

    let avgRating = 0;
    if (rated.length > 0) {
      const sum = rated.reduce((acc, curr) => acc + (curr.rating || 0), 0);
      avgRating = Number((sum / rated.length).toFixed(1));
    }

    return {
      totalTickets: total,
      openTickets: open,
      closedTickets: closed,
      claimedTickets: claimed,
      ratedCount: rated.length,
      avgRating,
      claimRatePercent: total > 0 ? Math.round((claimed / total) * 100) : 0,
    };
  } catch (err) {
    console.error('[GET TICKET STATS ERROR]', err);
    return {
      totalTickets: 0,
      openTickets: 0,
      closedTickets: 0,
      claimedTickets: 0,
      ratedCount: 0,
      avgRating: 0,
      claimRatePercent: 0,
    };
  }
}

/**
 * Retensi Data: Bersihkan rekaman tiket lama yang sudah ditutup melebihi retensi hari
 */
async function cleanupOldTickets(guildId, retentionDays = 30) {
  const thresholdDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

  try {
    const oldClosedTickets = await prisma.ticket.findMany({
      where: {
        guildId,
        status: 'CLOSED',
        closedAt: { lte: thresholdDate },
      },
      select: { id: true, channelId: true },
    });

    let cleanedCount = 0;
    for (const t of oldClosedTickets) {
      deleteTicket(t.channelId);
      cleanedCount++;
    }

    return {
      success: true,
      cleanedCount,
      retentionDays,
      thresholdDate,
    };
  } catch (err) {
    console.error('[CLEANUP OLD TICKETS ERROR]', err);
    return {
      success: false,
      error: err.message,
      cleanedCount: 0,
    };
  }
}

/**
 * Render notifikasi penutupan tiket via Universal Message Engine
 */
async function renderTicketClose(guildId, ticketData, closedBy, reason, context = {}) {
  try {
    const { messageRenderer } = require('./messages/messageRenderer.js');
    const rendered = await messageRenderer.render(guildId, 'TICKET_CLOSE_MSG', {
      ...context,
      user: ticketData.userId ? `<@${ticketData.userId}>` : null,
      closedBy: closedBy ? (closedBy.id ? `<@${closedBy.id}>` : closedBy) : 'Staf Server',
      reason: reason || 'Selesai ditangani',
      ticketId: ticketData.ticketNumber || ticketData.id,
      ticketCategory: ticketData.category || ticketData.catLabel || 'Bantuan',
    });

    if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
      return rendered;
    }
  } catch (_) {}

  return null;
}

/**
 * Render notifikasi log transkrip tiket via Universal Message Engine
 */
async function renderTicketTranscript(guildId, ticketData, transcriptResult, context = {}) {
  try {
    const { messageRenderer } = require('./messages/messageRenderer.js');
    const rendered = await messageRenderer.render(guildId, 'TICKET_TRANSCRIPT_MSG', {
      ...context,
      user: ticketData.userId ? `<@${ticketData.userId}>` : null,
      closedBy: context.closedBy ? (context.closedBy.id ? `<@${context.closedBy.id}>` : context.closedBy) : 'Staf Server',
      ticketId: ticketData.ticketNumber || ticketData.id,
      ticketCategory: ticketData.category || ticketData.catLabel || 'Bantuan',
      transcriptUrl: transcriptResult?.webUrl || 'Arsip Internal Tersimpan',
    });

    if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
      return rendered;
    }
  } catch (_) {}

  return null;
}

/**
 * Render survei kepuasan pelanggan (CSAT) via Universal Message Engine
 */
async function renderTicketCsat(guildId, ticketData, context = {}) {
  try {
    const { messageRenderer } = require('./messages/messageRenderer.js');
    const rendered = await messageRenderer.render(guildId, 'TICKET_CSAT_SURVEY', {
      ...context,
      user: ticketData.userId ? `<@${ticketData.userId}>` : null,
      ticketId: ticketData.ticketNumber || ticketData.id,
      ticketCategory: ticketData.category || ticketData.catLabel || 'Bantuan',
    });

    if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
      return rendered;
    }
  } catch (_) {}

  return null;
}

/**
 * Memperbarui stempel aktivitas terakhir di channel tiket (dipanggil dari messageCreate)
 */
function touchTicketActivity(channelId) {
  const data = loadTickets();
  const ticket = data.list[channelId];
  if (!ticket || ticket.status !== 'open') return false;
  ticket.lastActivityAt = Date.now();
  if (ticket.inactivityWarnedAt) {
    delete ticket.inactivityWarnedAt;
  }
  saveTickets();
  return true;
}

let ticketWatcherInterval = null;

/**
 * Pengawas Tiket Tidak Aktif (Auto-Reminder & Auto-Close)
 * Berjalan setiap 30 menit untuk mengingatkan atau menutup tiket yang tidak aktif sesuai konfigurasi server.
 */
async function checkInactiveTickets(client) {
  if (!client) return;
  const data = loadTickets();
  const openTickets = Object.values(data.list).filter((t) => t && t.status === 'open');
  if (openTickets.length === 0) return;

  const { getServerConfig } = require('../config/database.js');
  const now = Date.now();

  for (const ticket of openTickets) {
    try {
      const cfg = getServerConfig(ticket.guildId);
      if (!cfg.ticketAutoCloseEnabled) continue;

      const lastActivity = ticket.lastActivityAt || ticket.createdAt || now;
      const idleHours = (now - lastActivity) / (1000 * 60 * 60);
      const remindHours = Math.max(1, Number(cfg.ticketInactivityRemindHours) || 24);
      const closeHours = Math.max(remindHours + 1, Number(cfg.ticketAutoCloseHours) || 48);

      const channel = client.channels.cache.get(ticket.channelId) || (await client.channels.fetch(ticket.channelId).catch(() => null));
      if (!channel) continue;

      if (idleHours >= closeHours) {
        await closeTicket(
          channel,
          client.user,
          `Tiket ditutup otomatis karena tidak ada aktivitas selama ${Math.floor(idleHours)} jam.`
        ).catch(() => {});
      } else if (idleHours >= remindHours && !ticket.inactivityWarnedAt) {
        ticket.inactivityWarnedAt = now;
        saveTickets();

        const remainingHours = Math.max(1, Math.ceil(closeHours - idleHours));
        await channel.send({
          content:
            `⏳ Halo ${ticket.userId ? `<@${ticket.userId}>` : ''}! Tiket ini sudah tidak aktif selama **${Math.floor(idleHours)} jam**.\n` +
            `Silakan balas jika masih membutuhkan bantuan. Jika tidak ada respons dalam **${remainingHours} jam** ke depan, tiket akan ditutup otomatis.`,
        }).catch(() => {});
      }
    } catch (err) {
      console.warn(`[TICKET WATCHER WARN] Channel ${ticket.channelId}:`, err.message);
    }
  }
}

function initTicketInactivityWatcher(client) {
  if (ticketWatcherInterval) clearInterval(ticketWatcherInterval);
  ticketWatcherInterval = setInterval(() => {
    checkInactiveTickets(client).catch(() => {});
  }, 30 * 60 * 1000);
  if (typeof ticketWatcherInterval.unref === 'function') ticketWatcherInterval.unref();
  console.log('🎫 [TICKET WATCHER] Pemantau tiket tidak aktif siap (interval cek 30 menit).');
}

module.exports = {
  getNextTicketNumber,
  createTicket,
  getTicket,
  isTicketChannel,
  updateTicket,
  deleteTicket,
  getTicketsByGuild,
  flushTicketsSync,
  claimTicket,
  unclaimTicket,
  addParticipant,
  removeParticipant,
  closeTicket,
  reopenTicket,
  submitCsatRating,
  getTicketStats,
  cleanupOldTickets,
  renderTicketClose,
  renderTicketTranscript,
  renderTicketCsat,
  touchTicketActivity,
  checkInactiveTickets,
  initTicketInactivityWatcher,
};
