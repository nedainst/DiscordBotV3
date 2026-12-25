const fs = require('fs');
const path = require('path');
const { EmbedBuilder, AttachmentBuilder, PermissionFlagsBits } = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const BotEmbed = require('./embedBuilder.js');
const config = require('../config.json');

const DATA_DIR = path.join(__dirname, '..', 'data');
const LEVELS_FILE = path.join(DATA_DIR, 'levels.json');
const LEVELS_BAK = path.join(DATA_DIR, 'levels.json.bak');

// Prekalkulasi XP threshold level 0 sampai 250 untuk kalkulasi ultra instan O(1)
const LEVEL_THRESHOLDS = [0];
for (let i = 0; i < 250; i++) {
  // Formula RPG seimbang: 5 * (L^2) + 50 * L + 100 per level
  const xpNeeded = 5 * (i ** 2) + 50 * i + 100;
  LEVEL_THRESHOLDS.push(LEVEL_THRESHOLDS[i] + xpNeeded);
}

const SafeLRUCache = require('./safeLRUCache.js');

// In-Memory Storage Cache
let levelsCache = null;
let levelsWriteTimer = null;

// Anti-Spam Cooldown Tracker: Bounded LRU (maksimal 2.000 entri, TTL 60 detik - Anti Memory Leak)
const messageCooldowns = new SafeLRUCache({ maxSize: 2000, ttlMs: 60000 });

// Voice Activity Tracker: `${guildId}:${userId}` -> { joinTime, channelId }
const voiceStateMap = new Map();

// Pembersihan berkala sesi voice yang menggantung (> 12 jam)
setInterval(() => {
  const now = Date.now();
  const maxSessionMs = 12 * 60 * 60 * 1000;
  for (const [key, session] of voiceStateMap.entries()) {
    if (session && now - session.joinTime > maxSessionMs) {
      voiceStateMap.delete(key);
    }
  }
}, 30 * 60 * 1000).unref();

function ensureDataStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(LEVELS_FILE)) {
    fs.writeFileSync(LEVELS_FILE, JSON.stringify({}, null, 2), 'utf-8');
  }
}

function loadLevels() {
  ensureDataStorage();
  if (levelsCache === null) {
    try {
      const raw = fs.readFileSync(LEVELS_FILE, 'utf-8');
      if (!raw.trim() && fs.existsSync(LEVELS_BAK)) {
        levelsCache = JSON.parse(fs.readFileSync(LEVELS_BAK, 'utf-8') || '{}');
      } else {
        levelsCache = JSON.parse(raw || '{}');
      }
    } catch (e) {
      if (fs.existsSync(LEVELS_BAK)) {
        try {
          levelsCache = JSON.parse(fs.readFileSync(LEVELS_BAK, 'utf-8') || '{}');
        } catch (_) {
          levelsCache = {};
        }
      } else {
        levelsCache = {};
      }
    }
  }
}

// Inisialisasi awal
loadLevels();

