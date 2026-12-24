const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const STATS_FILE = path.join(DATA_DIR, 'chatDropStats.json');

// Counter pesan per channel: channelId -> number
const channelMsgCounters = new Map();
// Timestamp drop terakhir per channel: channelId -> number
const channelLastDropAt = new Map();
// Active drops: dropId -> dropData
const activeDrops = new Map();

// Persistent stats per guild: { [guildId]: { users: { [userId]: { claims, coins, fastestMs, mythicCount } }, fastestRecord: { userId, ms } } }
let statsStore = {};
let saveTimer = null;

function loadStats() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STATS_FILE)) {
      statsStore = JSON.parse(fs.readFileSync(STATS_FILE, 'utf-8') || '{}');
    }
  } catch (err) {
    console.warn('[CHATDROP STATS LOAD WARN]', err.message);
    statsStore = {};
  }
}

function scheduleSaveStats() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) await fs.promises.mkdir(DATA_DIR, { recursive: true });
      await fs.promises.writeFile(STATS_FILE, JSON.stringify(statsStore, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[CHATDROP STATS SAVE WARN]', err.message);
    }
  }, 500);
}

loadStats();

const DROP_TIERS = [
  { key: 'COMMON', label: 'Peti Kayu Harta Karun', badge: 'COMMON', emoji: '📦', color: '#10B981', weight: 50, minCoins: 75, maxCoins: 150, xp: 30 },
  { key: 'RARE', label: 'Peti Perak Langka', badge: 'RARE', emoji: '🪙', color: '#3B82F6', weight: 28, minCoins: 200, maxCoins: 350, xp: 65 },
  { key: 'EPIC', label: 'Peti Berlian Epik', badge: 'EPIC', emoji: '💎', color: '#A855F7', weight: 14, minCoins: 400, maxCoins: 650, xp: 110 },
  { key: 'LEGENDARY', label: 'Peti Emas Legendaris', badge: 'LEGENDARY', emoji: '👑', color: '#F59E0B', weight: 6, minCoins: 750, maxCoins: 1100, xp: 180 },
  { key: 'MYTHIC', label: 'Peti Kosmik Jackpot!', badge: 'MYTHIC', emoji: '🌌', color: '#EC4899', weight: 2, minCoins: 1500, maxCoins: 2500, xp: 300 },
];

const KEY_CHOICES = [
  { key: 'gold', label: 'Kunci Emas', emoji: '🔑' },
  { key: 'silver', label: 'Kunci Perak', emoji: '🗝️' },
  { key: 'bolt', label: 'Kunci Petir', emoji: '⚡' },
];

function rollDropTier() {
  const totalWeight = DROP_TIERS.reduce((sum, t) => sum + t.weight, 0);
  let roll = crypto.randomInt(0, totalWeight);
  for (const tier of DROP_TIERS) {
    if (roll < tier.weight) {
      const coins = crypto.randomInt(tier.minCoins, tier.maxCoins + 1);
      return { ...tier, coins };
    }
    roll -= tier.weight;
  }
  const fallback = DROP_TIERS[0];
  return { ...fallback, coins: fallback.minCoins };
}

/**
 * Memilih mode event drop:
 * - 'fastest' (50%): Rebutan 1 pemenang tercepat (+ speed bonus jika < 3 detik)
 * - 'party' (25%): Peti Berjamaah (hingga 5 pemenang berbeda!)
 * - 'key' (25%): Peti Terkunci (pilih kunci yang benar dari 3 tombol, anti auto-clicker)
 */
function rollDropMode() {
  const r = crypto.randomInt(0, 100);
  if (r < 50) return 'fastest';
  if (r < 75) return 'party';
  return 'key';
}

function recordClaimStat(guildId, userId, coins, reactionMs, tierKey) {
  if (!statsStore[guildId]) {
    statsStore[guildId] = { users: {}, fastestRecord: null };
  }
  const g = statsStore[guildId];
  if (!g.users[userId]) {
    g.users[userId] = { claims: 0, coins: 0, fastestMs: null, mythicCount: 0 };
  }
  const u = g.users[userId];
  u.claims += 1;
  u.coins += coins;
  if (tierKey === 'MYTHIC' || tierKey === 'LEGENDARY') {
    u.mythicCount = (u.mythicCount || 0) + 1;
  }
  if (reactionMs > 0 && (u.fastestMs === null || reactionMs < u.fastestMs)) {
    u.fastestMs = reactionMs;
  }

  let isServerFastest = false;
  if (reactionMs > 0 && (!g.fastestRecord || reactionMs < g.fastestRecord.ms)) {
    g.fastestRecord = { userId, ms: reactionMs };
    isServerFastest = true;
  }

  scheduleSaveStats();
  return { userStats: u, isServerFastest };
}

