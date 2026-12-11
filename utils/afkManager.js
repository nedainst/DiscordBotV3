const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const AFK_FILE = path.join(DATA_DIR, 'afk.json');
const AFK_BAK = path.join(DATA_DIR, 'afk.json.bak');

const afkCache = new Map();

function loadAfk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(AFK_FILE)) {
      const raw = fs.readFileSync(AFK_FILE, 'utf-8');
      const data = JSON.parse(raw || '{}');
      afkCache.clear();
      for (const [key, val] of Object.entries(data)) {
        afkCache.set(key, val);
      }
    }
  } catch (err) {
    console.error('[AFK STORAGE ERROR]', err);
    if (fs.existsSync(AFK_BAK)) {
      try {
        const raw = fs.readFileSync(AFK_BAK, 'utf-8');
        const data = JSON.parse(raw || '{}');
        afkCache.clear();
        for (const [key, val] of Object.entries(data)) {
          afkCache.set(key, val);
        }
      } catch (_) {}
    }
  }
}

let saveTimer = null;
function saveAfk() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
      }
      const obj = {};
      for (const [key, val] of afkCache.entries()) {
        obj[key] = val;
      }
      const dataStr = JSON.stringify(obj, null, 2);
      await fs.promises.writeFile(AFK_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(AFK_BAK, dataStr, 'utf-8').catch(() => {});
    } catch (err) {
      console.error('[SAVE AFK ERROR]', err);
    }
  }, 400);
}

loadAfk();

function setAfk(userId, reason) {
  const data = {
    reason: reason || 'Sedang sibuk / tidak berada di tempat',
    timestamp: Date.now(),
    mentions: [],
  };
  afkCache.set(userId, data);
  saveAfk();
  return data;
}

function getAfk(userId) {
  return afkCache.get(userId) || null;
}

function recordAfkMention(targetUserId, mentionInfo) {
  const data = afkCache.get(targetUserId);
  if (!data) return false;
  if (!Array.isArray(data.mentions)) data.mentions = [];

  data.mentions.push({
    authorId: mentionInfo.authorId,
    authorTag: mentionInfo.authorTag || 'Member',
    channelId: mentionInfo.channelId || null,
    messageUrl: mentionInfo.messageUrl || null,
    snippet: String(mentionInfo.snippet || '').replace(/\s+/g, ' ').trim().substring(0, 80),
    timestamp: mentionInfo.timestamp || Date.now(),
  });

  // Batasi maksimal 10 riwayat mention terbaru agar memori & file tetap ringan
  if (data.mentions.length > 10) {
    data.mentions = data.mentions.slice(-10);
  }
  saveAfk();
  return true;
}

function removeAfk(userId) {
  if (afkCache.has(userId)) {
    const data = afkCache.get(userId);
    afkCache.delete(userId);
    saveAfk();
    return data;
  }
  return null;
}

module.exports = {
  setAfk,
  getAfk,
  recordAfkMention,
  removeAfk,
};