// Debounced async disk save (Non-blocking VPS I/O)
function scheduleLevelsSave() {
  if (levelsWriteTimer) clearTimeout(levelsWriteTimer);
  levelsWriteTimer = setTimeout(async () => {
    try {
      const dataStr = JSON.stringify(levelsCache, null, 2);
      await fs.promises.writeFile(LEVELS_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(LEVELS_BAK, dataStr, 'utf-8');
    } catch (err) {
      console.error('[LEVELS STORAGE ERROR] Gagal menulis levels.json:', err);
    }
  }, 500);
}

function flushLevelsSync() {
  if (levelsWriteTimer) {
    clearTimeout(levelsWriteTimer);
    levelsWriteTimer = null;
  }
  if (!levelsCache) return;
  try {
    ensureDataStorage();
    const dataStr = JSON.stringify(levelsCache, null, 2);
    fs.writeFileSync(LEVELS_FILE, dataStr, 'utf-8');
    fs.writeFileSync(LEVELS_BAK, dataStr, 'utf-8');
  } catch (err) {
    console.error('[LEVELS FLUSH ERROR] Gagal menyimpan levels.json:', err);
  }
}

function getTodayDateKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function getYesterdayDateKey() {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Mendapatkan total kumulatif XP yang dibutuhkan untuk mencapai level tertentu
 * @param {number} level
 */
function getTotalXpForLevel(level) {
  if (level <= 0) return 0;
  if (level < LEVEL_THRESHOLDS.length) return LEVEL_THRESHOLDS[level];
  // Fallback untuk level di atas 250
  let total = LEVEL_THRESHOLDS[LEVEL_THRESHOLDS.length - 1];
  for (let i = LEVEL_THRESHOLDS.length - 1; i < level; i++) {
    total += 5 * (i ** 2) + 50 * i + 100;
  }
  return total;
}

/**
 * Menghitung level yang dicapai berdasarkan total akumulasi XP
 * @param {number} totalXp
 */
function getLevelFromTotalXp(totalXp) {
  if (!totalXp || totalXp <= 0) return 0;

  // Binary search cepat pada LEVEL_THRESHOLDS
  let low = 0;
  let high = LEVEL_THRESHOLDS.length - 1;
  let result = 0;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (LEVEL_THRESHOLDS[mid] <= totalXp) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  // Jika XP melebihi threshold precomputed
  if (result === LEVEL_THRESHOLDS.length - 1) {
    let currentLvl = result;
    while (totalXp >= getTotalXpForLevel(currentLvl + 1)) {
      currentLvl++;
    }
    return currentLvl;
  }

  return result;
}

/**
 * Menghitung detail progres level, XP saat ini, dan sisa XP menuju level berikutnya
 * @param {number} totalXp
 */
function getLevelProgress(totalXp) {
  const level = getLevelFromTotalXp(totalXp);
  const currentBaseXp = getTotalXpForLevel(level);
  const nextBaseXp = getTotalXpForLevel(level + 1);
  const currentLevelXp = Math.max(0, totalXp - currentBaseXp);
  const nextLevelXp = nextBaseXp - currentBaseXp;
  const progressPercent = Math.min(100, Math.floor((currentLevelXp / nextLevelXp) * 100));

  return {
    level,
    totalXp,
    currentLevelXp,
    nextLevelXp,
    progressPercent,
    // Alias kompatibilitas untuk command/template lama
    currentXp: currentLevelXp,
    requiredXp: nextLevelXp,
    percentage: progressPercent,
  };
}

/**
 * Tier Badge & Gelar Berdasarkan Level
 * @param {number} level
 */
function getRankTier(level) {
  if (level >= 100) return { name: 'Celestial Legend', emoji: '🌌', color: '#ec4899' };
  if (level >= 75) return { name: 'Grandmaster', emoji: '⚡', color: '#f59e0b' };
  if (level >= 50) return { name: 'Master', emoji: '🔮', color: '#8b5cf6' };
  if (level >= 35) return { name: 'Diamond', emoji: '👑', color: '#06b6d4' };
  if (level >= 20) return { name: 'Platinum', emoji: '💎', color: '#38bdf8' };
  if (level >= 10) return { name: 'Gold', emoji: '🥇', color: '#eab308' };
  if (level >= 5) return { name: 'Silver', emoji: '🥈', color: '#94a3b8' };
  return { name: 'Bronze', emoji: '🥉', color: '#ca8a04' };
}

/**
 * Mengambil data member dari database memori
 * @param {string} guildId
 * @param {string} userId
 */
function getUserData(guildId, userId) {
  if (!levelsCache) loadLevels();
  if (!levelsCache[guildId]) levelsCache[guildId] = {};
  if (!levelsCache[guildId][userId]) {
    levelsCache[guildId][userId] = {
      xp: 0,
      level: 0,
      messages: 0,
      voiceSeconds: 0,
      lastXpAt: 0,
    };
  }
  return levelsCache[guildId][userId];
}

/**
 * Menambahkan XP ke pengguna dan memeriksa apakah naik level
 * @param {string} guildId
 * @param {string} userId
 * @param {number} amount
 * @param {Object} [meta]
 */
function addXp(guildId, userId, amount, meta = {}) {
  const user = getUserData(guildId, userId);
  const oldLevel = user.level || getLevelFromTotalXp(user.xp || 0);

  user.xp = Math.max(0, (user.xp || 0) + amount);
  if (meta.isMessage) {
    user.messages = (user.messages || 0) + 1;
  }
  if (meta.voiceSeconds) {
    user.voiceSeconds = (user.voiceSeconds || 0) + meta.voiceSeconds;
  }
  user.lastXpAt = Date.now();

  const newLevel = getLevelFromTotalXp(user.xp);
  user.level = newLevel;

  scheduleLevelsSave();

  return {
    oldLevel,
    newLevel,
    leveledUp: newLevel > oldLevel,
    totalXp: user.xp,
    user,
  };
}

/**
 * Menyetel total XP pengguna secara spesifik
 */
function setXp(guildId, userId, amount) {
  const user = getUserData(guildId, userId);
  const oldLevel = user.level;
  user.xp = Math.max(0, parseInt(amount, 10) || 0);
  user.level = getLevelFromTotalXp(user.xp);
  user.lastXpAt = Date.now();
  scheduleLevelsSave();

  return {
    oldLevel,
    newLevel: user.level,
    totalXp: user.xp,
    user,
  };
}

/**
 * Menyetel Level pengguna secara spesifik
 */
function setLevel(guildId, userId, targetLevel) {
  const lvl = Math.max(0, parseInt(targetLevel, 10) || 0);
  const requiredXp = getTotalXpForLevel(lvl);
  return setXp(guildId, userId, requiredXp);
}

/**
 * Reset data XP & Level satu member
 */
function resetUser(guildId, userId) {
  if (!levelsCache) loadLevels();
  if (levelsCache[guildId] && levelsCache[guildId][userId]) {
    delete levelsCache[guildId][userId];
    scheduleLevelsSave();
    return true;
  }
  return false;
}

/**
 * Reset seluruh data leveling di server
 */
function resetGuild(guildId) {
  if (!levelsCache) loadLevels();
  if (levelsCache[guildId]) {
    delete levelsCache[guildId];
    scheduleLevelsSave();
    return true;
  }
  return false;
}

/**
 * Mendapatkan ranking posisi server satu member (#1, #2, dst.)
 * @param {string} guildId
 * @param {string} userId
 */
function getUserRank(guildId, userId) {
  if (!levelsCache) loadLevels();
  const guildData = levelsCache[guildId] || {};
  const sorted = Object.entries(guildData)
    .sort(([, a], [, b]) => (b.xp || 0) - (a.xp || 0));

  const index = sorted.findIndex(([id]) => id === userId);
  return {
    rank: index !== -1 ? index + 1 : sorted.length + 1,
    totalMembers: sorted.length,
  };
}

/**
 * Mengambil daftar Leaderboard Top Member dengan pagination
 * @param {string} guildId
 * @param {number} [page=1]
 * @param {number} [limit=10]
 */
function getLeaderboard(guildId, page = 1, limit = 10, sortBy = 'xp') {
  if (!levelsCache) loadLevels();
  const guildData = levelsCache[guildId] || {};
  const sorted = Object.entries(guildData)
    .map(([userId, data]) => ({
      userId,
      ...data,
      level: data.level !== undefined ? data.level : getLevelFromTotalXp(data.xp || 0),
    }))
    .sort((a, b) => {
      if (sortBy === 'messages') return (b.messages || 0) - (a.messages || 0);
      if (sortBy === 'voice') return (b.voiceSeconds || 0) - (a.voiceSeconds || 0);
      return (b.xp || 0) - (a.xp || 0);
    });

  const totalMembers = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalMembers / limit));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (currentPage - 1) * limit;
  const entries = sorted.slice(startIndex, startIndex + limit).map((entry, idx) => ({
    ...entry,
    position: startIndex + idx + 1,
  }));

  return {
    entries,
    currentPage,
    totalPages,
    totalMembers,
    sortBy,
  };
}