async function grantReward(guildId, userId, dropId, coins, xp, label) {
  let rewarded = false;
  try {
    const economyService = require('./economyService.js');
    await economyService.modifyBalance({
      guildId,
      userId,
      amount: coins,
      type: 'CHAT_DROP',
      description: `Klaim ${label}`,
      idempotencyKey: `chatdrop_${dropId}_${userId}`,
    });
    rewarded = true;
  } catch (_) {}

  if (!rewarded) {
    try {
      const { addCoins } = require('./gameManager.js');
      addCoins(guildId, userId, coins);
    } catch (_) {}
  }

  try {
    const { levelAchievementManager } = require('./levelAchievementManager.js');
    levelAchievementManager.awardXp({
      guildId,
      userId,
      amount: xp,
      source: 'admin',
      cooldownMs: 0,
    }).catch(() => {});
  } catch (_) {}
}

function buildLeaderboardEmbed(guildId, guildName) {
  const g = statsStore[guildId] || { users: {}, fastestRecord: null };
  const top = Object.entries(g.users || {})
    .sort((a, b) => b[1].claims - a[1].claims || b[1].coins - a[1].coins)
    .slice(0, 8);

  const lines = top.length > 0
    ? top.map(([uid, s], idx) => {
        const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `\`#${idx + 1}\``;
        const fastStr = s.fastestMs ? ` • ⚡ ${(s.fastestMs / 1000).toFixed(2)}d` : '';
        return `${medal} <@${uid}> — **${s.claims}x klaim** • 💰 \`${s.coins.toLocaleString('id-ID')}\`${fastStr}`;
      })
    : ['_Belum ada pemburu harta karun yang tercatat di server ini._'];

  const fastestText = g.fastestRecord
    ? `⚡ <@${g.fastestRecord.userId}> (**${(g.fastestRecord.ms / 1000).toFixed(2)} detik**)`
    : '_Belum ada rekor_';

  return new EmbedBuilder()
    .setColor('#F59E0B')
    .setTitle(`🏆 Papan Peringkat Pemburu Chat Drop • ${guildName}`)
    .setDescription(lines.join('\n'))
    .addFields({ name: '⚡ Rekor Refleks Tercepat Server', value: fastestText, inline: false })
    .setFooter({ text: 'Terus aktif mengobrol untuk memicu peti harta karun berikutnya!' })
    .setTimestamp();
}

function buildPartyEmbed(drop) {
  const claimersText = drop.claimers.length > 0
    ? drop.claimers.map((c, i) => `${i + 1}. <@${c.userId}> — 💰 \`+${c.coins}\` • ⚡ \`+${c.xp} XP\``).join('\n')
    : '_Belum ada yang mengklaim — ayo serbu!_';

  const isFull = drop.claimers.length >= drop.maxWinners;
  return new EmbedBuilder()
    .setColor(isFull ? '#22C55E' : drop.tier.color)
    .setTitle(`${drop.tier.emoji} [PARTY DROP • ${drop.tier.badge}] ${drop.tier.label}!`)
    .setDescription(
      isFull
        ? '🎉 **Semua slot peti berjamaah telah habis diklaim!**'
        : `Peti besar jatuh untuk **${drop.maxWinners} member tercepat**!\nKlik tombol di bawah sebelum <t:${Math.floor(drop.expiresAt / 1000)}:R>!`
    )
    .addFields(
      { name: `👥 Pemburu (${drop.claimers.length}/${drop.maxWinners})`, value: claimersText, inline: false }
    )
    .setFooter({ text: 'Party Chat Drop • 1x klaim per member' })
    .setTimestamp();
}

/**
 * Memunculkan peti harta karun di channel tertentu (mendukung mode fastest, party, key)
 */
