const fs = require('fs');
const path = require('path');
const economyService = require('./economyService.js');

const ECON_FILE = path.join(__dirname, '..', 'data', 'economy.json');
const ECON_BAK = path.join(__dirname, '..', 'data', 'economy.json.bak');

let econCache = null;

function loadEconomy() {
  if (econCache) return econCache;

  try {
    if (!fs.existsSync(ECON_FILE)) {
      const defaultData = { users: {}, shop: [] };
      fs.writeFileSync(ECON_FILE, JSON.stringify(defaultData, null, 2), 'utf-8');
      econCache = defaultData;
    } else {
      const raw = fs.readFileSync(ECON_FILE, 'utf-8');
      econCache = JSON.parse(raw || '{"users":{},"shop":[]}');
    }
  } catch (err) {
    if (fs.existsSync(ECON_BAK)) {
      try {
        econCache = JSON.parse(fs.readFileSync(ECON_BAK, 'utf-8') || '{"users":{},"shop":[]}');
      } catch (_) {
        econCache = { users: {}, shop: [] };
      }
    } else {
      econCache = { users: {}, shop: [] };
    }
  }

  if (!econCache.users) econCache.users = {};
  if (!econCache.shop) econCache.shop = [];

  return econCache;
}

let saveTimeout = null;
function scheduleSave() {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(async () => {
    try {
      const dataStr = JSON.stringify(econCache || { users: {}, shop: [] }, null, 2);
      await fs.promises.writeFile(ECON_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(ECON_BAK, dataStr, 'utf-8').catch(() => {});
    } catch (err) {
      console.error('[ECONOMY SAVE ERROR]', err);
    }
  }, 200);
}

function getUser(guildId, userId) {
  const data = loadEconomy();
  const key = `${guildId}_${userId}`;
  if (!data.users[key]) {
    data.users[key] = {
      balance: 0,
      bank: 0,
      lastDaily: 0,
      inventory: {}
    };
    scheduleSave();
  }
  return data.users[key];
}

function addBalance(guildId, userId, amount) {
  const user = getUser(guildId, userId);
  user.balance += amount;
  scheduleSave();

  // Sinkronkan ke Database Atomik secara konsisten
  economyService.modifyBalance({
    guildId,
    userId,
    amount,
    type: 'ADMIN_ADJUST',
    targetField: 'wallet',
    description: 'Sinkronisasi saldo addBalance'
  }).catch((err) => {
    console.error(`[EconomyManager] Gagal sinkronisasi addBalance DB (${userId}):`, err.message);
  });

  return user.balance;
}

function removeBalance(guildId, userId, amount) {
  const user = getUser(guildId, userId);
  if (user.balance < amount) return false;
  user.balance -= amount;
  scheduleSave();

  // Sinkronkan ke Database Atomik secara konsisten
  economyService.modifyBalance({
    guildId,
    userId,
    amount: -amount,
    type: 'ADMIN_ADJUST',
    targetField: 'wallet',
    description: 'Sinkronisasi saldo removeBalance'
  }).catch((err) => {
    console.error(`[EconomyManager] Gagal sinkronisasi removeBalance DB (${userId}):`, err.message);
  });

  return true;
}

function claimDaily(guildId, userId, rewardAmount = 500) {
  const user = getUser(guildId, userId);
  const now = Date.now();
  const oneDay = 24 * 60 * 60 * 1000;

  if (now - (user.lastDaily || 0) < oneDay) {
    const remaining = oneDay - (now - user.lastDaily);
    return { success: false, remaining };
  }

  user.balance = (user.balance || 0) + rewardAmount;
  user.lastDaily = now;
  scheduleSave();

  // Sinkronkan ke Database Atomik
  economyService.claimDaily(guildId, userId, rewardAmount).catch((err) => {
    console.error(`[EconomyManager] Gagal sinkronisasi claimDaily DB (${userId}):`, err.message);
  });

  return { success: true, newBalance: user.balance, reward: rewardAmount };
}

function getShopItems(guildId) {
  const data = loadEconomy();
  return data.shop.filter(item => item.guildId === guildId);
}

function addShopItem(guildId, name, description, price, type = 'role', roleId = null) {
  const data = loadEconomy();
  const id = Date.now().toString(36);
  data.shop.push({ id, guildId, name, description, price, type, roleId });
  scheduleSave();

  // Sinkronkan ke Database Toko
  economyService.addShopItem(guildId, {
    name,
    description,
    price,
    roleRewardId: roleId,
    stock: -1
  }).catch((err) => {
    console.error(`[EconomyManager] Gagal sinkronisasi addShopItem DB:`, err.message);
  });

  return id;
}

function buyItem(guildId, userId, itemId) {
  const data = loadEconomy();
  const item = data.shop.find(i => (i.id === itemId || i.name === itemId) && i.guildId === guildId);
  if (!item) return { success: false, reason: 'not_found' };

  const user = getUser(guildId, userId);
  if (user.balance < item.price) return { success: false, reason: 'insufficient_funds', required: item.price };

  user.balance -= item.price;
  
  if (!user.inventory[item.id]) user.inventory[item.id] = 0;
  user.inventory[item.id] += 1;
  
  scheduleSave();

  // Sinkronkan transaksi pembelian ke Database Atomik
  economyService.buyItem(guildId, userId, item.name).catch((err) => {
    console.error(`[EconomyManager] Gagal sinkronisasi buyItem DB:`, err.message);
  });

  return { success: true, item };
}

function transferBalance(guildId, fromUserId, toUserId, amount) {
  if (!amount || amount <= 0) return { success: false, reason: 'invalid_amount' };
  if (fromUserId === toUserId) return { success: false, reason: 'self_transfer' };

  const sender = getUser(guildId, fromUserId);
  if (sender.balance < amount) return { success: false, reason: 'insufficient_funds', balance: sender.balance };

  const recipient = getUser(guildId, toUserId);
  sender.balance -= amount;
  recipient.balance += amount;

  scheduleSave();

  // Eksekusi atomik pada Database Relasional (Single Atomic Transaction)
  economyService.transfer({
    guildId,
    senderId: fromUserId,
    receiverId: toUserId,
    amount
  }).catch((err) => {
    console.error(`[EconomyManager] Gagal sinkronisasi transfer DB:`, err.message);
  });

  return { success: true, newSenderBalance: sender.balance, newRecipientBalance: recipient.balance, amount };
}

module.exports = {
  getUser,
  addBalance,
  removeBalance,
  claimDaily,
  getShopItems,
  addShopItem,
  buyItem,
  transferBalance,
  economyService,
};
