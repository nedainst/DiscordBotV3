const crypto = require('crypto');
const { prisma } = require('./db/prismaClient.js');
const economyService = require('./economyService.js');
const { levelAchievementManager } = require('./levelAchievementManager.js');
const eventBus = require('./integrations/eventBus.js');

// Bank Kata Bahasa Indonesia untuk Mini-Game Tebak Kata
const WORD_BANK = [
  { word: 'KOMPUTER', hint: 'Perangkat elektronik untuk mengolah data dan komputasi.', category: 'Teknologi' },
  { word: 'ALGORITMA', hint: 'Langkah logis dan sistematis dalam pemecahan masalah.', category: 'Teknologi' },
  { word: 'NUSANTARA', hint: 'Istilah sebutan kesatuan kepulauan di Indonesia.', category: 'Geografi' },
  { word: 'INTEGRITAS', hint: 'Prinsip kejujuran dan konsistensi moral yang tinggi.', category: 'Karakter' },
  { word: 'BINTANG', hint: 'Benda langit yang mampu memancarkan cahayanya sendiri.', category: 'Astronomi' },
  { word: 'KREATIF', hint: 'Kemampuan dalam menciptakan atau melahirkan gagasan baru.', category: 'Karakter' },
  { word: 'SAMUDERA', hint: 'Laut luas yang membentang di permukaan bumi.', category: 'Geografi' },
  { word: 'GRAVITASI', hint: 'Gaya tarik alami yang menarik semua benda bermassa.', category: 'Sains' },
  { word: 'ROBOTIKA', hint: 'Cabang teknologi yang merancang dan membuat mesin otomatis.', category: 'Sains' },
  { word: 'PRAMBORS', hint: 'Siaran audio radio legendaris.', category: 'Media' },
];

// Active Word Guess Sessions: channelId -> sessionData
const activeWordGuessSessions = new Map();

// Default Quest Templates
const DEFAULT_QUESTS = [
  {
    questId: 'DAILY_CHAT_10',
    category: 'DAILY',
    target: 10,
    rewardCoins: 100n,
    rewardXp: 50n,
    description: 'Kirim 10 pesan obrolan di server.',
  },
  {
    questId: 'DAILY_PLAY_GAME',
    category: 'DAILY',
    target: 3,
    rewardCoins: 150n,
    rewardXp: 75n,
    description: 'Bermain mini-game tebak kata atau game lainnya sebanyak 3 kali.',
  },
  {
    questId: 'DAILY_CRAFT',
    category: 'DAILY',
    target: 1,
    rewardCoins: 200n,
    rewardXp: 100n,
    description: 'Selesaikan 1 kali pembuatan item (crafting) resep RPG.',
  },
];

class RpgCraftingManager {
  // -----------------------------------------------------------------
  // 1. MINI-GAME TEBAK KATA (WORD GUESS)
  // -----------------------------------------------------------------

