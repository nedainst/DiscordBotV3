const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getUserStats, updateCoins, recordWin, formatCoins } = require('../gameManager.js');
const { renderPetCard, renderFishingCard, renderBossCard } = require('./worldRenderer.js');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const WORLD_FILE = path.join(DATA_DIR, 'world_fun.json');

let store = { pets: {}, fishers: {} };
let saveTimer = null;
const cooldowns = new Map();

function loadStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(WORLD_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(WORLD_FILE, 'utf-8') || '{}');
      store = {
        pets: parsed.pets || {},
        fishers: parsed.fishers || {},
      };
    }
  } catch (err) {
    console.warn('[WORLD FUN LOAD WARN]', err.message);
    store = { pets: {}, fishers: {} };
  }
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) await fs.promises.mkdir(DATA_DIR, { recursive: true });
      await fs.promises.writeFile(WORLD_FILE, JSON.stringify(store, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[WORLD FUN SAVE WARN]', err.message);
    }
  }, 400);
}

function flushWorldFunSync() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(WORLD_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[WORLD FUN FLUSH WARN]', err.message);
  }
}

loadStore();

function checkCd(key, sec) {
  const now = Date.now();
  const last = cooldowns.get(key) || 0;
  const rem = Math.ceil((last + sec * 1000 - now) / 1000);
  if (rem > 0) return { ok: false, remaining: rem };
  cooldowns.set(key, now);
  return { ok: true, remaining: 0 };
}

function userKey(guildId, userId) {
  return `${guildId}:${userId}`;
}

// ==========================================
// 1. VIRTUAL PET COMPANION
// ==========================================
const PET_SPECIES = {
  kitsune: { key: 'kitsune', label: 'Kitsune Api', emoji: '🦊', color: '#F97316', defaultName: 'Kitsune' },
  dragon: { key: 'dragon', label: 'Naga Mini', emoji: '🐉', color: '#EF4444', defaultName: 'Ignis' },
  oren: { key: 'oren', label: 'Kucing Oren Chaos', emoji: '🐱', color: '#F59E0B', defaultName: 'Orenji' },
  owl: { key: 'owl', label: 'Burung Hantu Astral', emoji: '🦉', color: '#8B5CF6', defaultName: 'Astra' },
  wolf: { key: 'wolf', label: 'Serigala Es', emoji: '🐺', color: '#38BDF8', defaultName: 'Frost' },
  turtle: { key: 'turtle', label: 'Kura-Kura Zamrud', emoji: '🐢', color: '#10B981', defaultName: 'Terra' },
};

const ADVENTURE_STORIES = [
  'menemukan peti harta karun tua di balik air terjun rahasia',
  'berhasil menang lomba lari melawan tupai kosmik',
  'menolong pedagang keliling dan diberi sekantong koin emas',
  'menemukan kristal berkilau di puncak menara jam',
  'menaklukkan labirin jamur raksasa tanpa tersesat sedikit pun',
  'menemukan dompet koin misterius di pinggir danau neon',
];

function getEvolutionStage(level) {
  if (level >= 20) return 'Mythic Ascended';
  if (level >= 10) return 'Dewasa Elite';
  if (level >= 5) return 'Remaja Tangguh';
  return 'Bayi Lucu';
}

function getXpNeeded(level) {
  return 60 + (level - 1) * 40;
}

function applyPetDecay(pet) {
  const now = Date.now();
  const hours = Math.max(0, (now - (pet.lastTick || now)) / (1000 * 60 * 60));
  if (hours >= 0.5) {
    const loss = Math.floor(hours * 2.5);
    if (loss > 0) {
      pet.hunger = Math.max(10, pet.hunger - loss);
      pet.mood = Math.max(15, pet.mood - Math.floor(loss * 0.8));
      pet.energy = Math.min(100, pet.energy + Math.floor(hours * 5));
      pet.lastTick = now;
      scheduleSave();
    }
  }
  return pet;
}

function getPet(guildId, userId) {
  const pet = store.pets[userKey(guildId, userId)];
  return pet ? applyPetDecay(pet) : null;
}

