/**
 * Unified Economy & RPG Service Facade
 * Routes all /eco commands, shop, bank, transfer, and audit ledger operations
 * through the single unified wallet in economyManager.js so /eco, /game, /fun,
 * Quests, WordChain, and Chat Drops all share one synchronized coin ecosystem.
 */

const economyManager = require('./economyManager.js');
const eventBus = require('./integrations/eventBus');

class EconomyService {
  async getAccount(guildId, userId) {
    if (!guildId || !userId) throw new Error('[EconomyService] guildId and userId are required');
    return economyManager.getAccount(guildId, userId);
  }

  async modifyBalance({
    guildId,
    userId,
    amount,
    type = 'SYSTEM',
    targetField = 'wallet',
    description = '',
    idempotencyKey = null,
  }) {
    const res = economyManager.modifyBalance({
      guildId,
      userId,
      amount,
      type,
      targetField,
      description,
      idempotencyKey,
    });
    try {
      eventBus.emit?.('ECONOMY_TRANSACTION', { guildId, userId, amount, type, description });
    } catch (_) {}
    return res;
  }

  async transfer({ guildId, senderId, receiverId, amount, idempotencyKey = null }) {
    const res = economyManager.transferBalance(guildId, senderId, receiverId, amount, idempotencyKey);
    if (!res.success) {
      throw new Error(res.error || 'Transfer koin gagal diproses.');
    }
    try {
      eventBus.emit?.('ECONOMY_TRANSACTION', { guildId, senderId, receiverId, amount, type: 'TRANSFER' });
    } catch (_) {}
    return {
      senderWallet: res.senderWallet,
      receiverWallet: res.receiverWallet,
      amount: res.amount,
    };
  }

  async deposit(guildId, userId, amount, idempotencyKey = null) {
    return economyManager.deposit(guildId, userId, amount, idempotencyKey);
  }

  async withdraw(guildId, userId, amount, idempotencyKey = null) {
    return economyManager.withdraw(guildId, userId, amount, idempotencyKey);
  }

  async claimDaily(guildId, userId, rewardAmount = 500, idempotencyKey = null) {
    return economyManager.claimDaily(guildId, userId, rewardAmount, idempotencyKey);
  }

  async claimWeekly(guildId, userId, rewardAmount = 3000, idempotencyKey = null) {
    return economyManager.claimWeekly(guildId, userId, rewardAmount, idempotencyKey);
  }

  async work(guildId, userId, idempotencyKey = null) {
    return economyManager.work(guildId, userId, idempotencyKey);
  }

  async getShopItems(guildId) {
    return economyManager.getShopItems(guildId);
  }

  async addShopItem(guildId, { name, description, price, roleRewardId = null, stock = -1 }) {
    return economyManager.addShopItem(guildId, name, description, price, roleRewardId ? 'role' : 'item', roleRewardId, stock);
  }

  async removeShopItem(guildId, name) {
    return economyManager.removeShopItem(guildId, name);
  }

  async buyItem(guildId, userId, itemNameOrId, idempotencyKey = null) {
    const res = economyManager.buyItem(guildId, userId, itemNameOrId, idempotencyKey);
    if (!res.success) {
      throw new Error(res.error || 'Pembelian barang gagal.');
    }
    return {
      item: res.item,
      remainingWallet: res.remainingWallet,
    };
  }

  async getUserInventory(guildId, userId) {
    const acc = economyManager.getAccount(guildId, userId);
    return acc.inventory || {};
  }

  async useItem(guildId, userId, itemName) {
    return economyManager.useItem(guildId, userId, itemName);
  }

  async getLeaderboard(guildId, limit = 10, type = 'total') {
    return economyManager.getLeaderboard(guildId, limit, type);
  }

  async getTransactionHistory(guildId, userId = null, limit = 10) {
    return economyManager.getTransactionHistory(guildId, userId, limit);
  }

  async adminAdjust({ guildId, targetId, adminId, type, amount, reason = '', idempotencyKey = null }) {
    return economyManager.adminAdjust({ guildId, targetId, adminId, type, amount, reason, idempotencyKey });
  }
}

module.exports = new EconomyService();
