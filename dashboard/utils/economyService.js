/**
 * Database-Backed Economy & RPG Service
 * Menyediakan transaksi atomik via prisma.$transaction, ledger yang dapat diaudit,
 * pencegahan double spending dengan idempotency key, validasi saldo ketat,
 * sistem toko, inventaris, papan peringkat (leaderboard), riwayat transaksi, dan RPG mechanics.
 */

const crypto = require('crypto');
const { prisma } = require('./db/prismaClient');
const eventBus = require('./integrations/eventBus');

class EconomyService {
  /**
   * Mengambil atau membuat akun ekonomi anggota server
   * @param {string} guildId
   * @param {string} userId
   */
  async getAccount(guildId, userId) {
    if (!guildId || !userId) throw new Error('[EconomyService] guildId and userId are required');

    // Pastikan Guild terdaftar di DB
    await prisma.guild.upsert({
      where: { id: guildId },
      update: {},
      create: { id: guildId }
    });

    let account = await prisma.economyAccount.findUnique({
      where: {
        guildId_userId: {
          guildId,
          userId
        }
      }
    });

    if (!account) {
      account = await prisma.economyAccount.create({
        data: {
          guildId,
          userId,
          wallet: 0n,
          bank: 0n,
          lastDaily: 0n,
          lastWeekly: 0n,
          lastWork: 0n,
          inventoryJson: '{}'
        }
      });
    }

    return {
      id: account.id,
      guildId: account.guildId,
      userId: account.userId,
      wallet: Number(account.wallet),
      bank: Number(account.bank),
      total: Number(account.wallet + account.bank),
      lastDaily: Number(account.lastDaily),
      lastWeekly: Number(account.lastWeekly),
      lastWork: Number(account.lastWork),
      inventory: JSON.parse(account.inventoryJson || '{}')
    };
  }