/**
 * Menangani pemberian Role Rewards saat naik level
 * @param {import('discord.js').GuildMember} member
 * @param {number} newLevel
 * @param {Object} serverConfig
 */
async function handleRoleRewards(member, newLevel, serverConfig) {
  const rewards = serverConfig.levelingRoleRewards || {};
  if (!rewards || Object.keys(rewards).length === 0) return null;

  const botMember = member.guild.members.me;
  if (!botMember || !botMember.permissions.has(PermissionFlagsBits.ManageRoles)) return null;

  let awardedRole = null;
  const stackRoles = serverConfig.levelingStackRoles !== false;

  // Cari reward yang memenuhi syarat sampai level saat ini
  const rewardLevels = Object.keys(rewards)
    .map((lvl) => parseInt(lvl, 10))
    .filter((lvl) => !isNaN(lvl))
    .sort((a, b) => a - b);

  const highestQualifying = rewardLevels.filter((lvl) => lvl <= newLevel).pop();

  for (const lvl of rewardLevels) {
    const roleId = rewards[String(lvl)];
    const role = member.guild.roles.cache.get(roleId);
    if (!role) continue;

    // Pastikan posisi role bot lebih tinggi
    if (botMember.roles.highest.position <= role.position) continue;

    if (lvl <= newLevel) {
      if (stackRoles || lvl === highestQualifying) {
        if (!member.roles.cache.has(role.id)) {
          await member.roles.add(role).catch(() => {});
          awardedRole = role;
        }
      } else if (!stackRoles && member.roles.cache.has(role.id)) {
        await member.roles.remove(role).catch(() => {});
      }
    }
  }

  return awardedRole;
}

