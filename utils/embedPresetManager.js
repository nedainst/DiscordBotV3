const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const PRESETS_FILE = path.join(DATA_DIR, 'embedPresets.json');
const PRESETS_BAK = path.join(DATA_DIR, 'embedPresets.json.bak');

let presetsCache = null;
let presetsSaveTimeout = null;

function ensureStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PRESETS_FILE)) {
    fs.writeFileSync(PRESETS_FILE, JSON.stringify({}, null, 2), 'utf-8');
  }
}

function loadPresets() {
  if (presetsCache !== null) return presetsCache;
  ensureStorage();

  try {
    const raw = fs.readFileSync(PRESETS_FILE, 'utf-8');
    if (!raw.trim() && fs.existsSync(PRESETS_BAK)) {
      presetsCache = JSON.parse(fs.readFileSync(PRESETS_BAK, 'utf-8') || '{}');
    } else {
      presetsCache = JSON.parse(raw || '{}');
    }
  } catch (err) {
    console.error('[EMBED PRESETS READ ERROR]', err);
    if (fs.existsSync(PRESETS_BAK)) {
      try {
        presetsCache = JSON.parse(fs.readFileSync(PRESETS_BAK, 'utf-8') || '{}');
      } catch (_) {
        presetsCache = {};
      }
    } else {
      presetsCache = {};
    }
  }

  if (typeof presetsCache !== 'object' || presetsCache === null) {
    presetsCache = {};
  }

  return presetsCache;
}

function scheduleSavePresets() {
  if (presetsSaveTimeout) clearTimeout(presetsSaveTimeout);
  presetsSaveTimeout = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
      }
      const dataStr = JSON.stringify(presetsCache || {}, null, 2);
      await fs.promises.writeFile(PRESETS_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(PRESETS_BAK, dataStr, 'utf-8').catch(() => {});
    } catch (err) {
      console.error('[ASYNC SAVE EMBED PRESETS ERROR]', err);
    }
  }, 200);
}

function savePresets() {
  scheduleSavePresets();
}

function flushPresetsSync() {
  if (presetsSaveTimeout) {
    clearTimeout(presetsSaveTimeout);
    presetsSaveTimeout = null;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const dataStr = JSON.stringify(presetsCache || {}, null, 2);
    fs.writeFileSync(PRESETS_FILE, dataStr, 'utf-8');
    fs.writeFileSync(PRESETS_BAK, dataStr, 'utf-8');
  } catch (err) {
    console.error('[FLUSH EMBED PRESETS ERROR]', err);
  }
}

function getGuildPresets(guildId) {
  const store = loadPresets();
  return store[guildId] || {};
}

function saveGuildPreset(guildId, name, data, authorTag = 'Staff') {
  const store = loadPresets();
  if (!store[guildId]) store[guildId] = {};

  const cleanName = name.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 32);

  store[guildId][cleanName] = {
    name: cleanName,
    data: {
      title: data.title || '',
      titleUrl: data.titleUrl || null,
      description: data.description || '',
      color: data.color || '#5865F2',
      authorName: data.authorName || '',
      authorIcon: data.authorIcon || null,
      authorUrl: data.authorUrl || null,
      thumbnail: data.thumbnail || null,
      image: data.image || null,
      footerText: data.footerText || '',
      footerIcon: data.footerIcon || null,
      timestamp: Boolean(data.timestamp),
      fields: Array.isArray(data.fields) ? data.fields : [],
      content: data.content || '',
      buttons: Array.isArray(data.buttons) ? data.buttons : [],
    },
    savedBy: authorTag,
    updatedAt: new Date().toISOString(),
  };

  savePresets();
  return store[guildId][cleanName];
}

function getGuildPreset(guildId, name) {
  const store = loadPresets();
  if (!store[guildId]) return null;
  const cleanName = name.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  return store[guildId][cleanName] || null;
}

function deleteGuildPreset(guildId, name) {
  const store = loadPresets();
  if (!store[guildId]) return false;
  const cleanName = name.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  if (store[guildId][cleanName]) {
    delete store[guildId][cleanName];
    savePresets();
    return true;
  }
  return false;
}

module.exports = {
  loadPresets,
  savePresets,
  flushPresetsSync,
  getGuildPresets,
  saveGuildPreset,
  getGuildPreset,
  deleteGuildPreset,
};
