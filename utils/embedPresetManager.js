const { createJsonStore } = require('./shared/jsonStore.js');

const presetStore = createJsonStore('embedPresets.json', {
  defaultData: () => ({}),
  debounceMs: 200,
  backup: true,
});

function loadPresets() {
  return presetStore.load();
}

function savePresets() {
  presetStore.scheduleSave();
}

function flushPresetsSync() {
  presetStore.flushSync();
}

function normalizePresetName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .slice(0, 32);
}

function getGuildPresets(guildId) {
  const store = loadPresets();
  return store[guildId] || {};
}

function saveGuildPreset(guildId, name, data, authorTag = 'Staff') {
  const store = loadPresets();
  if (!store[guildId]) store[guildId] = {};

  const cleanName = normalizePresetName(name);
  store[guildId][cleanName] = {
    name: cleanName,
    data: {
      title: data.title || '',
      titleUrl: data.titleUrl || null,
      description: data.description || '',
      color: data.color || '#2B2D31',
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
  const cleanName = normalizePresetName(name);
  return store[guildId]?.[cleanName] || null;
}

function deleteGuildPreset(guildId, name) {
  const store = loadPresets();
  const cleanName = normalizePresetName(name);
  if (store[guildId]?.[cleanName]) {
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