  /**
   * Menambah atau mengurangi saldo secara atomik dengan idempotency key
   * @param {Object} params
   * @param {string} params.guildId
   * @param {string} params.userId
   * @param {number} params.amount - Positif untuk tambah, negatif untuk kurangi
   * @param {string} params.type - DAILY, WEEKLY, WORK, TRANSFER, DEPOSIT, WITHDRAW, SHOP_BUY, ADMIN_ADJUST
   * @param {string} [params.targetField='wallet'] - 'wallet' atau 'bank'
   * @param {string} [params.description]
   * @param {string} [params.idempotencyKey]
   */
  async modifyBalance({
    guildId,
    userId,
    amount,
    type,
    targetField = 'wallet',
    description = '',
    idempotencyKey = null
  }) {
    if (amount === 0 || isNaN(amount)) {
      throw new Error('Jumlah koin tidak boleh nol atau bukan angka.');
    }

    const key = idempotencyKey || `tx_${guildId}_${userId}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const delta = BigInt(amount);

    const result = await prisma.$transaction(async (tx) => {
      // 1. Cek apakah transaksi sudah pernah diproses (Idempotency)
      const existingTx = await tx.economyTransaction.findUnique({
        where: { idempotencyKey: key }
      });
      if (existingTx) {
        console.warn(`[EconomyService] Idempotency key '${key}' sudah ada. Melewati proses ganda.`);
        return { idempotencyReused: true, transaction: existingTx };
      }

      // 2. Ambil akun saat ini
      let account = await tx.economyAccount.findUnique({
        where: {
          guildId_userId: { guildId, userId }
        }
      });

      if (!account) {
        account = await tx.economyAccount.create({
          data: { guildId, userId, wallet: 0n, bank: 0n }
        });
      }

      const currentBalance = targetField === 'bank' ? account.bank : account.wallet;
      const newBalance = currentBalance + delta;

      // 3. Cegah saldo negatif
      if (newBalance < 0n) {
        throw new Error(`Saldo ${targetField} tidak mencukupi (Tersedia: ${currentBalance}, Dibutuhkan: ${Math.abs(amount)}).`);
      }

      // 4. Update akun
      const updateData = {};
      updateData[targetField] = newBalance;

      const updatedAccount = await tx.economyAccount.update({
        where: {
          guildId_userId: { guildId, userId }
        },
        data: updateData
      });

      // 5. Catat riwayat transaksi (Auditable Ledger)
      const recordedTx = await tx.economyTransaction.create({
        data: {
          idempotencyKey: key,
          guildId,
          senderId: delta < 0n ? userId : null,
          receiverId: delta > 0n ? userId : null,
          amount: delta < 0n ? -delta : delta,
          type: type.toUpperCase(),
          description
        }
      });

      return {
        success: true,
        account: {
          wallet: Number(updatedAccount.wallet),
          bank: Number(updatedAccount.bank),
          newBalance: Number(newBalance)
        },
        transaction: recordedTx
      };
    });

    if (result && result.success) {
      try {
        eventBus.emitDomainEvent('ECONOMY_TRANSACTION', {
          guildId,
          userId,
          amount,
          type: type.toUpperCase(),
          target: targetField,
          description
        });
      } catch (_) {}
    }

    return result;
  }

  /**
   * Transfer saldo antar pengguna secara atomik
   * @param {Object} params
   * @param {string} params.guildId
   * @param {string} params.senderId
   * @param {string} params.receiverId
   * @param {number} params.amount
   * @param {string} [params.idempotencyKey]
   */
  async transfer({ guildId, senderId, receiverId, amount, idempotencyKey = null }) {
    if (senderId === receiverId) {
      throw new Error('Anda tidak dapat mengirim koin ke diri sendiri.');
    }
    if (!amount || isNaN(amount) || amount <= 0 || !Number.isInteger(amount)) {
      throw new Error('Jumlah koin yang dikirim harus berupa bilangan bulat positif lebih besar dari 0.');
    }

    const delta = BigInt(amount);
    const key = idempotencyKey || `tx_trf_${guildId}_${senderId}_${receiverId}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const result = await prisma.$transaction(async (tx) => {
      // Cek idempotency
      const existingTx = await tx.economyTransaction.findUnique({
        where: { idempotencyKey: key }
      });
      if (existingTx) {
        return { idempotencyReused: true, transaction: existingTx };
      }

      // Ambil dan validasi saldo pengirim
      let sender = await tx.economyAccount.findUnique({
        where: { guildId_userId: { guildId, userId: senderId } }
      });
      if (!sender || sender.wallet < delta) {
        throw new Error('Saldo dompet Anda tidak mencukupi untuk melakukan transfer ini.');
      }

      // Ambil atau buat penerima
      let receiver = await tx.economyAccount.findUnique({
        where: { guildId_userId: { guildId, userId: receiverId } }
      });
      if (!receiver) {
        receiver = await tx.economyAccount.create({
          data: { guildId, userId: receiverId, wallet: 0n, bank: 0n }
        });
      }

      // Kurangi dari pengirim
      const updatedSender = await tx.economyAccount.update({
        where: { guildId_userId: { guildId, userId: senderId } },
        data: { wallet: sender.wallet - delta }
      });

      // Tambah ke penerima
      const updatedReceiver = await tx.economyAccount.update({
        where: { guildId_userId: { guildId, userId: receiverId } },
        data: { wallet: receiver.wallet + delta }
      });

      // Catat transaksi di ledger
      const recordedTx = await tx.economyTransaction.create({
        data: {
          idempotencyKey: key,
          guildId,
          senderId,
          receiverId,
          amount: delta,
          type: 'TRANSFER',
          description: `Transfer ${amount} koin dari ${senderId} ke ${receiverId}`
        }
      });

      return {
        success: true,
        senderWallet: Number(updatedSender.wallet),
        receiverWallet: Number(updatedReceiver.wallet),
        transaction: recordedTx
      };
    });

    if (result && result.success) {
      try {
        eventBus.emitDomainEvent('ECONOMY_TRANSACTION', {
          guildId,
          senderId,
          receiverId,
          amount,
          type: 'TRANSFER',
          description: `Transfer ${amount} koin dari ${senderId} ke ${receiverId}`
        });
      } catch (_) {}
    }

    return result;
  }