/**
 * Mengirimkan pesan/pengumuman kenaikan level
 * @param {import('discord.js').Message|Object} context
 * @param {import('discord.js').GuildMember} member
 * @param {number} newLevel
 * @param {number} totalXp
 * @param {import('discord.js').Role|null} awardedRole
 * @param {Object} serverConfig
 */
async function sendLevelUpAnnouncement(context, member, newLevel, totalXp, awardedRole, serverConfig) {
  const mode = serverConfig.levelingChannelMode || 'current';
  if (mode === 'none') return;

  let targetChannel = null;
  if (mode === 'current') {
    targetChannel = context.channel;
  } else if (mode === 'channel' && serverConfig.levelingChannel) {
    targetChannel = member.guild?.channels?.cache?.get(serverConfig.levelingChannel);
  }

  const tier = getRankTier(newLevel);
  const cardMode = serverConfig.levelingCardMode || 'card';

  // Siapkan teks template default
  const rawMsg = serverConfig.levelingMessage || 'Selamat {user}! Kamu berhasil naik ke **Level {level}**! 🎉';
  const roleText = awardedRole ? `\n🎁 **Hadiah Role Didapatkan:** <@&${awardedRole.id}>` : '';
  const formattedText = rawMsg
    .replace(/{user}/g, `<@${member.id}>`)
    .replace(/{username}/g, member.displayName || member.user?.username || 'Member')
    .replace(/{level}/g, String(newLevel))
    .replace(/{xp}/g, Number(totalXp).toLocaleString('id-ID'))
    .replace(/{role}/g, awardedRole ? `@${awardedRole.name}` : '')
    .replace(/{server}/g, member.guild?.name || 'Server') + roleText;

  // Render melalui Universal Message Engine
  let rendered = null;
  try {
    const { messageRenderer } = require('./messages/messageRenderer.js');
    rendered = await messageRenderer.render(member.guild?.id, 'LEVEL_UP_MSG', {
      guild: member.guild,
      user: member.user,
      member,
      level: newLevel,
      xp: Number(totalXp).toLocaleString('id-ID'),
      tierName: tier.name,
      tierEmoji: tier.emoji,
      role: awardedRole ? `<@&${awardedRole.id}>` : '',
    });
  } catch (_) {}

  // 1. Kirim via DM jika mode = 'dm'
  if (mode === 'dm') {
    if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
      await member.send(rendered).catch(() => {});
      return;
    }

    try {
      const titleTemplate = serverConfig.levelingTitle || '🎉 NAIK LEVEL • {guild}';
      const footerTemplate = serverConfig.levelingFooter || '{guild} • Sistem Leveling Otomatis';
      const finalTitle = titleTemplate
        .replace(/{user}/g, member.displayName || member.user.username)
        .replace(/{level}/g, String(newLevel))
        .replace(/{tier_emoji}/g, tier.emoji)
        .replace(/{tier_name}/g, tier.name)
        .replace(/{guild}/g, member.guild?.name || 'Server');
      const finalFooter = footerTemplate
        .replace(/{user}/g, member.displayName || member.user.username)
        .replace(/{level}/g, String(newLevel))
        .replace(/{guild}/g, member.guild?.name || 'Server');
      const embedColor = serverConfig.levelingColor || config.colors.primary || '#5865F2';

      const dmEmbed = new EmbedBuilder()
        .setColor(embedColor)
        .setTitle(finalTitle)
        .setDescription(formattedText)
        .setThumbnail(member.user?.displayAvatarURL?.({ dynamic: true }) || null)
        .setFooter({ text: finalFooter })
        .setTimestamp();

      await member.send({ embeds: [dmEmbed] }).catch(() => {});
      return;
    } catch (_) {}
  }

  if (!targetChannel) return;

  // 2. Mode Kartu Canvas Level Up
  if (cardMode === 'card') {
    try {
      const { generateLevelUpCard } = require('./rankCard.js');
      const attachment = await generateLevelUpCard({
        username: member.user?.username || 'User',
        displayName: member.displayName || member.user?.username || 'Member',
        avatarUrl: member.user?.displayAvatarURL?.({ extension: 'png', size: 256, forceStatic: true }),
        level: newLevel,
        serverName: member.guild?.name || 'Server',
        roleName: awardedRole ? awardedRole.name : null,
      });

      if (attachment) {
        if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
          const payload = { ...rendered, files: [attachment] };
          await targetChannel.send(payload).catch(() => {});
          return;
        }

        await targetChannel.send({
          content: formattedText,
          files: [attachment],
        }).catch(() => {});
        return;
      }
    } catch (cardErr) {
      console.warn('[LEVEL CARD RENDER WARN]', cardErr.message);
    }
  }

  // 3. Fallback Mode Embed / Universal Engine Render
  if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
    await targetChannel.send(rendered).catch(() => {});
    return;
  }

  if (cardMode === 'embed' || cardMode === 'card') {
    const titleTemplate = serverConfig.levelingTitle || '🎉 LEVEL UP! {tier_emoji} Level {level}';
    const footerTemplate = serverConfig.levelingFooter || '{guild} • Tingkatkan terus aktivitasmu!';
    const finalTitle = titleTemplate
      .replace(/{user}/g, member.displayName || member.user.username)
      .replace(/{level}/g, String(newLevel))
      .replace(/{tier_emoji}/g, tier.emoji)
      .replace(/{tier_name}/g, tier.name)
      .replace(/{guild}/g, member.guild?.name || 'Server');
    const finalFooter = footerTemplate
      .replace(/{user}/g, member.displayName || member.user.username)
      .replace(/{level}/g, String(newLevel))
      .replace(/{guild}/g, member.guild?.name || 'Server');
    const embedColor = serverConfig.levelingColor || tier.color || config.colors.primary;

    const embed = new EmbedBuilder()
      .setColor(embedColor)
      .setTitle(finalTitle)
      .setDescription(formattedText)
      .setThumbnail(member.user?.displayAvatarURL?.({ dynamic: true }) || null)
      .addFields(
        { name: '🎖️ Gelar Peringkat', value: `\`${tier.emoji} ${tier.name}\``, inline: true },
        { name: '⭐ Total XP', value: `\`${Number(totalXp).toLocaleString('id-ID')} XP\``, inline: true }
      )
      .setFooter({ text: finalFooter })
      .setTimestamp();

    await targetChannel.send({ embeds: [embed] }).catch(() => {});
    return;
  }

  // 4. Mode Teks Biasa
  await targetChannel.send({ content: formattedText }).catch(() => {});
}