function grantPetXp(pet, amount) {
  pet.xp += amount;
  let leveledUp = false;
  while (pet.xp >= getXpNeeded(pet.level)) {
    pet.xp -= getXpNeeded(pet.level);
    pet.level += 1;
    pet.energy = 100;
    leveledUp = true;
  }
  return leveledUp;
}

function adoptPet(guildId, userId, speciesKey) {
  const sp = PET_SPECIES[speciesKey];
  if (!sp) return { ok: false, error: 'Spesies pet tidak ditemukan.' };
  const pet = {
    species: sp.key,
    name: sp.defaultName,
    level: 1,
    xp: 0,
    hunger: 90,
    mood: 90,
    energy: 100,
    adventures: 0,
    createdAt: Date.now(),
    lastTick: Date.now(),
  };
  store.pets[userKey(guildId, userId)] = pet;
  scheduleSave();
  return { ok: true, pet };
}

function feedPet(guildId, userId) {
  const pet = getPet(guildId, userId);
  if (!pet) return { ok: false, error: 'Kamu belum mengadopsi Pet!' };
  const stats = getUserStats(guildId, userId);
  const cost = 25;
  if (stats.coins < cost) return { ok: false, error: `Koin tidak cukup! Butuh ${formatCoins(cost)} untuk beli makanan pet.` };

  updateCoins(guildId, userId, -cost, 'PET', `Beli makanan Pet (${pet.name})`);
  pet.hunger = Math.min(100, pet.hunger + 35);
  pet.mood = Math.min(100, pet.mood + 10);
  const leveledUp = grantPetXp(pet, 20);
  scheduleSave();
  return { ok: true, pet, leveledUp, message: `🍖 **${pet.name}** makan dengan lahap! (+35 Kenyang, +20 XP, -25 Koin)${leveledUp ? `\n🎉 **LEVEL UP!** Sekarang Lv.${pet.level} (${getEvolutionStage(pet.level)})!` : ''}` };
}

function playPet(guildId, userId) {
  const pet = getPet(guildId, userId);
  if (!pet) return { ok: false, error: 'Kamu belum mengadopsi Pet!' };
  const cd = checkCd(`pet_play:${guildId}:${userId}`, 45);
  if (!cd.ok) return { ok: false, error: `⏳ **${pet.name}** masih capek main, tunggu **${cd.remaining} detik** lagi!` };
  if (pet.energy < 15) return { ok: false, error: `💤 **${pet.name}** kelelahan! Klik **Istirahat** dulu.` };

  pet.mood = Math.min(100, pet.mood + 30);
  pet.energy = Math.max(0, pet.energy - 15);
  pet.hunger = Math.max(0, pet.hunger - 8);
  const leveledUp = grantPetXp(pet, 22);
  scheduleSave();
  return { ok: true, pet, leveledUp, message: `🎾 Kamu bermain lempar tangkap bersama **${pet.name}**! (+30 Mood, +22 XP)${leveledUp ? `\n🎉 **LEVEL UP!** Sekarang Lv.${pet.level}!` : ''}` };
}

function restPet(guildId, userId) {
  const pet = getPet(guildId, userId);
  if (!pet) return { ok: false, error: 'Kamu belum mengadopsi Pet!' };
  const cd = checkCd(`pet_rest:${guildId}:${userId}`, 30);
  if (!cd.ok) return { ok: false, error: `⏳ Baru saja istirahat, tunggu **${cd.remaining} detik** lagi.` };

  pet.energy = Math.min(100, pet.energy + 45);
  scheduleSave();
  return { ok: true, pet, message: `💤 **${pet.name}** tidur siang dengan nyenyak! (+45 Energi)` };
}