  /**
   * Setor koin dari Dompet ke Bank (Deposit) secara atomik
   */
  async deposit(guildId, userId, amount, idempotencyKey = null) {
    if (!amount || isNaN(amount) || amount <= 0 || !Number.isInteger(amount)) {
      throw new Error('Jumlah deposit harus berupa bilangan bulat positif lebih besar dari 0.');
    }
    const delta = BigInt(amount);
    const key = idempotencyKey || `tx_dep_${guildId}_${userId}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const result = await prisma.$transaction(async (tx) => {
      const existingTx = await tx.economyTransaction.findUnique({
        where: { idempotencyKey: key }
      });
      if (existingTx) {
        return { idempotencyReused: true, transaction: existingTx };
      }

      const acc = await tx.economyAccount.findUnique({
        where: { guildId_userId: { guildId, userId } }
      });
      if (!acc || acc.wallet < delta) {
        throw new Error('Uang tunai di dompet Anda tidak mencukupi untuk disetor.');
      }

      const updated = await tx.economyAccount.update({
        where: { guildId_userId: { guildId, userId } },
        data: {
          wallet: acc.wallet - delta,
          bank: acc.bank + delta
        }
      });

      const txRecord = await tx.economyTransaction.create({
        data: {
          idempotencyKey: key,
          guildId,
          senderId: userId,
          receiverId: userId,
          amount: delta,
          type: 'DEPOSIT',
          description: `Setor tunai ${amount} koin dari dompet ke tabungan bank`
        }
      });

      return {
        success: true,
        wallet: Number(updated.wallet),
        bank: Number(updated.bank),
        transaction: txRecord
      };
    });

    if (result && result.success) {
      try {
        eventBus.emitDomainEvent('ECONOMY_TRANSACTION', {
          guildId,
          userId,
          amount,
          type: 'DEPOSIT',
          description: `Setor tunai ${amount} koin dari dompet ke tabungan bank`
        });
      } catch (_) {}
    }

    return result;
  }

  /**
   * Tarik koin dari Bank ke Dompet (Withdraw) secara atomik
   */
  async withdraw(guildId, userId, amount, idempotencyKey = null) {
    if (!amount || isNaN(amount) || amount <= 0 || !Number.isInteger(amount)) {
      throw new Error('Jumlah penarikan harus berupa bilangan bulat positif lebih besar dari 0.');
    }
    const delta = BigInt(amount);
    const key = idempotencyKey || `tx_wd_${guildId}_${userId}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const result = await prisma.$transaction(async (tx) => {
      const existingTx = await tx.economyTransaction.findUnique({
        where: { idempotencyKey: key }
      });
      if (existingTx) {
        return { idempotencyReused: true, transaction: existingTx };
      }

      const acc = await tx.economyAccount.findUnique({
        where: { guildId_userId: { guildId, userId } }
      });
      if (!acc || acc.bank < delta) {
        throw new Error('Saldo di bank Anda tidak mencukupi untuk ditarik.');
      }

      const updated = await tx.economyAccount.update({
        where: { guildId_userId: { guildId, userId } },
        data: {
          wallet: acc.wallet + delta,
          bank: acc.bank - delta
        }
      });

      const txRecord = await tx.economyTransaction.create({
        data: {
          idempotencyKey: key,
          guildId,
          senderId: userId,
          receiverId: userId,
          amount: delta,
          type: 'WITHDRAW',
          description: `Tarik tunai ${amount} koin dari bank ke dompet tunai`
        }
      });

      return {
        success: true,
        wallet: Number(updated.wallet),
        bank: Number(updated.bank),
        transaction: txRecord
      };
    });

    if (result && result.success) {
      try {
        eventBus.emitDomainEvent('ECONOMY_TRANSACTION', {
          guildId,
          userId,
          amount,
          type: 'WITHDRAW',
          description: `Tarik tunai ${amount} koin dari bank ke dompet tunai`
        });
      } catch (_) {}
    }

    return result;
  }