/**
 * Handler pesan untuk perolehan XP chat (Dipanggil dari messageCreate.js)
 * @param {import('discord.js').Message} message
 * @param {Object} serverConfig
 */
async function handleMessageXp(message, serverConfig) {
  // Fast-Exit jika leveling nonaktif
  if (!serverConfig.levelingEnabled) return;
  if (!message.guild || message.author.bot || message.webhookId) return;

  // Minimal panjang pesan agar tidak spam 1 huruf
  if (message.content.trim().length < 3 && message.attachments.size === 0) return;

  const guildId = message.guild.id;
  const userId = message.author.id;

  // Cek Channel Dikecualikan (Exempt)
  const exemptChannels = serverConfig.levelingExemptChannels || [];
  if (exemptChannels.includes(message.channel.id) || exemptChannels.includes(message.channel.parentId)) {
    return;
  }

  // Cek Role Dikecualikan
  const exemptRoles = serverConfig.levelingExemptRoles || [];
  if (exemptRoles.length > 0 && message.member?.roles?.cache?.some((r) => exemptRoles.includes(r.id))) {
    return;
  }

  // Cek Cooldown XP (Default 60 detik)
  const cooldownSec = serverConfig.levelingCooldownSec !== undefined ? Number(serverConfig.levelingCooldownSec) : 60;
  const cooldownMs = cooldownSec * 1000;
  const cooldownKey = `${guildId}:${userId}`;
  const lastTime = messageCooldowns.get(cooldownKey) || 0;
  const now = Date.now();

  if (now - lastTime < cooldownMs) {
    return; // Masih dalam cooldown
  }

  messageCooldowns.set(cooldownKey, now);

  // Hitung XP Acak (Default 15 - 25 XP)
  const minXp = serverConfig.levelingMinXp !== undefined ? Number(serverConfig.levelingMinXp) : 15;
  const maxXp = serverConfig.levelingMaxXp !== undefined ? Number(serverConfig.levelingMaxXp) : 25;
  let baseAmount = Math.floor(Math.random() * (maxXp - minXp + 1)) + minXp;

  // Cek Role Multiplier (Booster / VIP XP) + Global Event Multiplier (mis. 2x XP) + Daily Streak Bonus
  const multipliers = serverConfig.levelingMultipliers || {};
  let highestMultiplier = 1;

  if (message.member?.roles?.cache) {
    for (const [rId, mult] of Object.entries(multipliers)) {
      if (message.member.roles.cache.has(rId)) {
        const val = parseFloat(mult);
        if (!isNaN(val) && val > highestMultiplier) {
          highestMultiplier = val;
        }
      }
    }
  }

  const globalMult = Math.max(1, parseFloat(serverConfig.levelingGlobalMultiplier) || 1);

  // Update Daily Activity Streak (bonus +5% per hari berturut-turut, maks +50%)
  const userObj = getUserData(guildId, userId);
  const todayKey = getTodayDateKey();
  if (userObj.lastActiveDate !== todayKey) {
    if (userObj.lastActiveDate === getYesterdayDateKey()) {
      userObj.streakDays = (userObj.streakDays || 1) + 1;
    } else {
      userObj.streakDays = 1;
    }
    userObj.lastActiveDate = todayKey;
  }
  const streakBonusMult = 1 + Math.min(0.5, Math.max(0, (userObj.streakDays || 1) - 1) * 0.05);

  const finalXp = Math.round(baseAmount * highestMultiplier * globalMult * streakBonusMult);

  // Tambahkan XP
  const result = addXp(guildId, userId, finalXp, { isMessage: true });

  // Tangani Kenaikan Level
  if (result.leveledUp) {
    const member = message.member || (await message.guild.members.fetch(userId).catch(() => null));
    if (member) {
      const awardedRole = await handleRoleRewards(member, result.newLevel, serverConfig);
      sendLevelUpAnnouncement(message, member, result.newLevel, result.totalXp, awardedRole, serverConfig).catch(() => {});
    }
  }
}