function adventurePet(guildId, userId) {
  const pet = getPet(guildId, userId);
  if (!pet) return { ok: false, error: 'Kamu belum mengadopsi Pet!' };
  const cd = checkCd(`pet_adv:${guildId}:${userId}`, 90);
  if (!cd.ok) return { ok: false, error: `⏳ **${pet.name}** baru pulang berpetualang! Tunggu **${cd.remaining} detik** lagi.` };
  if (pet.energy < 25) return { ok: false, error: '💤 Energi pet kurang (butuh 25 Energi). Klik **Istirahat** dulu!' };
  if (pet.hunger < 20) return { ok: false, error: '🍖 Pet sedang lapar (butuh 20 Kenyang). Klik **Beri Makan** dulu!' };

  pet.energy = Math.max(0, pet.energy - 25);
  pet.hunger = Math.max(0, pet.hunger - 15);
  pet.adventures = (pet.adventures || 0) + 1;

  const coinFound = 45 + pet.level * 12 + crypto.randomInt(10, 65);
  const xpGain = 35 + crypto.randomInt(5, 20);
  updateCoins(guildId, userId, coinFound, 'PET', `Hasil Petualangan Pet (${pet.name})`);
  const leveledUp = grantPetXp(pet, xpGain);
  scheduleSave();

  const story = ADVENTURE_STORIES[crypto.randomInt(0, ADVENTURE_STORIES.length)];
  return {
    ok: true,
    pet,
    leveledUp,
    message:
      `🗺️ **${pet.name}** ${story}!\n` +
      `🎁 Hasil: **+${formatCoins(coinFound)}** & **+${xpGain} XP**!` +
      (leveledUp ? `\n🎉 **LEVEL UP!** Sekarang Lv.${pet.level} (${getEvolutionStage(pet.level)})!` : ''),
  };
}

function renamePet(guildId, userId, newName) {
  const pet = getPet(guildId, userId);
  if (!pet) return { ok: false, error: 'Kamu belum mengadopsi Pet!' };
  const clean = String(newName || '').trim().slice(0, 20);
  if (clean.length < 2) return { ok: false, error: 'Nama pet minimal 2 karakter.' };
  pet.name = clean;
  scheduleSave();
  return { ok: true, pet };
}

function buildPetPayload(guildId, user, notice = null) {
  const pet = getPet(guildId, user.id);

  if (!pet) {
    const embed = new EmbedBuilder()
      .setColor('#F59E0B')
      .setTitle('🥚 Adopsi Companion Pet Pertamamu!')
      .setDescription(
        `Halo **${user.displayName || user.username}**! Pilih 1 dari **6 Pet Companion** di bawah secara **GRATIS**!\n\n` +
        '• Rawat pet-mu, kirim **Petualangan** buat cari koin otomatis, naikkan level & evolusi hingga **Mythic Ascended**!\n' +
        '• ⚔️ **Bonus Sinergi:** Pemilik Pet otomatis dapat **+35% Damage** saat ikut **World Boss Raid**!'
      )
      .setFooter({ text: 'Pilih salah satu spesies pet di tombol bawah untuk langsung adopsi!' });

    const list = Object.values(PET_SPECIES);
    const row1 = new ActionRowBuilder().addComponents(
      list.slice(0, 3).map((sp) =>
        new ButtonBuilder()
          .setCustomId(`world_pet_adopt|${sp.key}|${user.id}`)
          .setLabel(sp.label)
          .setEmoji(sp.emoji)
          .setStyle(ButtonStyle.Primary)
      )
    );
    const row2 = new ActionRowBuilder().addComponents(
      list.slice(3, 6).map((sp) =>
        new ButtonBuilder()
          .setCustomId(`world_pet_adopt|${sp.key}|${user.id}`)
          .setLabel(sp.label)
          .setEmoji(sp.emoji)
          .setStyle(ButtonStyle.Primary)
      )
    );

    return { embeds: [embed], components: [row1, row2], files: [], attachments: [] };
  }

  const sp = PET_SPECIES[pet.species] || PET_SPECIES.kitsune;
  const stageLabel = getEvolutionStage(pet.level);
  const xpNeeded = getXpNeeded(pet.level);
  const power = 100 + pet.level * 45 + Math.round((pet.mood + pet.hunger) / 2);

  const file = renderPetCard({
    petName: pet.name,
    speciesKey: sp.key,
    speciesLabel: sp.label,
    stageLabel,
    level: pet.level,
    xp: pet.xp,
    xpNeeded,
    hunger: pet.hunger,
    mood: pet.mood,
    energy: pet.energy,
    power,
    accentHex: sp.color,
    ownerName: user.displayName || user.username,
  });

  const embed = new EmbedBuilder()
    .setColor(sp.color)
    .setTitle(`${sp.emoji} ${pet.name} — Lv.${pet.level} (${stageLabel})`)
    .setDescription(
      notice ||
      `Companion milik <@${user.id}> • Petualangan selesai: **${pet.adventures || 0}x**\n` +
      '_Gunakan tombol di bawah untuk memberi makan, bermain, istirahat, atau kirim berburu harta karun!_'
    )
    .setImage('attachment://pet-card.png')
    .setFooter({ text: 'Beri Makan (25 Koin) • Petualangan menghasilkan Koin & XP!' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`world_pet_act|feed|${user.id}`).setLabel('Makan (25)').setStyle(ButtonStyle.Success).setEmoji('🍖'),
    new ButtonBuilder().setCustomId(`world_pet_act|play|${user.id}`).setLabel('Main').setStyle(ButtonStyle.Primary).setEmoji('🎾'),
    new ButtonBuilder().setCustomId(`world_pet_act|adv|${user.id}`).setLabel('Petualangan').setStyle(ButtonStyle.Danger).setEmoji('🗺️'),
    new ButtonBuilder().setCustomId(`world_pet_act|rest|${user.id}`).setLabel('Istirahat').setStyle(ButtonStyle.Secondary).setEmoji('💤'),
    new ButtonBuilder().setCustomId(`world_pet_act|rename|${user.id}`).setLabel('Ganti Nama').setStyle(ButtonStyle.Secondary).setEmoji('✏️')
  );

  return { embeds: [embed], components: [row], files: [file], attachments: [] };
}