async function spawnChatDrop(channel, guildId, durationSec = 60, forcedMode = null) {
  if (!channel || !guildId) return null;

  const dropId = crypto.randomBytes(6).toString('hex');
  const reward = rollDropTier();
  const mode = forcedMode || rollDropMode();
  const spawnedAt = Date.now();
  const expiresAt = spawnedAt + durationSec * 1000;

  let embed;
  let row;
  let targetKeyObj = null;

  if (mode === 'party') {
    const maxWinners = 5;
    const dropDraft = { tier: reward, maxWinners, claimers: [], expiresAt };
    embed = buildPartyEmbed(dropDraft);
    row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`chat_drop_claim|${dropId}`)
        .setLabel(`Ambil Bagian (0/${maxWinners})`)
        .setStyle(ButtonStyle.Success)
        .setEmoji('🎉')
    );
  } else if (mode === 'key') {
    targetKeyObj = KEY_CHOICES[crypto.randomInt(0, KEY_CHOICES.length)];
    // Acak urutan 3 tombol kunci
    const shuffledKeys = [...KEY_CHOICES];
    for (let i = shuffledKeys.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [shuffledKeys[i], shuffledKeys[j]] = [shuffledKeys[j], shuffledKeys[i]];
    }

    embed = new EmbedBuilder()
      .setColor(reward.color)
      .setTitle(`${reward.emoji} [${reward.badge}] ${reward.label} Terkunci!`)
      .setDescription(
        `Sebuah peti terkunci jatuh di saluran ini!\n` +
        `🔐 **Petunjuk Kunci:** Klik tombol **${targetKeyObj.emoji} ${targetKeyObj.label}** untuk membuka peti sebelum <t:${Math.floor(expiresAt / 1000)}:R>!`
      )
      .addFields(
        { name: '🎁 Isi Peti', value: `💰 **${reward.minCoins}–${reward.maxCoins} Koin** • ⚡ **+${reward.xp} XP**`, inline: false }
      )
      .setFooter({ text: 'Key Challenge Drop • Pilih kunci yang benar!' })
      .setTimestamp();

    row = new ActionRowBuilder().addComponents(
      shuffledKeys.map((k) =>
        new ButtonBuilder()
          .setCustomId(`chat_drop_claim|${dropId}|${k.key}`)
          .setLabel(k.label)
          .setStyle(ButtonStyle.Primary)
          .setEmoji(k.emoji)
      )
    );
  } else {
    embed = new EmbedBuilder()
      .setColor(reward.color)
      .setTitle(`${reward.emoji} [${reward.badge}] ${reward.label} Muncul!`)
      .setDescription(
        `Sebuah peti harta karun jatuh di saluran ini!\n` +
        `Siapa paling cepat klik tombol di bawah sebelum <t:${Math.floor(expiresAt / 1000)}:R>!\n` +
        `⚡ *Bonus Refleks: Klaim di bawah 3 detik untuk tambahan **+25 Koin**!*`
      )
      .addFields(
        { name: '🎁 Perkiraan Hadiah', value: `💰 **${reward.minCoins}–${reward.maxCoins} Koin** • ⚡ **+${reward.xp} XP**`, inline: false }
      )
      .setFooter({ text: 'Fastest Chat Drop • Hanya 1 pemenang tercepat!' })
      .setTimestamp();

    row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`chat_drop_claim|${dropId}`)
        .setLabel('Klaim Harta Karun!')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🎁')
    );
  }

  const sentMsg = await channel.send({ embeds: [embed], components: [row] }).catch(() => null);
  if (!sentMsg) return null;

  channelLastDropAt.set(channel.id, spawnedAt);
  channelMsgCounters.set(channel.id, 0);

  const dropData = {
    dropId,
    guildId,
    channelId: channel.id,
    messageId: sentMsg.id,
    mode,
    tier: reward,
    coins: reward.coins,
    xp: reward.xp,
    targetKey: targetKeyObj ? targetKeyObj.key : null,
    targetKeyLabel: targetKeyObj ? `${targetKeyObj.emoji} ${targetKeyObj.label}` : null,
    maxWinners: mode === 'party' ? 5 : 1,
    claimers: [],
    wrongKeyUsers: new Set(),
    spawnedAt,
    expiresAt,
    timer: null,
  };

  const timer = setTimeout(async () => {
    const stillActive = activeDrops.get(dropId);
    if (!stillActive) return;
    activeDrops.delete(dropId);

    const lbBtn = new ButtonBuilder()
      .setCustomId('chat_drop_lb')
      .setLabel('Top Pemburu')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🏆');

    if (stillActive.mode === 'party' && stillActive.claimers.length > 0) {
      const doneEmbed = buildPartyEmbed(stillActive)
        .setColor('#22C55E')
        .setTitle(`🎉 [PARTY DROP SELESAI] ${stillActive.tier.label}`);
      const doneRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`chat_drop_done|${dropId}`).setLabel(`Selesai (${stillActive.claimers.length}/${stillActive.maxWinners})`).setStyle(ButtonStyle.Secondary).setDisabled(true),
        lbBtn
      );
      await sentMsg.edit({ embeds: [doneEmbed], components: [doneRow] }).catch(() => {});
      return;
    }

    const expiredEmbed = EmbedBuilder.from(embed)
      .setColor('#6B7280')
      .setTitle(`💨 ${reward.label} Telah Menghilang`)
      .setDescription('Sayang sekali, tidak ada yang sempat mengklaim peti harta karun ini tepat waktu.');

    const disabledRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`chat_drop_expired|${dropId}`).setLabel('Kedaluwarsa').setStyle(ButtonStyle.Secondary).setEmoji('⌛').setDisabled(true),
      lbBtn
    );

    await sentMsg.edit({ embeds: [expiredEmbed], components: [disabledRow] }).catch(() => {});
  }, durationSec * 1000);
  if (typeof timer.unref === 'function') timer.unref();

  dropData.timer = timer;
  activeDrops.set(dropId, dropData);
  return dropData;
}

