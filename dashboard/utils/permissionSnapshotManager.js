const fs = require('fs');
const path = require('path');
const { PermissionsBitField } = require('discord.js');
const { auditLogPermissionChange } = require('./permissionGuard.js');

const SNAPSHOTS_FILE = path.join(__dirname, '..', 'data', 'permission_snapshots.json');
const SNAPSHOTS_BAK = path.join(__dirname, '..', 'data', 'permission_snapshots.json.bak');

let snapshotCache = null;
let saveTimer = null;

function loadSnapshots() {
  if (snapshotCache) return snapshotCache;
  try {
    if (fs.existsSync(SNAPSHOTS_FILE)) {
      const data = fs.readFileSync(SNAPSHOTS_FILE, 'utf-8');
      snapshotCache = JSON.parse(data);
    } else {
      snapshotCache = {};
    }
  } catch (err) {
    console.error('[SNAPSHOT LOAD ERROR] Gagal membaca snapshot, mencoba backup:', err);
    try {
      if (fs.existsSync(SNAPSHOTS_BAK)) {
        const bakData = fs.readFileSync(SNAPSHOTS_BAK, 'utf-8');
        snapshotCache = JSON.parse(bakData);
      } else {
        snapshotCache = {};
      }
    } catch {
      snapshotCache = {};
    }
  }
  return snapshotCache;
}

function scheduleSnapshotSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const dataStr = JSON.stringify(snapshotCache, null, 2);
      if (fs.existsSync(SNAPSHOTS_FILE)) {
        fs.copyFileSync(SNAPSHOTS_FILE, SNAPSHOTS_BAK);
      }
      fs.writeFileSync(SNAPSHOTS_FILE, dataStr, 'utf-8');
    } catch (err) {
      console.error('[SNAPSHOT SAVE ERROR] Gagal menyimpan snapshot:', err);
    }
  }, 500);
}

/**
 * Membuat snapshot baru dari konfigurasi izin semua role di server
 * 
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').User} creator
 * @param {string} [note='Snapshot Manual']
 */
function createSnapshot(guild, creator, note = 'Snapshot Manual') {
  const store = loadSnapshots();
  if (!store[guild.id]) store[guild.id] = [];

  const rolesData = [];
  for (const [, role] of guild.roles.cache) {
    rolesData.push({
      id: role.id,
      name: role.name,
      position: role.position,
      color: role.hexColor,
      hoist: role.hoist,
      mentionable: role.mentionable,
      permissions: role.permissions.bitfield.toString(),
      isEveryone: role.id === guild.id,
      managed: role.managed,
    });
  }

  const snapshotId = `snap_${Date.now()}`;
  const newSnapshot = {
    id: snapshotId,
    createdAt: new Date().toISOString(),
    creatorId: creator.id,
    creatorTag: creator.tag,
    note: note.substring(0, 100),
    totalRoles: rolesData.length,
    roles: rolesData,
  };

  // Simpan maksimal 10 snapshot terbaru per server
  store[guild.id].unshift(newSnapshot);
  if (store[guild.id].length > 10) {
    store[guild.id] = store[guild.id].slice(0, 10);
  }

  scheduleSnapshotSave();
  return newSnapshot;
}

/**
 * Mengambil daftar snapshot yang tersimpan untuk sebuah server
 * @param {string} guildId
 */
function getSnapshots(guildId) {
  const store = loadSnapshots();
  return store[guildId] || [];
}

/**
 * Mengambil satu snapshot spesifik berdasarkan ID
 * @param {string} guildId
 * @param {string} snapshotId
 */
function getSnapshotById(guildId, snapshotId) {
  const snaps = getSnapshots(guildId);
  return snaps.find((s) => s.id === snapshotId) || null;
}

/**
 * Menghapus snapshot tertentu
 * @param {string} guildId
 * @param {string} snapshotId
 */
function deleteSnapshot(guildId, snapshotId) {
  const store = loadSnapshots();
  if (!store[guildId]) return false;

  const initialLen = store[guildId].length;
  store[guildId] = store[guildId].filter((s) => s.id !== snapshotId);

  if (store[guildId].length !== initialLen) {
    scheduleSnapshotSave();
    return true;
  }
  return false;
}

/**
 * Memulihkan (Restore) seluruh izin role dari snapshot
 * 
 * @param {import('discord.js').Guild} guild
 * @param {string} snapshotId
 * @param {import('discord.js').User} executor
 */
async function restoreSnapshot(guild, snapshotId, executor) {
  const snapshot = getSnapshotById(guild.id, snapshotId);
  if (!snapshot) {
    return { success: false, reason: 'Snapshot tidak ditemukan.' };
  }

  const botMember = guild.members.me;
  let restoredCount = 0;
  let skippedCount = 0;
  const errors = [];

  for (const savedRole of snapshot.roles) {
    // Cari role di server (by id atau by name)
    const currentRole = guild.roles.cache.get(savedRole.id) || guild.roles.cache.find((r) => r.name === savedRole.name && !r.managed);
    if (!currentRole) {
      skippedCount++;
      continue;
    }

    // Jangan sentuh role yang dikelola bot lain atau di atas bot
    if (currentRole.managed) {
      skippedCount++;
      continue;
    }

    if (currentRole.id !== guild.id && botMember.roles.highest.position <= currentRole.position) {
      skippedCount++;
      continue;
    }

    try {
      const targetBits = BigInt(savedRole.permissions);
      if (currentRole.permissions.bitfield.toString() !== targetBits.toString()) {
        await currentRole.setPermissions(
          targetBits,
          `Rollback Snapshot [${snapshot.id}] | Eksekutor: ${executor.tag}`
        );
        restoredCount++;
      }
    } catch (err) {
      errors.push(`Gagal memulihkan ${currentRole.name}: ${err.message}`);
    }
  }

  return {
    success: true,
    snapshot,
    restoredCount,
    skippedCount,
    errors,
  };
}

module.exports = {
  createSnapshot,
  getSnapshots,
  getSnapshotById,
  deleteSnapshot,
  restoreSnapshot,
};