  /**
   * Klaim Hadiah Harian (Daily Reward) secara atomik
   */
  async claimDaily(guildId, userId, rewardAmount = 500, idempotencyKey = null) {
    const acc = await this.getAccount(guildId, userId);
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;

    if (now - acc.lastDaily < oneDayMs) {
      const remaining = oneDayMs - (now - acc.lastDaily);
      return { success: false, remaining };
    }

    const key = idempotencyKey || `daily_${guildId}_${userId}_${Math.floor(now / oneDayMs)}`;

    const res = await prisma.$transaction(async (tx) => {
      const existingTx = await tx.economyTransaction.findUnique({
        where: { idempotencyKey: key }
      });
      if (existingTx) {
        return { idempotencyReused: true, transaction: existingTx };
      }

      const updated = await tx.economyAccount.update({
        where: { guildId_userId: { guildId, userId } },
        data: {
          wallet: BigInt(acc.wallet) + BigInt(rewardAmount),
          lastDaily: BigInt(now)
        }
      });

      const txRecord = await tx.economyTransaction.create({
        data: {
          idempotencyKey: key,
          guildId,
          receiverId: userId,
          amount: BigInt(rewardAmount),
          type: 'DAILY',
          description: `Klaim hadiah harian sebesar ${rewardAmount} koin`
        }
      });

      return {
        success: true,
        newBalance: Number(updated.wallet),
        reward: rewardAmount,
        transaction: txRecord
      };
    });

    if (res && res.success) {
      try {
        eventBus.emitDomainEvent('ECONOMY_TRANSACTION', {
          guildId,
          userId,
          amount: rewardAmount,
          type: 'DAILY',
          description: `Klaim hadiah harian sebesar ${rewardAmount} koin`
        });
      } catch (_) {}
    }

    return res;
  }

  /**
   * Klaim Hadiah Mingguan (Weekly Reward) secara atomik
   */
  async claimWeekly(guildId, userId, rewardAmount = 3000, idempotencyKey = null) {
    const acc = await this.getAccount(guildId, userId);
    const now = Date.now();
    const oneWeekMs = 7 * 24 * 60 * 60 * 1000;

    if (now - acc.lastWeekly < oneWeekMs) {
      const remaining = oneWeekMs - (now - acc.lastWeekly);
      return { success: false, remaining };
    }

    const key = idempotencyKey || `weekly_${guildId}_${userId}_${Math.floor(now / oneWeekMs)}`;

    const res = await prisma.$transaction(async (tx) => {
      const existingTx = await tx.economyTransaction.findUnique({
        where: { idempotencyKey: key }
      });
      if (existingTx) {
        return { idempotencyReused: true, transaction: existingTx };
      }

      const updated = await tx.economyAccount.update({
        where: { guildId_userId: { guildId, userId } },
        data: {
          wallet: BigInt(acc.wallet) + BigInt(rewardAmount),
          lastWeekly: BigInt(now)
        }
      });

      const txRecord = await tx.economyTransaction.create({
        data: {
          idempotencyKey: key,
          guildId,
          receiverId: userId,
          amount: BigInt(rewardAmount),
          type: 'WEEKLY',
          description: `Klaim hadiah mingguan sebesar ${rewardAmount} koin`
        }
      });

      return {
        success: true,
        newBalance: Number(updated.wallet),
        reward: rewardAmount,
        transaction: txRecord
      };
    });

    if (res && res.success) {
      try {
        eventBus.emitDomainEvent('ECONOMY_TRANSACTION', {
          guildId,
          userId,
          amount: rewardAmount,
          type: 'WEEKLY',
          description: `Klaim hadiah mingguan sebesar ${rewardAmount} koin`
        });
      } catch (_) {}
    }

    return res;
  }