/**
 * Handler pelacakan Voice XP (Dipanggil dari voiceStateUpdate.js)
 * @param {import('discord.js').VoiceState} oldState
 * @param {import('discord.js').VoiceState} newState
 */
async function handleVoiceXp(oldState, newState) {
  const guild = newState.guild || oldState.guild;
  if (!guild) return;

  const serverConfig = getServerConfig(guild.id);
  if (!serverConfig.levelingEnabled || !serverConfig.levelingVoiceEnabled) return;

  const member = newState.member || oldState.member;
  if (!member || member.user.bot) return;

  const key = `${guild.id}:${member.id}`;
  const isJoined = !oldState.channelId && newState.channelId;
  const isLeft = oldState.channelId && !newState.channelId;
  const isSwitched = oldState.channelId && newState.channelId && oldState.channelId !== newState.channelId;

  const now = Date.now();

  // 1. Member Masuk Voice Room (abaikan AFK channel)
  if (isJoined || (isSwitched && !voiceStateMap.has(key))) {
    if (newState.channelId !== guild.afkChannelId) {
      voiceStateMap.set(key, { joinTime: now, channelId: newState.channelId });
    }
    return;
  }

  // 2. Member Keluar atau Pindah Room
  if (isLeft || isSwitched) {
    const session = voiceStateMap.get(key);
    voiceStateMap.delete(key);

    if (session && session.joinTime && session.channelId !== guild.afkChannelId) {
      const durationSec = Math.floor((now - session.joinTime) / 1000);
      // Minimal 60 detik di voice channel & tidak sedang self-deafened
      if (durationSec >= 60 && !oldState.selfDeaf) {
        // Karena member ini baru saja keluar, nonBotMembers >= 1 berarti sebelumnya ada >= 2 orang (bukan solo AFK)
        const oldChannel = guild.channels.cache.get(session.channelId);
        const remainingHumans = oldChannel ? oldChannel.members.filter((m) => !m.user.bot).size : 1;

        if (remainingHumans >= 1) {
          const minutes = Math.floor(durationSec / 60);
          const xpPerMin = serverConfig.levelingVoiceXpPerMin !== undefined ? Number(serverConfig.levelingVoiceXpPerMin) : 10;
          const globalMult = Math.max(1, parseFloat(serverConfig.levelingGlobalMultiplier) || 1);
          const voiceXp = Math.round(minutes * xpPerMin * globalMult);

          // Catat menit voice chat untuk quest & badges
          try {
            const { recordProgress: recordQuestProgress } = require('./questManager.js');
            recordQuestProgress(guild.id, member.id, 'voice', minutes);
          } catch (_) {}

          if (voiceXp > 0) {
            const result = addXp(guild.id, member.id, voiceXp, { voiceSeconds: durationSec });
            if (result.leveledUp) {
              const awardedRole = await handleRoleRewards(member, result.newLevel, serverConfig);
              const fallbackChannel = guild.systemChannel || (guild.channels.cache.find((c) => c.isTextBased?.()));
              sendLevelUpAnnouncement(
                { channel: fallbackChannel },
                member,
                result.newLevel,
                result.totalXp,
                awardedRole,
                serverConfig
              ).catch(() => {});
            }
          }
        }
      }
    }

    if (isSwitched) {
      voiceStateMap.set(key, { joinTime: now, channelId: newState.channelId });
    }
  }
}

