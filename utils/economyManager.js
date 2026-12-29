const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const ECON_FILE = path.join(DATA_DIR, 'economy.json');
const ECON_BAK = path.join(DATA_DIR, 'economy.json.bak');
const LEGACY_GAME_STATS_FILE = path.join(DATA_DIR, 'gameStats.json');

const STARTING_BALANCE = 1000;
const MAX_TRANSACTIONS = 600;

let econCache = null;
let saveTimeout = null;

function ensureStoreShape(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};
  if (!data.users || typeof data.users !== 'object') data.users = {};
  if (!Array.isArray(data.shop)) data.shop = [];
  if (!Array.isArray(data.transactions)) data.transactions = [];
  if (!data.meta || typeof data.meta !== 'object') data.meta = {};
  return data;
}

function migrateLegacyGameCoins(data) {
  if (data.meta.migratedGameStats) return;
  try {
    if (fs.existsSync(LEGACY_GAME_STATS_FILE)) {
      const legacy = JSON.parse(fs.readFileSync(LEGACY_GAME_STATS_FILE, 'utf-8') || '{}');
      let migratedUsers = 0;
      for (const [guildId, members] of Object.entries(legacy)) {
        if (!members || typeof members !== 'object') continue;
        for (const [userId, stats] of Object.entries(members)) {
          const legacyCoins = Math.max(0, Math.floor(Number(stats?.coins) || 0));
          const key = `${guildId}_${userId}`;
          if (!data.users[key]) {
            data.users[key] = {
              balance: legacyCoins || STARTING_BALANCE,
              bank: 0,
              lastDaily: Number(stats?.lastDaily) || 0,
              lastWeekly: 0,
              lastWork: 0,
              inventory: {},
            };
            migratedUsers++;
          } else if (legacyCoins > STARTING_BALANCE) {
            // Preserve earned game coins above default starter amount
            data.users[key].balance = (data.users[key].balance || 0) + (legacyCoins - STARTING_BALANCE);
            migratedUsers++;
          }
        }
      }
      if (migratedUsers > 0) {
        console.log(`[UNIFIED ECO] Migrated ${migratedUsers} user balances from legacy gameStats.json.`);
      }
    }
  } catch (err) {
    console.warn('[UNIFIED ECO MIGRATION WARN]', err.message);
  }
  data.meta.migratedGameStats = true;
}

function loadEconomy() {
  if (econCache) return econCache;

  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(ECON_FILE)) {
      econCache = ensureStoreShape({});
      migrateLegacyGameCoins(econCache);
      fs.writeFileSync(ECON_FILE, JSON.stringify(econCache, null, 2), 'utf-8');
    } else {
      const raw = fs.readFileSync(ECON_FILE, 'utf-8');
      econCache = ensureStoreShape(JSON.parse(raw || '{}'));
      if (!econCache.meta.migratedGameStats) {
        migrateLegacyGameCoins(econCache);
        scheduleSave();
      }
    }
  } catch (_) {
    if (fs.existsSync(ECON_BAK)) {
      try {
        econCache = ensureStoreShape(JSON.parse(fs.readFileSync(ECON_BAK, 'utf-8') || '{}'));
      } catch (_) {
        econCache = ensureStoreShape({});
      }
    } else {
      econCache = ensureStoreShape({});
    }
  }

  return econCache;
}

function scheduleSave() {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) await fs.promises.mkdir(DATA_DIR, { recursive: true });
      const dataStr = JSON.stringify(econCache || ensureStoreShape({}), null, 2);
      await fs.promises.writeFile(ECON_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(ECON_BAK, dataStr, 'utf-8').catch(() => {});
    } catch (err) {
      console.error('[ECONOMY SAVE ERROR]', err);
    }
  }, 200);
}

function flushEconomySync() {
  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  if (!econCache) return;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const dataStr = JSON.stringify(econCache, null, 2);
    fs.writeFileSync(ECON_FILE, dataStr, 'utf-8');
    fs.writeFileSync(ECON_BAK, dataStr, 'utf-8');
  } catch (err) {
    console.error('[ECONOMY FLUSH ERROR]', err.message);
  }
}