  /**
   * Bekerja untuk mendapatkan koin (Work Command) secara atomik
   */
  async work(guildId, userId, idempotencyKey = null) {
    const acc = await this.getAccount(guildId, userId);
    const now = Date.now();
    const cooldownMs = 60 * 60 * 1000; // 1 Jam

    if (now - acc.lastWork < cooldownMs) {
      const remaining = cooldownMs - (now - acc.lastWork);
      return { success: false, remaining };
    }

    const earned = Math.floor(Math.random() * (350 - 100 + 1)) + 100;
    const key = idempotencyKey || `work_${guildId}_${userId}_${now}_${crypto.randomBytes(4).toString('hex')}`;

    const res = await prisma.$transaction(async (tx) => {
      const existingTx = await tx.economyTransaction.findUnique({
        where: { idempotencyKey: key }
      });
      if (existingTx) {
        return { idempotencyReused: true, transaction: existingTx };
      }

      const updated = await tx.economyAccount.update({
        where: { guildId_userId: { guildId, userId } },
        data: {
          wallet: BigInt(acc.wallet) + BigInt(earned),
          lastWork: BigInt(now)
        }
      });

      const txRecord = await tx.economyTransaction.create({
        data: {
          idempotencyKey: key,
          guildId,
          receiverId: userId,
          amount: BigInt(earned),
          type: 'WORK',
          description: `Bekerja dan memperoleh gaji sebesar ${earned} koin`
        }
      });

      return {
        success: true,
        earned,
        newBalance: Number(updated.wallet),
        transaction: txRecord
      };
    });

    if (res && res.success) {
      try {
        eventBus.emitDomainEvent('ECONOMY_TRANSACTION', {
          guildId,
          userId,
          amount: res.earned,
          type: 'WORK',
          description: `Bekerja dan memperoleh gaji sebesar ${res.earned} koin`
        });
      } catch (_) {}
    }

    return res;
  }

  // ==========================================
  // SISTEM TOKO (SHOP) & INVENTARIS (INVENTORY)
  // ==========================================