function updateUserProfile(guildId, userId, data = {}) {
  const user = getUserData(guildId, userId);
  if (data.bannerUrl !== undefined) user.bannerUrl = data.bannerUrl;
  if (data.accentColor !== undefined) user.accentColor = data.accentColor;
  if (data.bio !== undefined) user.bio = data.bio;
  scheduleLevelsSave();
  return user;
}

function formatVoiceTime(seconds) {
  const sec = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}j ${m}m`;
  if (m > 0) return `${m}m`;
  return `${sec}d`;
}

function buildLeaderboardPayload(guild, targetPage = 1, callerUserId = null, sortBy = 'xp') {
  const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
  const config = require('../config.json');
  const serverConfig = getServerConfig(guild.id);
  const page = Math.max(1, parseInt(targetPage, 10) || 1);
  const mode = ['xp', 'messages', 'voice'].includes(sortBy) ? sortBy : 'xp';
  const { entries, currentPage, totalPages, totalMembers } = getLeaderboard(guild.id, page, 10, mode);
  const callerData = callerUserId ? getUserData(guild.id, callerUserId) : null;
  const callerProg = callerData ? getLevelProgress(callerData.xp || 0) : null;
  const callerRank = callerUserId ? getUserRank(guild.id, callerUserId) : null;

  const modeTitle = mode === 'messages'
    ? '💬 Top Chat Teraktif'
    : mode === 'voice'
      ? '🎙️ Top Voice Terlama'
      : '⭐ Top Level & XP';

  const globalMult = parseFloat(serverConfig.levelingGlobalMultiplier) || 1;
  const eventBanner = globalMult > 1 ? `⚡ **EVENT ${globalMult}x XP SEDANG AKTIF!**\n\n` : '';

  const medals = ['🥇', '🥈', '🥉'];
  let desc = '';
  if (entries.length === 0) {
    desc = `${eventBanner}*(Belum ada data member yang aktif mengumpulkan XP di server ini)*\n\nMulai kirim pesan dan aktif di voice channel untuk meraih peringkat teratas!`;
  } else {
    desc = eventBanner + entries
      .map((e) => {
        const medal = medals[e.position - 1] || `\`#${e.position}\``;
        const tier = getRankTier(e.level);
        const xpFormatted = Number(e.xp || 0).toLocaleString('id-ID');
        const msgs = Number(e.messages || 0).toLocaleString('id-ID');
        const voiceStr = formatVoiceTime(e.voiceSeconds || 0);
        const streakStr = (e.streakDays || 0) >= 2 ? ` • 🔥 ${e.streakDays}h` : '';

        return (
          `${medal} <@${e.userId}>\n` +
          `> ${tier.emoji} **Lv.${e.level}** (${tier.name}) • \`${xpFormatted} XP\` • 💬 \`${msgs}\` • 🎙️ \`${voiceStr}\`${streakStr}`
        );
      })
      .join('\n\n');
  }

  const embed = new EmbedBuilder()
    .setColor(globalMult > 1 ? '#F59E0B' : (config.colors?.primary || '#5865F2'))
    .setAuthor({
      name: `🏆 Papan Peringkat • ${guild.name}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(`${modeTitle} (Halaman ${currentPage}/${totalPages})`)
    .setDescription(desc)
    .setFooter({
      text: `Total ${totalMembers} Anggota Terdata • Halaman ${currentPage} dari ${totalPages}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();

  if (callerRank && callerProg) {
    embed.addFields({
      name: '👤 Peringkat Anda',
      value: `Posisi: **#${callerRank.rank}** dari ${totalMembers} member • **Level ${callerProg.level}** (\`${Number(callerProg.totalXp).toLocaleString('id-ID')} XP\`)`,
      inline: false,
    });
  }

  const rowFilter = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`lb_page|1|xp`)
      .setLabel('Top XP')
      .setStyle(mode === 'xp' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('⭐'),
    new ButtonBuilder()
      .setCustomId(`lb_page|1|messages`)
      .setLabel('Top Chat')
      .setStyle(mode === 'messages' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('💬'),
    new ButtonBuilder()
      .setCustomId(`lb_page|1|voice`)
      .setLabel('Top Voice')
      .setStyle(mode === 'voice' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🎙️')
  );

  const rowNav = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`lb_page|${currentPage - 1}|${mode}|prev`)
      .setLabel('◀ Sebelumnya')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(currentPage <= 1),
    new ButtonBuilder()
      .setCustomId(`lb_page|${currentPage + 1}|${mode}|next`)
      .setLabel('Berikutnya ▶')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(currentPage >= totalPages),
    new ButtonBuilder()
      .setCustomId(`lb_page|${currentPage}|${mode}|refresh`)
      .setLabel('Segarkan')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄')
  );

  return { embeds: [embed], components: [rowFilter, rowNav] };
}

