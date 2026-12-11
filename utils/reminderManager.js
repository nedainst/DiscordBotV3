const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EmbedBuilder } = require('discord.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const REMINDERS_FILE = path.join(DATA_DIR, 'reminders.json');

// Array of reminders persisted on disk
let reminders = [];
let saveTimer = null;
let schedulerInterval = null;

function loadReminders() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(REMINDERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(REMINDERS_FILE, 'utf-8') || '[]');
      reminders = Array.isArray(parsed) ? parsed : [];
    }
  } catch (err) {
    console.warn('[REMINDER LOAD WARN]', err.message);
    reminders = [];
  }
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) await fs.promises.mkdir(DATA_DIR, { recursive: true });
      await fs.promises.writeFile(REMINDERS_FILE, JSON.stringify(reminders, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[REMINDER SAVE WARN]', err.message);
    }
  }, 400);
}

loadReminders();

/**
 * Parsing durasi fleksibel (10s - 365d), mendukung gabungan seperti "1h30m" atau "2d"
 */
function parseFlexibleDuration(input) {
  if (!input || typeof input !== 'string') {
    return { valid: false, error: 'Format durasi tidak valid. Contoh: `10m`, `2h`, `1d`, `1h30m`.' };
  }

  const str = input.trim().toLowerCase();
  const regex = /(\d+)\s*(s|detik|m|menit|h|jam|d|hari|w|minggu)/g;
  let totalMs = 0;
  let match;
  let matchedAny = false;

  while ((match = regex.exec(str)) !== null) {
    matchedAny = true;
    const val = parseInt(match[1], 10);
    const unit = match[2];
    if (unit === 's' || unit === 'detik') totalMs += val * 1000;
    else if (unit === 'm' || unit === 'menit') totalMs += val * 60 * 1000;
    else if (unit === 'h' || unit === 'jam') totalMs += val * 60 * 60 * 1000;
    else if (unit === 'd' || unit === 'hari') totalMs += val * 24 * 60 * 60 * 1000;
    else if (unit === 'w' || unit === 'minggu') totalMs += val * 7 * 24 * 60 * 60 * 1000;
  }

  if (!matchedAny) {
    return { valid: false, error: 'Format durasi tidak dikenali! Gunakan format seperti `15m`, `2h`, `1d`, atau `1w`.' };
  }
  if (totalMs < 10 * 1000) {
    return { valid: false, error: 'Durasi minimal adalah **10 detik** (`10s`).' };
  }
  const maxMs = 365 * 24 * 60 * 60 * 1000;
  if (totalMs > maxMs) {
    return { valid: false, error: 'Durasi maksimal adalah **365 hari** (`365d`).' };
  }

  return { valid: true, durationMs: totalMs };
}

function createReminder({
  guildId,
  channelId,
  userId,
  message,
  title = null,
  triggerAt,
  intervalMs = 0,
  isScheduled = false,
  delivery = 'channel',
}) {
  const id = crypto.randomBytes(3).toString('hex');
  const item = {
    id,
    guildId,
    channelId,
    userId,
    title: title ? String(title).trim().substring(0, 120) : null,
    message: String(message || '').trim().substring(0, 1500),
    triggerAt,
    intervalMs: Number(intervalMs) || 0,
    isScheduled: Boolean(isScheduled),
    delivery: delivery === 'dm' ? 'dm' : 'channel',
    createdAt: Date.now(),
  };

  reminders.push(item);
  scheduleSave();
  return item;
}

function listUserReminders(userId, guildId = null) {
  return reminders
    .filter((r) => !r.isScheduled && r.userId === userId && (!guildId || r.guildId === guildId))
    .sort((a, b) => a.triggerAt - b.triggerAt);
}

function listGuildScheduled(guildId) {
  return reminders
    .filter((r) => r.isScheduled && r.guildId === guildId)
    .sort((a, b) => a.triggerAt - b.triggerAt);
}

function deleteReminder(id, requesterId, isAdmin = false) {
  const idx = reminders.findIndex((r) => r.id === id);
  if (idx === -1) return { success: false, reason: 'NOT_FOUND' };

  const target = reminders[idx];
  if (!isAdmin && target.userId !== requesterId) {
    return { success: false, reason: 'FORBIDDEN' };
  }

  reminders.splice(idx, 1);
  scheduleSave();
  return { success: true, removed: target };
}

async function dispatchDueReminders(client) {
  if (!client || reminders.length === 0) return;

  const now = Date.now();
  const due = reminders.filter((r) => r.triggerAt <= now);
  if (due.length === 0) return;

  let changed = false;

  for (const item of due) {
    try {
      if (item.isScheduled) {
        const channel = client.channels.cache.get(item.channelId) || (await client.channels.fetch(item.channelId).catch(() => null));
        if (channel) {
          const embed = new EmbedBuilder()
            .setColor('#5865F2')
            .setTitle(item.title || '📢 Pengumuman Terjadwal')
            .setDescription(item.message)
            .setFooter({ text: `Pesan Terjadwal Otomatis • ID: ${item.id}` })
            .setTimestamp();

          await channel.send({ embeds: [embed] }).catch(() => {});
        }

        // Majukan jadwal berikutnya
        if (item.intervalMs > 0) {
          while (item.triggerAt <= now) {
            item.triggerAt += item.intervalMs;
          }
          changed = true;
        } else {
          reminders = reminders.filter((r) => r.id !== item.id);
          changed = true;
        }
      } else {
        const embed = new EmbedBuilder()
          .setColor('#10B981')
          .setTitle('⏰ Pengingat (Reminder)')
          .setDescription(item.message)
          .addFields({
            name: 'Dibuat',
            value: `<t:${Math.floor(item.createdAt / 1000)}:R>`,
            inline: true,
          })
          .setFooter({ text: `ID Pengingat: ${item.id}` })
          .setTimestamp();

        let delivered = false;
        if (item.delivery === 'dm') {
          const user = await client.users.fetch(item.userId).catch(() => null);
          if (user) {
            await user.send({ embeds: [embed] }).then(() => { delivered = true; }).catch(() => {});
          }
        }

        if (!delivered && item.channelId) {
          const channel = client.channels.cache.get(item.channelId) || (await client.channels.fetch(item.channelId).catch(() => null));
          if (channel) {
            await channel.send({ content: `<@${item.userId}>`, embeds: [embed] }).catch(() => {});
          }
        }

        reminders = reminders.filter((r) => r.id !== item.id);
        changed = true;
      }
    } catch (err) {
      console.warn(`[REMINDER DISPATCH WARN] ID ${item.id}:`, err.message);
    }
  }

  if (changed) scheduleSave();
}

function initReminderScheduler(client) {
  if (schedulerInterval) clearInterval(schedulerInterval);
  schedulerInterval = setInterval(() => {
    dispatchDueReminders(client).catch(() => {});
  }, 15 * 1000);
  if (typeof schedulerInterval.unref === 'function') schedulerInterval.unref();
  console.log('⏰ [REMINDER] Scheduler pengingat & pesan terjadwal aktif (interval cek 15 detik).');
}

module.exports = {
  parseFlexibleDuration,
  createReminder,
  listUserReminders,
  listGuildScheduled,
  deleteReminder,
  dispatchDueReminders,
  initReminderScheduler,
};