/**
 * Mencatat aktivitas pesan untuk memicu Random Chat Drop secara otomatis
 */
async function trackMessageForDrop(message, serverConfig) {
  if (!message?.guild || !message.channel || !serverConfig?.chatDropEnabled) return false;

  const channelId = message.channel.id;
  if (serverConfig.trapChannel === channelId || serverConfig.suggestionFormChannel === channelId) {
    return false;
  }

  const allowedChannels = Array.isArray(serverConfig.chatDropChannels) ? serverConfig.chatDropChannels : [];
  if (allowedChannels.length > 0 && !allowedChannels.includes(channelId)) {
    return false;
  }

  for (const drop of activeDrops.values()) {
    if (drop.channelId === channelId) return false;
  }

  const count = (channelMsgCounters.get(channelId) || 0) + 1;
  channelMsgCounters.set(channelId, count);

  const interval = Math.max(10, Number(serverConfig.chatDropInterval) || 35);
  const cooldownMs = Math.max(60, Number(serverConfig.chatDropCooldownSec) || 600) * 1000;
  const lastDrop = channelLastDropAt.get(channelId) || 0;

  if (count >= interval && Date.now() - lastDrop >= cooldownMs) {
    await spawnChatDrop(message.channel, message.guild.id);
    return true;
  }

  return false;
}

/**
 * Menangani klaim peti harta karun (Fastest, Party Chest, atau Key Challenge)
 */