/**
 * Render payload Leaderboard via Universal Message Engine dengan fallback
 */
async function renderLeaderboardPayload(guild, page = 1, callerUserId = null) {
  const fallbackPayload = buildLeaderboardPayload(guild, page, callerUserId);
  try {
    const { messageRenderer } = require('./messages/messageRenderer.js');
    const lbData = getLeaderboard(guild.id, page, 10);
    const callerData = callerUserId ? getUserData(guild.id, callerUserId) : null;
    const callerProg = callerData ? getLevelProgress(callerData.xp || 0) : null;
    const callerRank = callerUserId ? getUserRank(guild.id, callerUserId) : null;

    const rendered = await messageRenderer.render(guild.id, 'LEVEL_LEADERBOARD', {
      guild,
      server: guild.name,
      page,
      totalPages: lbData.totalPages,
      totalMembers: lbData.totalMembers,
      rank: callerRank?.rank || 'N/A',
      level: callerProg?.level || '0',
      xp: callerProg ? Number(callerProg.totalXp).toLocaleString('id-ID') : '0',
    });

    if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
      if (rendered.embeds?.[0] && fallbackPayload.embeds?.[0]?.data?.description) {
        rendered.embeds[0].setDescription(fallbackPayload.embeds[0].data.description);
        if (fallbackPayload.embeds[0].data.fields) {
          rendered.embeds[0].addFields(...fallbackPayload.embeds[0].data.fields);
        }
      }
      return {
        content: rendered.content,
        embeds: rendered.embeds || fallbackPayload.embeds,
        components: fallbackPayload.components,
      };
    }
  } catch (_) {}

  return fallbackPayload;
}

module.exports = {
  getTotalXpForLevel,
  getLevelFromTotalXp,
  getLevelProgress,
  getRankTier,
  getUserData,
  updateUserProfile,
  addXp,
  setXp,
  setLevel,
  resetUser,
  resetGuild,
  getUserRank,
  getLeaderboard,
  buildLeaderboardPayload,
  renderLeaderboardPayload,
  handleRoleRewards,
  sendLevelUpAnnouncement,
  handleMessageXp,
  handleVoiceXp,
  flushLevelsSync,
  formatVoiceTime,
};