// ==========================================
// 2. MANCING MANIA & KOLEKSI AKUARIUM
// ==========================================
const RODS = [
  { tier: 0, name: 'Joran Bambu', cost: 0, luckBoost: 0 },
  { tier: 1, name: 'Joran Karbon', cost: 400, luckBoost: 12 },
  { tier: 2, name: 'Joran Titanium', cost: 1200, luckBoost: 26 },
  { tier: 3, name: 'Joran Poseidon', cost: 3000, luckBoost: 45 },
];

const RARITY_HEX = {
  COMMON: '#94A3B8',
  UNCOMMON: '#22C55E',
  RARE: '#38BDF8',
  EPIC: '#A855F7',
  LEGENDARY: '#F59E0B',
  MYTHIC: '#EC4899',
};

const FISH_CATALOG = [
  { id: 'boot', name: 'Sepatu Bot Bolong', rarity: 'COMMON', minKg: 0.4, maxKg: 1.2, baseVal: 12 },
  { id: 'lele', name: 'Ikan Lele Lokal', rarity: 'COMMON', minKg: 0.5, maxKg: 2.5, baseVal: 22 },
  { id: 'nila', name: 'Ikan Nila Segar', rarity: 'COMMON', minKg: 0.6, maxKg: 2.8, baseVal: 26 },
  { id: 'teri', name: 'Teri Nasi Emas', rarity: 'COMMON', minKg: 0.2, maxKg: 0.8, baseVal: 20 },
  { id: 'cupang', name: 'Cupang Halfmoon', rarity: 'UNCOMMON', minKg: 0.2, maxKg: 0.6, baseVal: 45 },
  { id: 'kakap', name: 'Kakap Merah Karang', rarity: 'UNCOMMON', minKg: 2.0, maxKg: 7.5, baseVal: 55 },
  { id: 'cumi', name: 'Cumi-Cumi Neon', rarity: 'UNCOMMON', minKg: 1.2, maxKg: 4.5, baseVal: 60 },
  { id: 'koi', name: 'Koi Kohaku Sultan', rarity: 'RARE', minKg: 2.5, maxKg: 8.0, baseVal: 110 },
  { id: 'salmon', name: 'Salmon Arktik', rarity: 'RARE', minKg: 4.0, maxKg: 14.0, baseVal: 125 },
  { id: 'pari', name: 'Ikan Pari Manta', rarity: 'RARE', minKg: 12.0, maxKg: 35.0, baseVal: 140 },
  { id: 'arwana', name: 'Arwana Super Red', rarity: 'EPIC', minKg: 3.5, maxKg: 9.0, baseVal: 240 },
  { id: 'tuna', name: 'Tuna Sirip Biru', rarity: 'EPIC', minKg: 30.0, maxKg: 95.0, baseVal: 270 },
  { id: 'chest', name: 'Peti Bajak Laut Tua', rarity: 'EPIC', minKg: 8.0, maxKg: 20.0, baseVal: 310 },
  { id: 'kraken', name: 'Bayi Kraken Laut Dalam', rarity: 'LEGENDARY', minKg: 45.0, maxKg: 120.0, baseVal: 520 },
  { id: 'megalodon', name: 'Hiu Megalodon Cyber', rarity: 'LEGENDARY', minKg: 90.0, maxKg: 250.0, baseVal: 640 },
  { id: 'leviathan', name: 'Paus Leviathan Emas', rarity: 'MYTHIC', minKg: 200.0, maxKg: 500.0, baseVal: 1250 },
];