function recordTransaction({ guildId, senderId = null, receiverId = null, amount, type, description = '', idempotencyKey = null }) {
  const data = loadEconomy();
  const key = idempotencyKey || `tx_${guildId}_${senderId || receiverId || 'sys'}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  if (idempotencyKey && data.transactions.some((t) => t.idempotencyKey === idempotencyKey)) {
    return null;
  }
  const tx = {
    id: crypto.randomBytes(6).toString('hex'),
    guildId,
    senderId,
    receiverId,
    amount: Math.abs(Math.floor(Number(amount) || 0)),
    type: type || 'SYSTEM',
    description: String(description || '').slice(0, 160),
    idempotencyKey: key,
    createdAt: new Date().toISOString(),
  };
  data.transactions.push(tx);
  if (data.transactions.length > MAX_TRANSACTIONS) {
    data.transactions.splice(0, data.transactions.length - MAX_TRANSACTIONS);
  }
  return tx;
}

function getUser(guildId, userId) {
  const data = loadEconomy();
  const key = `${guildId}_${userId}`;
  if (!data.users[key]) {
    data.users[key] = {
      balance: STARTING_BALANCE,
      bank: 0,
      lastDaily: 0,
      lastWeekly: 0,
      lastWork: 0,
      inventory: {},
    };
    scheduleSave();
  }
  const u = data.users[key];
  u.balance = Math.max(0, Math.floor(Number(u.balance) || 0));
  u.bank = Math.max(0, Math.floor(Number(u.bank) || 0));
  if (!u.inventory || typeof u.inventory !== 'object') u.inventory = {};
  return u;
}

function getAccount(guildId, userId) {
  const u = getUser(guildId, userId);
  return {
    id: `${guildId}_${userId}`,
    guildId,
    userId,
    wallet: u.balance,
    balance: u.balance,
    bank: u.bank,
    total: u.balance + u.bank,
    lastDaily: u.lastDaily || 0,
    lastWeekly: u.lastWeekly || 0,
    lastWork: u.lastWork || 0,
    inventory: { ...u.inventory },
  };
}

function modifyBalance({
  guildId,
  userId,
  amount,
  type = 'SYSTEM',
  targetField = 'wallet',
  description = '',
  idempotencyKey = null,
}) {
  const delta = Math.trunc(Number(amount));
  if (!delta || Number.isNaN(delta)) {
    return { wallet: getUser(guildId, userId).balance, bank: getUser(guildId, userId).bank };
  }

  const data = loadEconomy();
  if (idempotencyKey && data.transactions.some((t) => t.idempotencyKey === idempotencyKey)) {
    const existing = getUser(guildId, userId);
    return { idempotencyReused: true, wallet: existing.balance, bank: existing.bank };
  }

  const user = getUser(guildId, userId);
  if (targetField === 'bank') {
    const nextBank = user.bank + delta;
    if (nextBank < 0) throw new Error(`Saldo bank tidak mencukupi (tersedia: ${user.bank.toLocaleString('id-ID')} Koin).`);
    user.bank = nextBank;
  } else {
    const nextWallet = user.balance + delta;
    if (nextWallet < 0) {
      if (type === 'GAME_BET' || type === 'GAME_LOSS') {
        user.balance = 0;
      } else {
        throw new Error(`Saldo dompet tidak mencukupi (tersedia: ${user.balance.toLocaleString('id-ID')} Koin).`);
      }
    } else {
      user.balance = nextWallet;
    }
  }

  const tx = recordTransaction({
    guildId,
    senderId: delta < 0 ? userId : null,
    receiverId: delta > 0 ? userId : null,
    amount: Math.abs(delta),
    type,
    description: description || (delta > 0 ? 'Penambahan koin' : 'Penggunaan koin'),
    idempotencyKey,
  });

  scheduleSave();
  return {
    wallet: user.balance,
    bank: user.bank,
    total: user.balance + user.bank,
    transaction: tx,
  };
}

function addBalance(guildId, userId, amount, type = 'REWARD', description = 'Penambahan saldo koin') {
  const qty = Math.max(0, Math.floor(Number(amount) || 0));
  if (qty <= 0) return getUser(guildId, userId).balance;
  const res = modifyBalance({ guildId, userId, amount: qty, type, description });
  return res.wallet;
}

function removeBalance(guildId, userId, amount, type = 'SPEND', description = 'Pengurangan saldo koin') {
  const qty = Math.max(0, Math.floor(Number(amount) || 0));
  if (qty <= 0) return true;
  const user = getUser(guildId, userId);
  if (user.balance < qty) return false;
  modifyBalance({ guildId, userId, amount: -qty, type, description });
  return true;
}

function claimDaily(guildId, userId, rewardAmount = 500, idempotencyKey = null) {
  const user = getUser(guildId, userId);
  const now = Date.now();
  const oneDay = 24 * 60 * 60 * 1000;

  if (now - (user.lastDaily || 0) < oneDay) {
    const remaining = oneDay - (now - user.lastDaily);
    return {
      success: false,
      remaining,
      remainingMs: remaining,
      nextClaimTime: user.lastDaily + oneDay,
    };
  }

  user.lastDaily = now;
  const res = modifyBalance({
    guildId,
    userId,
    amount: rewardAmount,
    type: 'DAILY',
    description: 'Klaim hadiah harian (Daily)',
    idempotencyKey,
  });

  try {
    const { awardEcosystemXp } = require('./levelManager.js');
    awardEcosystemXp({ guildId, userId, amount: 30, source: 'economy' }).catch(() => {});
  } catch (_) {}

  return { success: true, newBalance: res.wallet, reward: rewardAmount };
}

function claimWeekly(guildId, userId, rewardAmount = 3000, idempotencyKey = null) {
  const user = getUser(guildId, userId);
  const now = Date.now();
  const oneWeek = 7 * 24 * 60 * 60 * 1000;

  if (now - (user.lastWeekly || 0) < oneWeek) {
    return { success: false, remaining: oneWeek - (now - user.lastWeekly) };
  }

  user.lastWeekly = now;
  const res = modifyBalance({
    guildId,
    userId,
    amount: rewardAmount,
    type: 'WEEKLY',
    description: 'Klaim bonus mingguan (Weekly)',
    idempotencyKey,
  });

  try {
    const { awardEcosystemXp } = require('./levelManager.js');
    awardEcosystemXp({ guildId, userId, amount: 80, source: 'economy' }).catch(() => {});
  } catch (_) {}

  return { success: true, newBalance: res.wallet, reward: rewardAmount };
}

function work(guildId, userId, idempotencyKey = null) {
  const user = getUser(guildId, userId);
  const now = Date.now();
  const oneHour = 60 * 60 * 1000;

  if (now - (user.lastWork || 0) < oneHour) {
    return { success: false, remaining: oneHour - (now - user.lastWork) };
  }

  const earned = crypto.randomInt(150, 401);
  user.lastWork = now;
  const res = modifyBalance({
    guildId,
    userId,
    amount: earned,
    type: 'WORK',
    description: 'Gaji kerja (/eco work)',
    idempotencyKey,
  });

  try {
    const { awardEcosystemXp } = require('./levelManager.js');
    awardEcosystemXp({ guildId, userId, amount: 15, source: 'economy' }).catch(() => {});
  } catch (_) {}

  return { success: true, earned, newBalance: res.wallet };
}

function deposit(guildId, userId, amount, idempotencyKey = null) {
  const qty = Math.floor(Number(amount) || 0);
  if (qty <= 0) throw new Error('Jumlah setor harus lebih dari 0.');
  const user = getUser(guildId, userId);
  if (user.balance < qty) {
    throw new Error(`Saldo dompet tidak mencukupi (tersedia: ${user.balance.toLocaleString('id-ID')} Koin).`);
  }

  user.balance -= qty;
  user.bank += qty;
  recordTransaction({
    guildId,
    senderId: userId,
    receiverId: userId,
    amount: qty,
    type: 'DEPOSIT',
    description: 'Setor koin ke tabungan bank',
    idempotencyKey,
  });
  scheduleSave();
  return { wallet: user.balance, bank: user.bank, total: user.balance + user.bank };
}

function withdraw(guildId, userId, amount, idempotencyKey = null) {
  const qty = Math.floor(Number(amount) || 0);
  if (qty <= 0) throw new Error('Jumlah penarikan harus lebih dari 0.');
  const user = getUser(guildId, userId);
  if (user.bank < qty) {
    throw new Error(`Saldo bank tidak mencukupi (tersedia: ${user.bank.toLocaleString('id-ID')} Koin).`);
  }

  user.bank -= qty;
  user.balance += qty;
  recordTransaction({
    guildId,
    senderId: userId,
    receiverId: userId,
    amount: qty,
    type: 'WITHDRAW',
    description: 'Tarik koin dari bank ke dompet',
    idempotencyKey,
  });
  scheduleSave();
  return { wallet: user.balance, bank: user.bank, total: user.balance + user.bank };
}

function transferBalance(guildId, fromUserId, toUserId, amount, idempotencyKey = null) {
  const qty = Math.floor(Number(amount) || 0);
  if (!qty || qty <= 0) return { success: false, reason: 'invalid_amount', error: 'Jumlah koin harus lebih dari 0.' };
  if (fromUserId === toUserId) return { success: false, reason: 'self_transfer', error: 'Tidak dapat mentransfer koin ke diri sendiri.' };

  const sender = getUser(guildId, fromUserId);
  if (sender.balance < qty) {
    return {
      success: false,
      reason: 'insufficient_funds',
      balance: sender.balance,
      error: `Saldo dompet tidak mencukupi (tersedia: ${sender.balance.toLocaleString('id-ID')} Koin).`,
    };
  }

  const recipient = getUser(guildId, toUserId);
  sender.balance -= qty;
  recipient.balance += qty;

  recordTransaction({
    guildId,
    senderId: fromUserId,
    receiverId: toUserId,
    amount: qty,
    type: 'TRANSFER',
    description: `Transfer koin ke <@${toUserId}>`,
    idempotencyKey,
  });
  scheduleSave();

  return {
    success: true,
    senderWallet: sender.balance,
    receiverWallet: recipient.balance,
    newSenderBalance: sender.balance,
    newRecipientBalance: recipient.balance,
    amount: qty,
  };
}

function getShopItems(guildId) {
  const data = loadEconomy();
  return data.shop
    .filter((item) => item.guildId === guildId)
    .map((item) => ({
      ...item,
      roleRewardId: item.roleRewardId || item.roleId || null,
      stock: item.stock !== undefined ? item.stock : -1,
    }));
}

function addShopItem(guildId, name, description, price, type = 'role', roleId = null, stock = -1) {
  const data = loadEconomy();
  const id = Date.now().toString(36) + crypto.randomBytes(2).toString('hex');
  const item = {
    id,
    guildId,
    name: String(name).trim(),
    description: String(description || ''),
    price: Math.max(0, Math.floor(Number(price) || 0)),
    type,
    roleId: roleId || null,
    roleRewardId: roleId || null,
    stock: stock !== undefined ? Number(stock) : -1,
  };
  data.shop.push(item);
  scheduleSave();
  return item;
}

function removeShopItem(guildId, nameOrId) {
  const data = loadEconomy();
  const needle = String(nameOrId || '').trim().toLowerCase();
  const idx = data.shop.findIndex(
    (i) => i.guildId === guildId && (i.id.toLowerCase() === needle || i.name.toLowerCase() === needle)
  );
  if (idx === -1) return false;
  data.shop.splice(idx, 1);
  scheduleSave();
  return true;
}

function buyItem(guildId, userId, itemNameOrId, idempotencyKey = null) {
  const data = loadEconomy();
  const needle = String(itemNameOrId || '').trim().toLowerCase();
  const item = data.shop.find(
    (i) => i.guildId === guildId && (i.id.toLowerCase() === needle || i.name.toLowerCase() === needle)
  );
  if (!item) return { success: false, reason: 'not_found', error: `Barang "${itemNameOrId}" tidak ditemukan di toko.` };
  if (item.stock !== undefined && item.stock !== -1 && item.stock <= 0) {
    return { success: false, reason: 'out_of_stock', error: `Stok "${item.name}" sudah habis!` };
  }

  const user = getUser(guildId, userId);
  if (user.balance < item.price) {
    return {
      success: false,
      reason: 'insufficient_funds',
      required: item.price,
      error: `Saldo tidak mencukupi! Harga: ${item.price.toLocaleString('id-ID')} Koin, Dompet Anda: ${user.balance.toLocaleString('id-ID')} Koin.`,
    };
  }

  user.balance -= item.price;
  if (item.stock !== undefined && item.stock > 0) item.stock -= 1;
  user.inventory[item.name] = (user.inventory[item.name] || 0) + 1;

  recordTransaction({
    guildId,
    senderId: userId,
    receiverId: null,
    amount: item.price,
    type: 'SHOP_BUY',
    description: `Membeli ${item.name} di Toko Server`,
    idempotencyKey,
  });
  scheduleSave();

  return {
    success: true,
    item: { ...item, roleRewardId: item.roleRewardId || item.roleId || null },
    remainingWallet: user.balance,
  };
}

function useItem(guildId, userId, itemName) {
  const user = getUser(guildId, userId);
  const needle = String(itemName || '').trim().toLowerCase();
  const matchedKey = Object.keys(user.inventory).find((k) => k.toLowerCase() === needle && user.inventory[k] > 0);
  if (!matchedKey) {
    throw new Error(`Anda tidak memiliki barang "${itemName}" di inventaris.`);
  }

  user.inventory[matchedKey] -= 1;
  const remainingQty = user.inventory[matchedKey];
  if (remainingQty <= 0) delete user.inventory[matchedKey];

  let effect = `Barang **${matchedKey}** berhasil digunakan!`;
  let bonusCoins = 0;

  if (/box|peti|mystery|chest|gacha/i.test(matchedKey)) {
    bonusCoins = crypto.randomInt(200, 900);
    user.balance += bonusCoins;
    effect = `🎁 Membuka **${matchedKey}** dan menemukan **+${bonusCoins.toLocaleString('id-ID')} Koin**!`;
    recordTransaction({
      guildId,
      receiverId: userId,
      amount: bonusCoins,
      type: 'RPG_USE',
      description: `Hadiah dari membuka ${matchedKey}`,
    });
  } else if (/potion|elixir|energi|energy/i.test(matchedKey)) {
    user.lastWork = 0;
    effect = '⚡ Cooldown `/eco work` Anda langsung di-reset! Anda bisa langsung bekerja lagi.';
  }

  scheduleSave();
  return {
    itemName: matchedKey,
    effect,
    remainingQty: Math.max(0, remainingQty),
    bonusCoins,
    newWallet: user.balance,
  };
}

function getLeaderboard(guildId, limit = 10, type = 'total') {
  const data = loadEconomy();
  const prefix = `${guildId}_`;
  const rows = [];

  for (const [key, u] of Object.entries(data.users)) {
    if (!key.startsWith(prefix)) continue;
    const userId = key.slice(prefix.length);
    const wallet = Math.max(0, Math.floor(Number(u.balance) || 0));
    const bank = Math.max(0, Math.floor(Number(u.bank) || 0));
    rows.push({ userId, wallet, bank, total: wallet + bank });
  }

  rows.sort((a, b) => {
    if (type === 'wallet') return b.wallet - a.wallet;
    if (type === 'bank') return b.bank - a.bank;
    return b.total - a.total;
  });

  return rows.slice(0, limit).map((r, i) => ({ rank: i + 1, ...r }));
}

function getTransactionHistory(guildId, userId = null, limit = 10) {
  const data = loadEconomy();
  const filtered = data.transactions.filter((tx) => {
    if (tx.guildId !== guildId) return false;
    if (!userId) return true;
    return tx.senderId === userId || tx.receiverId === userId;
  });
  return filtered.slice(-Math.max(1, limit)).reverse();
}

function adminAdjust({ guildId, targetId, adminId, type, amount, reason = '', idempotencyKey = null }) {
  const qty = Math.max(0, Math.floor(Number(amount) || 0));
  const user = getUser(guildId, targetId);

  if (type === 'set') {
    const diff = qty - user.balance;
    user.balance = qty;
    recordTransaction({
      guildId,
      senderId: diff < 0 ? targetId : adminId,
      receiverId: diff >= 0 ? targetId : null,
      amount: Math.abs(diff),
      type: 'ADMIN_ADJUST',
      description: reason || `Admin mengatur saldo ke ${qty.toLocaleString('id-ID')} Koin`,
      idempotencyKey,
    });
    scheduleSave();
    return { wallet: user.balance, bank: user.bank, total: user.balance + user.bank };
  }

  const signed = type === 'remove' ? -qty : qty;
  if (signed < 0 && user.balance + signed < 0) {
    user.balance = 0;
  } else {
    user.balance += signed;
  }

  recordTransaction({
    guildId,
    senderId: signed < 0 ? targetId : adminId,
    receiverId: signed > 0 ? targetId : null,
    amount: qty,
    type: signed >= 0 ? 'ADMIN_ADD' : 'ADMIN_REMOVE',
    description: reason || (signed >= 0 ? 'Penambahan saldo oleh Admin' : 'Pengurangan saldo oleh Admin'),
    idempotencyKey,
  });
  scheduleSave();
  return { wallet: user.balance, bank: user.bank, total: user.balance + user.bank };
}

module.exports = {
  STARTING_BALANCE,
  getUser,
  getAccount,
  modifyBalance,
  addBalance,
  removeBalance,
  claimDaily,
  claimWeekly,
  work,
  deposit,
  withdraw,
  transferBalance,
  getShopItems,
  addShopItem,
  removeShopItem,
  buyItem,
  useItem,
  getLeaderboard,
  getTransactionHistory,
  adminAdjust,
  flushEconomySync,
};