  /**
   * Mengacak huruf dari kata untuk anagram
   */
  scrambleWord(word) {
    const chars = word.split('');
    for (let i = chars.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    // Pastikan tidak sama persis dengan kata asli jika panjang > 3
    const scrambled = chars.join('');
    if (scrambled === word && word.length > 3) {
      return this.scrambleWord(word);
    }
    return scrambled;
  }

  /**
   * Memulai sesi permainan tebak kata di sebuah channel
   */
  startWordGuess(channelId, { guildId, startedBy }) {
    if (activeWordGuessSessions.has(channelId)) {
      return { success: false, reason: 'ALREADY_ACTIVE', message: 'Masih ada permainan tebak kata yang sedang berlangsung di saluran ini!' };
    }

    const item = WORD_BANK[crypto.randomInt(0, WORD_BANK.length)];
    const scrambled = this.scrambleWord(item.word);

    const session = {
      guildId,
      channelId,
      startedBy,
      word: item.word,
      hint: item.hint,
      category: item.category,
      scrambled,
      rewardCoins: 50,
      rewardXp: 30,
      startedAt: Date.now(),
      attemptsCount: 0,
    };

    activeWordGuessSessions.set(channelId, session);

    return {
      success: true,
      scrambled,
      hint: item.hint,
      category: item.category,
      wordLength: item.word.length,
      rewardCoins: session.rewardCoins,
      rewardXp: session.rewardXp,
    };
  }

  /**
   * Mengambil sesi aktif di sebuah channel
   */
  getWordGuessSession(channelId) {
    return activeWordGuessSessions.get(channelId) || null;
  }

  /**
   * Mengirim tebakan kata dari pemain
   */
  async submitGuess(channelId, userId, rawGuess) {
    const session = activeWordGuessSessions.get(channelId);
    if (!session) {
      return { success: false, reason: 'NO_SESSION', message: 'Tidak ada permainan aktif.' };
    }

    const cleanGuess = (rawGuess || '').trim().toUpperCase();
    session.attemptsCount++;

    if (cleanGuess === session.word) {
      // TEBAKAN BENAR!
      activeWordGuessSessions.delete(channelId);

      // Berikan koin ekonomi & XP secara atomik
      await economyService.modifyBalance({
        guildId: session.guildId,
        userId,
        amount: session.rewardCoins,
        type: 'GAME_REWARD',
        description: `Hadiah Menang Tebak Kata (${session.word})`,
        idempotencyKey: `wordguess_${session.startedAt}_${userId}`,
      });

      await levelAchievementManager.awardXp({
        guildId: session.guildId,
        userId,
        amount: session.rewardXp,
        source: 'admin',
        cooldownMs: 0,
      });

      // Catat progress quest
      await this.recordQuestActivity(session.guildId, userId, 'PLAY_GAME', 1);

      eventBus.emitDomainEvent('GAME_WIN', {
        guildId: session.guildId,
        userId,
        game: 'TEBAK_KATA',
        word: session.word,
        rewardCoins: session.rewardCoins,
      });

      return {
        correct: true,
        word: session.word,
        rewardCoins: session.rewardCoins,
        rewardXp: session.rewardXp,
        attemptsCount: session.attemptsCount,
      };
    }

    return {
      correct: false,
      attemptsCount: session.attemptsCount,
    };
  }

  /**
   * Menghentikan paksa sesi permainan di channel
   */
  endWordGuess(channelId) {
    const session = activeWordGuessSessions.get(channelId);
    activeWordGuessSessions.delete(channelId);
    return session;
  }

  // -----------------------------------------------------------------
  // 2. SISTEM CRAFTING RESEP RPG (ACID TRANSACTION)
  // -----------------------------------------------------------------

  /**
   * Mendaftarkan resep crafting baru
   */
  async createRecipe(guildId, {
    resultItem,
    resultCount = 1,
    requiredItems = [], // [{ name: 'Batu Besi', count: 2 }, { name: 'Kayu Ek', count: 1 }]
    costKoin = 0,
  }) {
    if (!resultItem || !Array.isArray(requiredItems) || requiredItems.length === 0) {
      throw new Error('resultItem dan requiredItems wajib diisi!');
    }

    return prisma.craftingRecipe.upsert({
      where: { guildId_resultItem: { guildId, resultItem: resultItem.trim() } },
      update: {
        resultCount: Math.max(1, Number(resultCount) || 1),
        requiredItemsJson: JSON.stringify(requiredItems),
        costKoin: BigInt(Math.max(0, costKoin)),
        active: true,
      },
      create: {
        guildId,
        resultItem: resultItem.trim(),
        resultCount: Math.max(1, Number(resultCount) || 1),
        requiredItemsJson: JSON.stringify(requiredItems),
        costKoin: BigInt(Math.max(0, costKoin)),
        active: true,
      },
    });
  }

  /**
   * Mengambil seluruh daftar resep crafting server
   */
  async getRecipes(guildId) {
    const list = await prisma.craftingRecipe.findMany({
      where: { guildId, active: true },
      orderBy: { resultItem: 'asc' },
    });

    return list.map((r) => ({
      ...r,
      costKoin: Number(r.costKoin),
      requiredItems: JSON.parse(r.requiredItemsJson || '[]'),
    }));
  }

  /**
   * Menghapus resep crafting
   */
  async deleteRecipe(guildId, resultItem) {
    await prisma.craftingRecipe.delete({
      where: { guildId_resultItem: { guildId, resultItem: resultItem.trim() } },
    });
    return true;
  }

  /**
   * Membuat item dari resep menggunakan transaksi atomik (Anti Double-Spending)
   */
  async craftItem(guildId, userId, resultItemName) {
    const recipe = await prisma.craftingRecipe.findUnique({
      where: { guildId_resultItem: { guildId, resultItem: resultItemName.trim() } },
    });

    if (!recipe || !recipe.active) {
      throw new Error(`Resep untuk '${resultItemName}' tidak ditemukan atau tidak aktif.`);
    }

    const requiredItems = JSON.parse(recipe.requiredItemsJson || '[]');
    const costKoin = recipe.costKoin;

    // Transaksi Atomik Database Prisma (ACID)
    const result = await prisma.$transaction(async (tx) => {
      // 1. Ambil akun pengguna
      let account = await tx.economyAccount.findUnique({
        where: { guildId_userId: { guildId, userId } },
      });

      if (!account) {
        account = await tx.economyAccount.create({
          data: { guildId, userId, wallet: 0n, bank: 0n, inventoryJson: '{}' },
        });
      }

      // 2. Validasi saldo koin
      if (account.wallet < costKoin) {
        throw new Error(`Saldo koin tidak mencukupi untuk biaya crafting (Dibutuhkan: ${Number(costKoin)} koin, Saldo: ${Number(account.wallet)} koin).`);
      }

      // 3. Validasi bahan-bahan dalam inventaris
      let inventory = {};
      try {
        inventory = JSON.parse(account.inventoryJson || '{}');
      } catch (_) {}

      for (const req of requiredItems) {
        const userHasCount = inventory[req.name] || 0;
        if (userHasCount < req.count) {
          throw new Error(`Bahan crafting tidak cukup: Anda memerlukan ${req.count}x '${req.name}' (Hanya memiliki ${userHasCount}x).`);
        }
      }

      // 4. Kurangi bahan-bahan dari inventaris
      for (const req of requiredItems) {
        inventory[req.name] -= req.count;
        if (inventory[req.name] <= 0) {
          delete inventory[req.name];
        }
      }

      // 5. Tambahkan item hasil crafting ke inventaris
      inventory[recipe.resultItem] = (inventory[recipe.resultItem] || 0) + recipe.resultCount;

      // 6. Potong koin wallet
      const newWallet = account.wallet - costKoin;

      const updatedAccount = await tx.economyAccount.update({
        where: { guildId_userId: { guildId, userId } },
        data: {
          wallet: newWallet,
          inventoryJson: JSON.stringify(inventory),
        },
      });

      // 7. Catat audit ledger transaksi
      const idemKey = `craft_${Date.now()}_${userId}_${recipe.resultItem}_${crypto.randomBytes(4).toString('hex')}`;
      await tx.economyTransaction.create({
        data: {
          idempotencyKey: idemKey,
          guildId,
          senderId: userId,
          amount: costKoin,
          type: 'CRAFT_COST',
          description: `Biaya pembuatan ${recipe.resultCount}x '${recipe.resultItem}'`,
        },
      });

      return {
        success: true,
        craftedItem: recipe.resultItem,
        count: recipe.resultCount,
        costKoin: Number(costKoin),
        remainingWallet: Number(newWallet),
        inventory,
      };
    });

    // Catat progress quest crafting (di luar transaksi)
    await this.recordQuestActivity(guildId, userId, 'CRAFT', 1).catch(() => {});

    eventBus.emitDomainEvent('ITEM_CRAFTED', {
      guildId,
      userId,
      item: recipe.resultItem,
      count: recipe.resultCount,
      cost: Number(costKoin),
    });

    return result;
  }

  // -----------------------------------------------------------------
  // 3. SISTEM QUEST PENGGUNA
  // -----------------------------------------------------------------

  /**
   * Mengambil seluruh quest aktif pengguna, menginisialisasi default jika belum ada
   */
  async getUserQuests(guildId, userId) {
    let quests = await prisma.userQuest.findMany({
      where: { guildId, userId },
      orderBy: { questId: 'asc' },
    });

    // Pastikan seluruh default quest terdaftar untuk user
    const existingQuestIds = new Set(quests.map((q) => q.questId));
    let hasCreated = false;

    for (const q of DEFAULT_QUESTS) {
      if (!existingQuestIds.has(q.questId)) {
        await prisma.userQuest.create({
          data: {
            guildId,
            userId,
            questId: q.questId,
            category: q.category,
            target: q.target,
            rewardCoins: q.rewardCoins,
            rewardXp: q.rewardXp,
          },
        }).catch(() => {});
        hasCreated = true;
      }
    }

    if (hasCreated) {
      quests = await prisma.userQuest.findMany({
        where: { guildId, userId },
        orderBy: { questId: 'asc' },
      });
    }

    const templateMap = new Map(DEFAULT_QUESTS.map((t) => [t.questId, t.description]));

    return quests.map((q) => ({
      ...q,
      rewardCoins: Number(q.rewardCoins),
      rewardXp: Number(q.rewardXp),
      description: templateMap.get(q.questId) || 'Quest komunitas server',
    }));
  }

  /**
   * Menambahkan progres aktivitas quest pengguna
   */
  async recordQuestActivity(guildId, userId, actionType, amount = 1) {
    const actionToQuestMap = {
      CHAT: 'DAILY_CHAT_10',
      PLAY_GAME: 'DAILY_PLAY_GAME',
      CRAFT: 'DAILY_CRAFT',
    };

    const targetQuestId = actionToQuestMap[actionType];
    if (!targetQuestId) return;

    let quest = await prisma.userQuest.findUnique({
      where: { guildId_userId_questId: { guildId, userId, questId: targetQuestId } },
    });

    if (!quest) {
      // Inisialisasi quest template jika belum ada
      const tmpl = DEFAULT_QUESTS.find((t) => t.questId === targetQuestId);
      if (!tmpl) return;

      quest = await prisma.userQuest.create({
        data: {
          guildId,
          userId,
          questId: tmpl.questId,
          category: tmpl.category,
          target: tmpl.target,
          rewardCoins: tmpl.rewardCoins,
          rewardXp: tmpl.rewardXp,
        },
      });
    }

    if (quest.completed) return; // Sudah selesai

    const newProg = quest.progress + amount;
    const completed = newProg >= quest.target;

    await prisma.userQuest.update({
      where: { guildId_userId_questId: { guildId, userId, questId: targetQuestId } },
      data: {
        progress: newProg,
        completed,
      },
    });

    if (completed) {
      eventBus.emitDomainEvent('QUEST_COMPLETED', {
        guildId,
        userId,
        questId: targetQuestId,
      });
    }
  }

  /**
   * Mengklaim hadiah koin dan XP dari quest yang telah selesai
   */
  async claimQuestReward(guildId, userId, questId) {
    const quest = await prisma.userQuest.findUnique({
      where: { guildId_userId_questId: { guildId, userId, questId } },
    });

    if (!quest) {
      throw new Error('Quest tidak ditemukan.');
    }

    if (!quest.completed) {
      throw new Error(`Quest belum selesai (Progres: ${quest.progress}/${quest.target}).`);
    }

    if (quest.claimedAt !== null) {
      throw new Error('Hadiah quest ini sudah pernah diklaim sebelumnya.');
    }

    // Tandai sudah diklaim
    await prisma.userQuest.update({
      where: { guildId_userId_questId: { guildId, userId, questId } },
      data: { claimedAt: new Date() },
    });

    // Berikan koin reward
    const coinsReward = Number(quest.rewardCoins);
    if (coinsReward > 0) {
      await economyService.modifyBalance({
        guildId,
        userId,
        amount: coinsReward,
        type: 'QUEST_REWARD',
        description: `Hadiah Quest Selesai (${quest.questId})`,
        idempotencyKey: `quest_claim_${quest.id}_${Date.now()}`,
      });
    }

    // Berikan XP reward
    const xpReward = Number(quest.rewardXp);
    if (xpReward > 0) {
      await levelAchievementManager.awardXp({
        guildId,
        userId,
        amount: xpReward,
        source: 'admin',
        cooldownMs: 0,
      });
    }

    return {
      success: true,
      questId,
      rewardCoins: coinsReward,
      rewardXp: xpReward,
    };
  }

  /**
   * Render pengumuman awal tantangan tebak kata
   */
  async renderWordGuessStart(guildId, session) {
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      const rendered = await messageRenderer.render(guildId, 'GAME_WORDGUESS_START', {
        scrambled: session.scrambled,
        hint: session.hint,
        category: session.category,
      });
      if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
        return rendered;
      }
    } catch (_) {}