function getFisher(guildId, userId) {
  const key = userKey(guildId, userId);
  if (!store.fishers[key]) {
    store.fishers[key] = {
      rodTier: 0,
      bag: [],
      caughtSpecies: [],
      totalCaught: 0,
      heaviestKg: 0,
      heaviestName: '-',
    };
  }
  return store.fishers[key];
}

function rollFish(luckBoost) {
  const roll = crypto.randomInt(1, 1001) + luckBoost * 4;
  let targetRarity = 'COMMON';
  if (roll >= 985) targetRarity = 'MYTHIC';
  else if (roll >= 930) targetRarity = 'LEGENDARY';
  else if (roll >= 820) targetRarity = 'EPIC';
  else if (roll >= 640) targetRarity = 'RARE';
  else if (roll >= 400) targetRarity = 'UNCOMMON';

  const pool = FISH_CATALOG.filter((f) => f.rarity === targetRarity);
  return pool[crypto.randomInt(0, pool.length)] || FISH_CATALOG[0];
}

function castFishingRod(guildId, user) {
  const cd = checkCd(`fish:${guildId}:${user.id}`, 7);
  if (!cd.ok) return { ok: false, error: `⏳ Tunggu **${cd.remaining} detik** lagi sebelum melempar kail!` };

  const fisher = getFisher(guildId, user.id);
  const rod = RODS[fisher.rodTier] || RODS[0];
  const fish = rollFish(rod.luckBoost);
  const weightRaw = fish.minKg + (crypto.randomInt(0, 1001) / 1000) * (fish.maxKg - fish.minKg);
  const weightKg = Math.round(weightRaw * 10) / 10;
  const sizeBonus = 1 + ((weightKg - fish.minKg) / Math.max(0.1, fish.maxKg - fish.minKg)) * 0.4;
  const valueCoins = Math.round(fish.baseVal * sizeBonus);

  fisher.bag.push({ id: fish.id, name: fish.name, rarity: fish.rarity, weightKg, value: valueCoins });
  fisher.totalCaught += 1;
  if (!fisher.caughtSpecies.includes(fish.id)) fisher.caughtSpecies.push(fish.id);

  let isNewRecord = false;
  if (weightKg > (fisher.heaviestKg || 0)) {
    fisher.heaviestKg = weightKg;
    fisher.heaviestName = fish.name;
    isNewRecord = true;
  }
  scheduleSave();

  const bagValue = fisher.bag.reduce((s, f) => s + f.value, 0);
  const file = renderFishingCard({
    username: user.displayName || user.username,
    fishName: fish.name,
    rarity: fish.rarity,
    rarityHex: RARITY_HEX[fish.rarity] || '#38BDF8',
    weightKg,
    valueCoins,
    rodName: rod.name,
    bagCount: fisher.bag.length,
    bagValue,
    isNewRecord,
  });

  const nextRod = RODS[fisher.rodTier + 1];
  const embed = new EmbedBuilder()
    .setColor(RARITY_HEX[fish.rarity] || '#38BDF8')
    .setTitle(`🎣 ${user.displayName || user.username} menangkap ${fish.name}!`)
    .setDescription(
      `Rarity: **\`${fish.rarity}\`** • Berat: **${weightKg} kg** • Nilai: **${formatCoins(valueCoins)}**\n` +
      `🎒 Tas Ikan: **${fisher.bag.length} ekor** (Total: ${formatCoins(bagValue)})` +
      (nextRod ? `\n⬆️ Upgrade berikutnya: **${nextRod.name}** (${formatCoins(nextRod.cost)})` : '\n👑 **Joran sudah level MAKSIMAL!**')
    )
    .setImage('attachment://fish-card.png')
    .setFooter({ text: `Koleksi Akuarium: ${fisher.caughtSpecies.length}/${FISH_CATALOG.length} spesies` });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`world_fish_act|cast|${user.id}`).setLabel('Mancing Lagi').setStyle(ButtonStyle.Primary).setEmoji('🎣'),
    new ButtonBuilder().setCustomId(`world_fish_act|sell|${user.id}`).setLabel(`Jual Semua (${fisher.bag.length})`).setStyle(ButtonStyle.Success).setEmoji('💰').setDisabled(fisher.bag.length === 0),
    new ButtonBuilder().setCustomId(`world_fish_act|bag|${user.id}`).setLabel('Akuarium').setStyle(ButtonStyle.Secondary).setEmoji('🐟'),
    new ButtonBuilder()
      .setCustomId(`world_fish_act|upgrade|${user.id}`)
      .setLabel(nextRod ? `Upgrade (${nextRod.cost})` : 'Joran MAX')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('⬆️')
      .setDisabled(!nextRod)
  );

  return { ok: true, payload: { embeds: [embed], components: [row], files: [file], attachments: [] } };
}