async function claimDrop(dropId, interaction, chosenKey = null) {
  const drop = activeDrops.get(dropId);
  if (!drop) {
    return interaction.reply({
      content: '⌛ Peti harta karun ini sudah habis diklaim atau sudah kedaluwarsa!',
      flags: MessageFlags.Ephemeral,
    });
  }

  const guildId = interaction.guildId;
  const userId = interaction.user.id;
  const reactionMs = Math.max(100, Date.now() - drop.spawnedAt);

  // Mode Key Challenge: validasi kunci yang dipilih
  if (drop.mode === 'key') {
    if (drop.wrongKeyUsers.has(userId)) {
      return interaction.reply({
        content: '🔒 Kunci kamu tadi patah di peti ini! Tunggu peti berikutnya ya.',
        flags: MessageFlags.Ephemeral,
      });
    }
    if (chosenKey !== drop.targetKey) {
      drop.wrongKeyUsers.add(userId);
      return interaction.reply({
        content: `❌ Salah kunci! Peti ini membutuhkan **${drop.targetKeyLabel}**.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  }

  // Mode Party Chest: hingga 5 pemenang berbeda
  if (drop.mode === 'party') {
    if (drop.claimers.some((c) => c.userId === userId)) {
      return interaction.reply({
        content: '✅ Kamu sudah mengambil bagianmu dari peti berjamaah ini!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const shareCoins = Math.max(40, Math.round(drop.coins * (0.45 + crypto.randomInt(0, 26) / 100)));
    const shareXp = Math.max(15, Math.round(drop.xp * 0.6));
    drop.claimers.push({ userId, coins: shareCoins, xp: shareXp, reactionMs });

    const isFull = drop.claimers.length >= drop.maxWinners;
    if (isFull) {
      activeDrops.delete(dropId);
      if (drop.timer) clearTimeout(drop.timer);
    }

    await grantReward(guildId, userId, dropId, shareCoins, shareXp, drop.tier.label);
    recordClaimStat(guildId, userId, shareCoins, reactionMs, drop.tier.key);

    const updatedEmbed = buildPartyEmbed(drop);
    const updatedRow = new ActionRowBuilder().addComponents(
      isFull
        ? [
            new ButtonBuilder().setCustomId(`chat_drop_done|${dropId}`).setLabel(`Habis (${drop.maxWinners}/${drop.maxWinners})`).setStyle(ButtonStyle.Secondary).setEmoji('✅').setDisabled(true),
            new ButtonBuilder().setCustomId('chat_drop_lb').setLabel('Top Pemburu').setStyle(ButtonStyle.Secondary).setEmoji('🏆'),
          ]
        : [
            new ButtonBuilder().setCustomId(`chat_drop_claim|${dropId}`).setLabel(`Ambil Bagian (${drop.claimers.length}/${drop.maxWinners})`).setStyle(ButtonStyle.Success).setEmoji('🎉'),
          ]
    );

    await interaction.update({ embeds: [updatedEmbed], components: [updatedRow] }).catch(() => {});
    await interaction.followUp({
      content: `🎉 Kamu mendapatkan **+${shareCoins} Koin** dan **+${shareXp} XP** dari **${drop.tier.label}**!`,
      flags: MessageFlags.Ephemeral,
    }).catch(() => {});
    return { success: true, coins: shareCoins, xp: shareXp };
  }

  // Mode Fastest / Key Challenge (1 pemenang atomik)
  activeDrops.delete(dropId);
  if (drop.timer) clearTimeout(drop.timer);

  const speedBonus = drop.mode === 'fastest' && reactionMs <= 3000 ? 25 : 0;
  const totalCoins = drop.coins + speedBonus;

  await grantReward(guildId, userId, dropId, totalCoins, drop.xp, drop.tier.label);
  const { isServerFastest } = recordClaimStat(guildId, userId, totalCoins, reactionMs, drop.tier.key);

  const reactionSec = (reactionMs / 1000).toFixed(2);
  const bonusLine = speedBonus > 0 ? `\n• ⚡ **Speed Bonus (<3d):** \`+${speedBonus} Koin\`` : '';
  const recordLine = isServerFastest ? `\n• 🏆 **REKOR BARU REFLEKS TERCEPAT SERVER!**` : '';

  const claimedEmbed = new EmbedBuilder()
    .setColor('#22C55E')
    .setTitle(`🎉 [${drop.tier.badge}] ${drop.tier.label} Berhasil Diklaim!`)
    .setDescription(
      `Selamat ${interaction.user}! Kamu berhasil membuka peti dalam **${reactionSec} detik**!\n\n` +
      `• 💰 **Hadiah Koin:** \`+${totalCoins} Koin\`${bonusLine}\n` +
      `• ⚡ **Bonus XP:** \`+${drop.xp} XP\`${recordLine}`
    )
    .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
    .setFooter({ text: `Diklaim oleh ${interaction.user.username} • ${reactionSec} detik` })
    .setTimestamp();

  const doneRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`chat_drop_claimed|${dropId}`)
      .setLabel(`Diklaim oleh ${interaction.user.username} (${reactionSec}d)`)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('✅')
      .setDisabled(true),
    new ButtonBuilder()
      .setCustomId('chat_drop_lb')
      .setLabel('Top Pemburu')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🏆')
  );

  await interaction.update({ embeds: [claimedEmbed], components: [doneRow] }).catch(async () => {
    await interaction.reply({
      content: `🎉 Selamat ${interaction.user}! Kamu mendapatkan **+${totalCoins} Koin** dan **+${drop.xp} XP** dalam **${reactionSec} detik**!`,
    }).catch(() => {});
  });

  return { success: true, coins: totalCoins, xp: drop.xp, reactionMs };
}

function getActiveDropCount() {
  return activeDrops.size;
}

module.exports = {
  DROP_TIERS,
  rollDropTier,
  rollDropMode,
  spawnChatDrop,
  trackMessageForDrop,
  claimDrop,
  buildLeaderboardEmbed,
  getActiveDropCount,
};