    const { EmbedBuilder } = require('discord.js');
    const embed = new EmbedBuilder()
      .setColor('#38BDF8')
      .setTitle('🔤 Tantangan Tebak Kata Komunitas')
      .setDescription(`Susun huruf acak di bawah ini menjadi kata yang tepat!\n\n🧩 **Huruf Acak:** \`${session.scrambled}\`\n💡 **Petunjuk:** *${session.hint}*\n\nKetik jawaban Anda langsung di saluran ini!`)
      .addFields({ name: '🎁 Hadiah Pemenang', value: '🪙 50 Koin • ⚡ 30 XP', inline: true })
      .setFooter({ text: 'Tebak kata terbuka untuk seluruh member server' });

    return { content: '🔤 **TANTANGAN TEBAK KATA DIMULAI!**', embeds: [embed] };
  }

  /**
   * Render pengumuman pemenang tebak kata
   */
  async renderWordGuessWin(guildId, session, user, attempts) {
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      const rendered = await messageRenderer.render(guildId, 'GAME_WORDGUESS_WIN', {
        user,
        winner: user ? `<@${user.id}>` : 'Pemain',
        word: session.word,
        attempts: String(attempts || 1),
      });
      if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
        return rendered;
      }
    } catch (_) {}

    const { EmbedBuilder } = require('discord.js');
    const embed = new EmbedBuilder()
      .setColor('#10B981')
      .setTitle('🎉 TEBAKAN TEPAT!')
      .setDescription(`Selamat kepada ${user ? `<@${user.id}>` : 'Pemain'} yang berhasil menebak kata **${session.word}** setelah **${attempts || 1}** percobaan!\n\n🎁 **Hadiah Diterima:** 🪙 +50 Koin • ⚡ +30 XP`)
      .setFooter({ text: 'Tantangan tebak kata selesai • Nantikan putaran berikutnya!' });

    return { content: '🎉 Selamat kepada pemenang tebak kata!', embeds: [embed] };
  }

  /**
   * Render bukti keberhasilan crafting resep RPG
   */
  async renderCraftSuccess(guildId, userId, resultItem, resultCount = 1, costKoin = 0) {
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      const rendered = await messageRenderer.render(guildId, 'RPG_CRAFT_SUCCESS', {
        user: { id: userId },
        recipe: `${resultCount}x ${resultItem}`,
        cost: String(costKoin),
      });
      if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
        return rendered;
      }
    } catch (_) {}

    const { EmbedBuilder } = require('discord.js');
    const embed = new EmbedBuilder()
      .setColor('#F59E0B')
      .setTitle('🔨 Pembuatan Item (Crafting) Berhasil!')
      .setDescription(`Selamat! Anda telah berhasil menempa **${resultCount}x ${resultItem}** melalui meja tempa RPG.`)
      .addFields(
        { name: 'Item Diperoleh', value: `📦 **${resultCount}x ${resultItem}**`, inline: true },
        { name: 'Biaya Koin', value: `🪙 ${costKoin} Koin`, inline: true }
      )
      .setFooter({ text: 'RPG Crafting Workshop' });

    return { embeds: [embed] };
  }
}

const rpgCraftingManager = new RpgCraftingManager();

module.exports = {
  rpgCraftingManager,
};