function sellAllFish(guildId, userId) {
  const fisher = getFisher(guildId, userId);
  if (fisher.bag.length === 0) return { ok: false, error: 'Tas ikanmu masih kosong! Mancing dulu yuk.' };

  const count = fisher.bag.length;
  const total = fisher.bag.reduce((s, f) => s + f.value, 0);
  fisher.bag = [];
  updateCoins(guildId, userId, total, 'FISHING', `Jual ${count} ekor ikan Mancing Mania`);
  scheduleSave();
  return { ok: true, count, total };
}

function upgradeRod(guildId, userId) {
  const fisher = getFisher(guildId, userId);
  const nextRod = RODS[fisher.rodTier + 1];
  if (!nextRod) return { ok: false, error: '👑 Joran kamu sudah mencapai tier tertinggi (Joran Poseidon)!' };

  const stats = getUserStats(guildId, userId);
  if (stats.coins < nextRod.cost) {
    return { ok: false, error: `Koin belum cukup! Butuh ${formatCoins(nextRod.cost)}, saldo kamu: ${formatCoins(stats.coins)}.` };
  }

  updateCoins(guildId, userId, -nextRod.cost, 'FISHING', `Upgrade joran ke ${nextRod.name}`);
  fisher.rodTier = nextRod.tier;
  scheduleSave();
  return { ok: true, rod: nextRod };
}

function buildAquariumEmbed(guildId, user) {
  const fisher = getFisher(guildId, user.id);
  const rod = RODS[fisher.rodTier] || RODS[0];
  const bagValue = fisher.bag.reduce((s, f) => s + f.value, 0);

  const speciesLines = FISH_CATALOG.map((f) => {
    const owned = fisher.caughtSpecies.includes(f.id);
    return `${owned ? '✅' : '⬛'} \`[${f.rarity}]\` ${owned ? `**${f.name}**` : '???'}`;
  }).join('\n');

  return new EmbedBuilder()
    .setColor('#0EA5E9')
    .setTitle(`🐟 Akuarium & Rekor — ${user.displayName || user.username}`)
    .setDescription(
      `• 🎣 **Joran Aktif:** ${rod.name} *(Luck +${rod.luckBoost}%)*\n` +
      `• 🏆 **Rekor Terbesar:** **${fisher.heaviestName}** (\`${fisher.heaviestKg} kg\`)\n` +
      `• 🎒 **Tas Saat Ini:** **${fisher.bag.length} ekor** (${formatCoins(bagValue)}) • Total Tangkap: \`${fisher.totalCaught}x\`\n\n` +
      `**📚 Ensiklopedia Ikan (${fisher.caughtSpecies.length}/${FISH_CATALOG.length}):**\n${speciesLines}`
    )
    .setTimestamp();
}

