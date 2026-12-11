const fs = require('fs');
const path = require('path');
const { EmbedBuilder } = require('discord.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const STICKY_FILE = path.join(DATA_DIR, 'stickyMessages.json');

// Map: channelId -> { guildId, channelId, title, content, color, lastMessageId, enabled }
const stickyMap = new Map();
// Debounce timers & locks per channel
const repostTimers = new Map();
const repostLocks = new Set();
let saveTimer = null;

function loadStickies() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STICKY_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STICKY_FILE, 'utf-8') || '{}');
      stickyMap.clear();
      for (const [chId, cfg] of Object.entries(parsed)) {
        stickyMap.set(chId, cfg);
      }
    }
  } catch (err) {
    console.warn('[STICKY LOAD WARN]', err.message);
  }
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) await fs.promises.mkdir(DATA_DIR, { recursive: true });
      const obj = {};
      for (const [chId, cfg] of stickyMap.entries()) {
        obj[chId] = cfg;
      }
      await fs.promises.writeFile(STICKY_FILE, JSON.stringify(obj, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[STICKY SAVE WARN]', err.message);
    }
  }, 400);
}

loadStickies();

function buildStickyEmbed(cfg) {
  return new EmbedBuilder()
    .setColor(cfg.color || '#F59E0B')
    .setTitle(cfg.title || '📌 Pesan Penting (Sticky)')
    .setDescription(cfg.content)
    .setFooter({ text: '📌 Pesan ini otomatis tetap berada di bagian paling bawah channel' });
}

async function repostSticky(channel) {
  const cfg = stickyMap.get(channel.id);
  if (!cfg || !cfg.enabled) return null;
  if (repostLocks.has(channel.id)) return null;

  repostLocks.add(channel.id);
  try {
    if (cfg.lastMessageId) {
      const oldMsg = await channel.messages.fetch(cfg.lastMessageId).catch(() => null);
      if (oldMsg) {
        await oldMsg.delete().catch(() => {});
      }
    }

    const sent = await channel.send({ embeds: [buildStickyEmbed(cfg)] }).catch(() => null);
    if (sent) {
      cfg.lastMessageId = sent.id;
      stickyMap.set(channel.id, cfg);
      scheduleSave();
    }
    return sent;
  } finally {
    repostLocks.delete(channel.id);
  }
}

async function setSticky(guildId, channel, { title, content, color }) {
  const existing = stickyMap.get(channel.id);
  if (existing?.lastMessageId) {
    const oldMsg = await channel.messages.fetch(existing.lastMessageId).catch(() => null);
    if (oldMsg) await oldMsg.delete().catch(() => {});
  }

  const cfg = {
    guildId,
    channelId: channel.id,
    title: title ? String(title).trim().substring(0, 120) : '📌 Pesan Penting (Sticky)',
    content: String(content || '').trim().substring(0, 2000),
    color: /^#[0-9A-Fa-f]{6}$/.test(color || '') ? color : '#F59E0B',
    lastMessageId: null,
    enabled: true,
  };

  stickyMap.set(channel.id, cfg);
  await repostSticky(channel);
  scheduleSave();
  return stickyMap.get(channel.id);
}

async function removeSticky(channel) {
  const existing = stickyMap.get(channel.id);
  if (!existing) return false;

  if (repostTimers.has(channel.id)) {
    clearTimeout(repostTimers.get(channel.id));
    repostTimers.delete(channel.id);
  }

  if (existing.lastMessageId) {
    const oldMsg = await channel.messages.fetch(existing.lastMessageId).catch(() => null);
    if (oldMsg) await oldMsg.delete().catch(() => {});
  }

  stickyMap.delete(channel.id);
  scheduleSave();
  return true;
}

function getSticky(channelId) {
  return stickyMap.get(channelId) || null;
}

/**
 * Dipanggil dari messageCreate untuk menjaga sticky tetap di paling bawah (debounced 4 detik)
 */
function handleChannelActivity(message) {
  if (!message?.channel || message.author?.bot) return false;
  const channelId = message.channel.id;
  const cfg = stickyMap.get(channelId);
  if (!cfg || !cfg.enabled) return false;

  if (repostTimers.has(channelId)) {
    clearTimeout(repostTimers.get(channelId));
  }

  const timer = setTimeout(() => {
    repostTimers.delete(channelId);
    repostSticky(message.channel).catch(() => {});
  }, 4000);
  if (typeof timer.unref === 'function') timer.unref();
  repostTimers.set(channelId, timer);
  return true;
}

module.exports = {
  setSticky,
  removeSticky,
  getSticky,
  buildStickyEmbed,
  handleChannelActivity,
};