  /**
   * Mengambil daftar barang yang dijual di toko server
   * @param {string} guildId
   */
  async getShopItems(guildId) {
    const items = await prisma.shopItem.findMany({
      where: { guildId, active: true }
    });

    return items.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      price: Number(item.price),
      roleRewardId: item.roleRewardId,
      stock: item.stock
    }));
  }

  /**
   * Menambahkan atau memperbarui barang di toko server
   */
  async addShopItem(guildId, { name, description, price, roleRewardId = null, stock = -1 }) {
    return prisma.shopItem.upsert({
      where: {
        guildId_name: { guildId, name }
      },
      update: {
        description,
        price: BigInt(price),
        roleRewardId,
        stock,
        active: true
      },
      create: {
        guildId,
        name,
        description,
        price: BigInt(price),
        roleRewardId,
        stock,
        active: true
      }
    });
  }

  /**
   * Menghapus barang dari toko server
   */
  async removeShopItem(guildId, name) {
    return prisma.shopItem.deleteMany({
      where: {
        guildId,
        name
      }
    });
  }

  /**
   * Membeli barang dari toko server secara aman dan atomik
   */
  async buyItem(guildId, userId, itemNameOrId, idempotencyKey = null) {
    const key = idempotencyKey || `buy_${guildId}_${userId}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const result = await prisma.$transaction(async (tx) => {
      const existingTx = await tx.economyTransaction.findUnique({
        where: { idempotencyKey: key }
      });
      if (existingTx) {
        return { idempotencyReused: true, transaction: existingTx };
      }

      const item = await tx.shopItem.findFirst({
        where: {
          guildId,
          OR: [{ id: itemNameOrId }, { name: itemNameOrId }],
          active: true
        }
      });

      if (!item) {
        throw new Error(`Barang '${itemNameOrId}' tidak ditemukan di toko server ini.`);
      }

      if (item.stock !== -1 && item.stock <= 0) {
        throw new Error(`Stok barang '${item.name}' telah habis!`);
      }

      let acc = await tx.economyAccount.findUnique({
        where: { guildId_userId: { guildId, userId } }
      });

      if (!acc) {
        acc = await tx.economyAccount.create({
          data: { guildId, userId, wallet: 0n, bank: 0n }
        });
      }

      if (acc.wallet < item.price) {
        throw new Error(`Saldo dompet Anda tidak mencukupi (Harga: ${item.price} koin, Saldo: ${acc.wallet} koin).`);
      }

      // Kurangi saldo
      const updatedAcc = await tx.economyAccount.update({
        where: { guildId_userId: { guildId, userId } },
        data: { wallet: acc.wallet - item.price }
      });

      // Kurangi stok jika tidak unlimited
      if (item.stock > 0) {
        await tx.shopItem.update({
          where: { id: item.id },
          data: { stock: item.stock - 1 }
        });
      }

      // Perbarui inventaris pengguna
      const inventory = JSON.parse(acc.inventoryJson || '{}');
      inventory[item.name] = (inventory[item.name] || 0) + 1;

      await tx.economyAccount.update({
        where: { guildId_userId: { guildId, userId } },
        data: { inventoryJson: JSON.stringify(inventory) }
      });

      // Catat transaksi di ledger
      const txRecord = await tx.economyTransaction.create({
        data: {
          idempotencyKey: key,
          guildId,
          senderId: userId,
          amount: item.price,
          type: 'SHOP_BUY',
          description: `Membeli item '${item.name}' seharga ${item.price} koin`
        }
      });

      return {
        success: true,
        item: {
          id: item.id,
          name: item.name,
          price: Number(item.price),
          roleRewardId: item.roleRewardId
        },
        remainingWallet: Number(updatedAcc.wallet),
        inventory,
        transaction: txRecord
      };
    });

    if (result && result.success && result.item) {
      try {
        eventBus.emitDomainEvent('ECONOMY_TRANSACTION', {
          guildId,
          userId,
          amount: Number(result.item.price),
          type: 'SHOP_BUY',
          itemName: result.item.name,
          description: `Membeli item '${result.item.name}' seharga ${result.item.price} koin`
        });
      } catch (_) {}
    }

    return result;
  }

  /**
   * Mengambil inventaris barang seorang pengguna
   */
  async getUserInventory(guildId, userId) {
    const acc = await this.getAccount(guildId, userId);
    return acc.inventory;
  }

  /**
   * Menggunakan item dari inventaris RPG pengguna secara atomik
   */
  async useItem(guildId, userId, itemName) {
    if (!itemName) throw new Error('Nama item harus diisi.');

    return prisma.$transaction(async (tx) => {
      const acc = await tx.economyAccount.findUnique({
        where: { guildId_userId: { guildId, userId } }
      });

      if (!acc) throw new Error('Akun ekonomi tidak ditemukan.');
      const inventory = JSON.parse(acc.inventoryJson || '{}');

      const matchedName = Object.keys(inventory).find(k => k.toLowerCase() === itemName.toLowerCase());
      if (!matchedName || inventory[matchedName] <= 0) {
        throw new Error(`Anda tidak memiliki '${itemName}' di tas inventaris.`);
      }

      // Kurangi 1 dari inventaris
      inventory[matchedName] -= 1;
      if (inventory[matchedName] <= 0) {
        delete inventory[matchedName];
      }

      let bonusCoins = 0;
      let effectDescription = `Menggunakan 1x ${matchedName}`;

      const lower = matchedName.toLowerCase();
      if (lower.includes('koin') || lower.includes('coin') || lower.includes('pouch') || lower.includes('peti')) {
        bonusCoins = Math.floor(Math.random() * (1000 - 300 + 1)) + 300;
        effectDescription += ` dan membuka hadiah keberuntungan sebesar **${bonusCoins.toLocaleString('id-ID')} Koin**!`;
      } else if (lower.includes('potion') || lower.includes('ramuan')) {
        effectDescription += `! Efek RPG aktif: stamina dan konsentrasi Anda meningkat drastis!`;
      } else {
        effectDescription += `! Item berhasil digunakan.`;
      }

      const updated = await tx.economyAccount.update({
        where: { guildId_userId: { guildId, userId } },
        data: {
          wallet: acc.wallet + BigInt(bonusCoins),
          inventoryJson: JSON.stringify(inventory)
        }
      });

      let txRecord = null;
      if (bonusCoins > 0) {
        txRecord = await tx.economyTransaction.create({
          data: {
            idempotencyKey: `use_${guildId}_${userId}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
            guildId,
            receiverId: userId,
            amount: BigInt(bonusCoins),
            type: 'RPG_USE',
            description: effectDescription
          }
        });
      }

      return {
        success: true,
        itemName: matchedName,
        remainingQty: inventory[matchedName] || 0,
        bonusCoins,
        effect: effectDescription,
        newWallet: Number(updated.wallet),
        inventory,
        transaction: txRecord
      };
    });
  }

  /**
   * Mengambil papan peringkat (Leaderboard) kekayaan koin server
   * @param {string} guildId
   * @param {number} [limit=10]
   * @param {string} [type='total'] - 'total', 'wallet', 'bank'
   */
  async getLeaderboard(guildId, limit = 10, type = 'total') {
    const accounts = await prisma.economyAccount.findMany({
      where: { guildId }
    });

    const parsed = accounts.map(acc => {
      const wallet = Number(acc.wallet);
      const bank = Number(acc.bank);
      return {
        userId: acc.userId,
        wallet,
        bank,
        total: wallet + bank
      };
    });

    const sortField = type === 'wallet' ? 'wallet' : type === 'bank' ? 'bank' : 'total';
    parsed.sort((a, b) => b[sortField] - a[sortField]);

    return parsed.slice(0, Math.min(limit, 50)).map((item, idx) => ({
      rank: idx + 1,
      ...item
    }));
  }

  /**
   * Mengambil riwayat mutasi/transaksi dari ledger yang dapat diaudit
   * @param {string} guildId
   * @param {string} [userId=null]
   * @param {number} [limit=10]
   */
  async getTransactionHistory(guildId, userId = null, limit = 10) {
    const where = { guildId };
    if (userId) {
      where.OR = [
        { senderId: userId },
        { receiverId: userId }
      ];
    }

    const txs = await prisma.economyTransaction.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 50)
    });

    return txs.map(t => ({
      id: t.id,
      idempotencyKey: t.idempotencyKey,
      senderId: t.senderId,
      receiverId: t.receiverId,
      amount: Number(t.amount),
      type: t.type,
      description: t.description,
      createdAt: t.createdAt
    }));
  }

  /**
   * Penyesuaian Saldo oleh Administrator dengan Audit Trail
   */
  async adminAdjust({ guildId, targetId, adminId, type, amount, reason, idempotencyKey = null }) {
    const actionType = type === 'add' ? 'ADMIN_ADD' : 'ADMIN_REMOVE';
    const delta = type === 'add' ? amount : -amount;

    const res = await this.modifyBalance({
      guildId,
      userId: targetId,
      amount: delta,
      type: 'ADMIN_ADJUST',
      targetField: 'wallet',
      description: `Penyesuaian oleh Admin (${adminId}): ${reason || 'Tidak ada alasan'}`,
      idempotencyKey
    });

    await prisma.auditLogEntry.create({
      data: {
        guildId,
        actorId: adminId,
        action: actionType,
        targetId,
        detailsJson: JSON.stringify({ amount, reason, newWallet: res.account.wallet })
      }
    });

    return res;
  }
}

const economyService = new EconomyService();
module.exports = economyService;