// ==========================================
// 3. SERVER CO-OP WORLD BOSS RAID
// ==========================================
const BOSS_ROSTER = [
  { name: 'IGNIS, NAGA KIAMAT', title: 'Penguasa Kawah Api Abadi', maxHp: 1000, color: '#EF4444' },
  { name: 'MECHA-KRAKEN MK.IX', title: 'Monster Besi Dasar Samudra', maxHp: 1200, color: '#38BDF8' },
  { name: 'RAJA BAYANGAN ABADI', title: 'Pengendali Dimensi Gelap', maxHp: 950, color: '#A855F7' },
  { name: 'SINGA PETIR OLYMPUS', title: 'Penjaga Gerbang Awan Badai', maxHp: 1100, color: '#F59E0B' },
  { name: 'KUCING OREN LV.999', title: 'Secret Meme Boss - Penguasa Bumi', maxHp: 1400, color: '#F97316' },
];

const ACTIVE_BOSSES = new Map();

function spawnBoss(guildId) {
  const id = crypto.randomBytes(4).toString('hex');
  const tmpl = BOSS_ROSTER[crypto.randomInt(0, BOSS_ROSTER.length)];
  const boss = {
    id,
    guildId,
    name: tmpl.name,
    title: tmpl.title,
    color: tmpl.color,
    hp: tmpl.maxHp,
    maxHp: tmpl.maxHp,
    defeated: false,
    teamBuff: false,
    totalHits: 0,
    dealers: new Map(), // userId -> { username, damage, hits }
    logs: [],
    updatedAt: Date.now(),
  };
  ACTIVE_BOSSES.set(id, boss);
  if (ACTIVE_BOSSES.size > 100) {
    const oldest = ACTIVE_BOSSES.keys().next().value;
    ACTIVE_BOSSES.delete(oldest);
  }
  return boss;
}

function getBoss(id) {
  return ACTIVE_BOSSES.get(id) || null;
}

function getTopDealers(boss) {
  return [...boss.dealers.entries()]
    .map(([userId, data]) => ({ userId, ...data }))
    .sort((a, b) => b.damage - a.damage);
}

function attackBoss(boss, user, mode = 'normal') {
  if (boss.defeated) return { ok: false, error: 'Boss ini sudah tumbang! Spawn boss baru untuk raid lagi.' };

  const cd = checkCd(`boss_hit:${boss.id}:${user.id}`, 4);
  if (!cd.ok) return { ok: false, error: `⏳ Cooldown serangan! Tunggu **${cd.remaining} detik** lagi.` };

  const prev = boss.dealers.get(user.id) || { username: user.displayName || user.username, damage: 0, hits: 0 };

  if (mode === 'buff') {
    if (boss.teamBuff) return { ok: false, error: '🛡️ Buff tim **+50% DMG** sudah aktif untuk serangan berikutnya!' };
    boss.teamBuff = true;
    prev.hits += 1;
    boss.dealers.set(user.id, prev);
    boss.logs.push(`🛡️ **${prev.username}** mengaktifkan **Battle Cry!** Serangan berikutnya **+50% DMG**!`);
    if (boss.logs.length > 4) boss.logs.shift();
    boss.updatedAt = Date.now();
    return { ok: true };
  }

  if (mode === 'ult' && prev.hits < 2) {
    return { ok: false, error: `🔥 Ultimate terkunci! Lakukan minimal **2 serangan normal** dulu (saat ini: ${prev.hits}/2).` };
  }

  let baseDmg = mode === 'ult' ? crypto.randomInt(110, 175) : crypto.randomInt(45, 85);
  const hasPet = Boolean(getPet(boss.guildId, user.id));
  if (hasPet) baseDmg = Math.round(baseDmg * 1.35);

  const usedBuff = boss.teamBuff;
  if (usedBuff) {
    baseDmg = Math.round(baseDmg * 1.5);
    boss.teamBuff = false;
  }

  const isCrit = crypto.randomInt(0, 100) < 20;
  if (isCrit) baseDmg = Math.round(baseDmg * 1.4);

  boss.hp = Math.max(0, boss.hp - baseDmg);
  boss.totalHits += 1;
  prev.damage += baseDmg;
  prev.hits = mode === 'ult' ? 0 : prev.hits + 1;
  boss.dealers.set(user.id, prev);

  const tags = [];
  if (isCrit) tags.push('CRIT!');
  if (hasPet) tags.push('🐾Pet');
  if (usedBuff) tags.push('🛡️Buff');
  const tagText = tags.length ? ` *(${tags.join(' + ')})*` : '';
  boss.logs.push(
    `${mode === 'ult' ? '🔥 **ULTIMATE!**' : '⚔️'} **${prev.username}** memberi **${baseDmg} DMG**${tagText}!`
  );
  if (boss.logs.length > 4) boss.logs.shift();

  let rewardsSummary = null;
  if (boss.hp <= 0) {
    boss.defeated = true;
    const ranked = getTopDealers(boss);
    const lines = [];
    ranked.forEach((d, idx) => {
      const share = Math.max(80, Math.min(350, Math.round((d.damage / boss.maxHp) * 500)));
      const mvpBonus = idx === 0 ? 250 : 0;
      const totalReward = share + mvpBonus;
      recordWin(boss.guildId, d.userId, 'boss', totalReward);
      lines.push(
        `${idx === 0 ? '👑 **MVP** ' : `**#${idx + 1}** `}<@${d.userId}> (${d.damage} DMG) → **+${formatCoins(totalReward)}**`
      );
    });
    rewardsSummary = lines.slice(0, 8).join('\n');
    boss.rewardsSummary = rewardsSummary;
  }

  boss.updatedAt = Date.now();
  return { ok: true, damage: baseDmg, defeated: boss.defeated };
}

