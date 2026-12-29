const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const registeredStores = new Set();

function cloneDefault(defaultData) {
  if (typeof defaultData === 'function') return defaultData();
  if (Array.isArray(defaultData)) return [...defaultData];
  if (defaultData && typeof defaultData === 'object') return { ...defaultData };
  return {};
}

/**
 * Factory penyimpanan JSON terpadu dengan backup otomatis (.bak),
 * debounced async write, dan flush sinkron otomatis saat graceful shutdown.
 *
 * @param {string} fileName Nama file di dalam folder data/ (mis. 'levels.json')
 * @param {Object} [options]
 * @param {Object|Function} [options.defaultData] Nilai awal jika file belum ada / rusak
 * @param {number} [options.debounceMs=400] Jeda debounce penulisan async
 * @param {boolean} [options.backup=true] Simpan file .bak sebagai cadangan pemulihan
 */
function createJsonStore(fileName, options = {}) {
  const {
    defaultData = () => ({}),
    debounceMs = 400,
    backup = true,
  } = options;

  const filePath = path.join(DATA_DIR, fileName);
  const bakPath = `${filePath}.bak`;

  let cache = null;
  let writeTimer = null;

  function ensureFile() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, JSON.stringify(cloneDefault(defaultData), null, 2), 'utf-8');
    }
  }

  function load() {
    if (cache !== null) return cache;
    ensureFile();

    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      if (!raw.trim() && backup && fs.existsSync(bakPath)) {
        cache = JSON.parse(fs.readFileSync(bakPath, 'utf-8') || '{}');
      } else {
        cache = JSON.parse(raw || '{}');
      }
    } catch (err) {
      if (backup && fs.existsSync(bakPath)) {
        try {
          cache = JSON.parse(fs.readFileSync(bakPath, 'utf-8') || '{}');
        } catch (_) {
          cache = cloneDefault(defaultData);
        }
      } else {
        console.warn(`[JSON STORE READ WARN] ${fileName}:`, err.message);
        cache = cloneDefault(defaultData);
      }
    }

    if (cache === null || typeof cache !== 'object') {
      cache = cloneDefault(defaultData);
    }

    return cache;
  }

  function scheduleSave() {
    if (cache === null) return;
    if (writeTimer) clearTimeout(writeTimer);

    writeTimer = setTimeout(async () => {
      writeTimer = null;
      try {
        if (!fs.existsSync(DATA_DIR)) {
          await fs.promises.mkdir(DATA_DIR, { recursive: true });
        }
        const serialized = JSON.stringify(cache, null, 2);
        await fs.promises.writeFile(filePath, serialized, 'utf-8');
        if (backup) {
          await fs.promises.writeFile(bakPath, serialized, 'utf-8').catch(() => {});
        }
      } catch (err) {
        console.error(`[JSON STORE SAVE ERROR] ${fileName}:`, err.message);
      }
    }, debounceMs);

    if (typeof writeTimer.unref === 'function') {
      writeTimer.unref();
    }
  }

  function flushSync() {
    if (writeTimer) {
      clearTimeout(writeTimer);
      writeTimer = null;
    }
    if (cache === null) return;

    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const serialized = JSON.stringify(cache, null, 2);
      fs.writeFileSync(filePath, serialized, 'utf-8');
      if (backup) {
        fs.writeFileSync(bakPath, serialized, 'utf-8');
      }
    } catch (err) {
      console.error(`[JSON STORE FLUSH ERROR] ${fileName}:`, err.message);
    }
  }

  function setData(nextData) {
    cache = nextData;
    scheduleSave();
    return cache;
  }

  const store = {
    fileName,
    filePath,
    load,
    get: load,
    setData,
    save: scheduleSave,
    scheduleSave,
    flushSync,
  };

  registeredStores.add(store);
  return store;
}

function flushAllJsonStoresSync() {
  for (const store of registeredStores) {
    store.flushSync();
  }
}

module.exports = {
  DATA_DIR,
  createJsonStore,
  flushAllJsonStoresSync,
};