function buildBossPayload(boss) {
  const topDealers = getTopDealers(boss);
  const file = renderBossCard({
    bossName: boss.name,
    bossTitle: boss.title,
    hp: boss.hp,
    maxHp: boss.maxHp,
    accentHex: boss.color,
    teamBuff: boss.teamBuff,
    defeated: boss.defeated,
    topDealers,
    totalHits: boss.totalHits,
  });

  const logText = boss.logs.length > 0 ? boss.logs.join('\n') : '_Boss baru saja muncul! Ajak seluruh channel untuk menyerangnya bersama!_';

  const embed = new EmbedBuilder()
    .setColor(boss.defeated ? '#22C55E' : boss.color)
    .setTitle(boss.defeated ? `🏆 WORLD BOSS TUMBANG — ${boss.name}!` : `🐉 WORLD BOSS RAID — ${boss.name}`)
    .setDescription(
      boss.defeated
        ? `Kerja sama tim luar biasa! **${boss.name}** berhasil dikalahkan dalam **${boss.totalHits} serangan**!\n\n` +
          `**🎁 Pembagian Hadiah Raid:**\n${boss.rewardsSummary || 'Tidak ada kontributor.'}`
        : `Serang bareng seluruh member server untuk menumbangkan Boss ini dan rebutan **Hadiah Koin + MVP Bonus (+250 Koin)**!\n` +
          '🐾 *Punya Pet (`/fun pet`)? Otomatis dapat **+35% Damage Bonus**!*\n\n' +
          `**⚔️ Pertempuran Terakhir:**\n${logText}`
    )
    .setImage('attachment://boss-card.png')
    .setFooter({ text: 'Cooldown serang 4 detik/orang • Ultimate terbuka setelah 2x serang normal' });

  const row = boss.defeated
    ? new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('world_boss_spawn').setLabel('Spawn Boss Baru!').setStyle(ButtonStyle.Danger).setEmoji('🐉')
      )
    : new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`world_boss_hit|normal|${boss.id}`).setLabel('Serang!').setStyle(ButtonStyle.Danger).setEmoji('⚔️'),
        new ButtonBuilder().setCustomId(`world_boss_hit|ult|${boss.id}`).setLabel('Ultimate Skill').setStyle(ButtonStyle.Primary).setEmoji('🔥'),
        new ButtonBuilder().setCustomId(`world_boss_hit|buff|${boss.id}`).setLabel('Buff Tim (+50%)').setStyle(ButtonStyle.Success).setEmoji('🛡️').setDisabled(boss.teamBuff)
      );

  return { embeds: [embed], components: [row], files: [file], attachments: [] };
}

module.exports = {
  PET_SPECIES,
  getPet,
  adoptPet,
  feedPet,
  playPet,
  restPet,
  adventurePet,
  renamePet,
  buildPetPayload,
  castFishingRod,
  sellAllFish,
  upgradeRod,
  buildAquariumEmbed,
  spawnBoss,
  getBoss,
  attackBoss,
  buildBossPayload,
  flushWorldFunSync,
};
