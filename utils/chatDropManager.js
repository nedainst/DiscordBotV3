const crypto = require('crypto');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } = require('discord.js');
const { getServerConfig } = require('../config/database.js');

// Counter pesan per channel: channelId -> number
const channelMsgCounters = new Map();
// Timestamp drop terakhir per channel: channelId -> number
const channelLastDropAt = new Map();
// Active drops: dropId -> { dropId, guildId, channelId, messageId, tier, coins, xp, expiresAt, timer }
const activeDrops = new Map();

const DROP_TIERS = [
  {
    key: 'COMMON',
    label: 'Peti Kayu Harta Karun',
    emoji: '📦',
    color: '#10B981',
    weight: 60,
    minCoins: 75,
    maxCoins: 150,
    xp: 30,
  },
  {
    key: 'RARE',
    label: 'Peti Perak Langka',
    emoji: '🪙',
    color: '#3B82F6',
    weight: 30,
    minCoins: 200,
    maxCoins: 350,
    xp: 65,
  },
  {
    key: 'LEGENDARY',
    label: 'Peti Emas Legendaris',
    emoji: '👑',
    color: '#F59E0B',
    weight: 10,
    minCoins: 500,
    maxCoins: 800,
    xp: 120,
  },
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
 * Memunculkan peti harta karun secara langsung di channel tertentu
 */
async function spawnChatDrop(channel, guildId, durationSec = 60) {
  if (!channel || !guildId) return null;

  const dropId = crypto.randomBytes(6).toString('hex');
  const reward = rollDropTier();
  const expiresAt = Date.now() + durationSec * 1000;

  const embed = new EmbedBuilder()
    .setColor(reward.color)
    .setTitle(`${reward.emoji} ${reward.label} Muncul!`)
    .setDescription(
      `Sebuah peti harta karun jatuh di saluran ini!\n` +
      `Siapa cepat dia dapat — klik tombol di bawah sebelum <t:${Math.floor(expiresAt / 1000)}:R>!`
    )
    .addFields(
      { name: '🎁 Perkiraan Hadiah', value: `💰 **${reward.minCoins}–${reward.maxCoins} Koin** • ⚡ **+${reward.xp} XP**`, inline: false }
    )
    .setFooter({ text: 'Random Chat Drop • Hanya 1 pemenang tercepat!' })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`chat_drop_claim|${dropId}`)
      .setLabel('Klaim Harta Karun!')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🎁')
  );

  const sentMsg = await channel.send({ embeds: [embed], components: [row] }).catch(() => null);
  if (!sentMsg) return null;

  channelLastDropAt.set(channel.id, Date.now());
  channelMsgCounters.set(channel.id, 0);

  const timer = setTimeout(async () => {
    const stillActive = activeDrops.get(dropId);
    if (!stillActive) return;
    activeDrops.delete(dropId);

    const expiredEmbed = EmbedBuilder.from(embed)
      .setColor('#6B7280')
      .setTitle(`💨 ${reward.label} Telah Menghilang`)
      .setDescription('Sayang sekali, tidak ada yang sempat mengklaim peti harta karun ini tepat waktu.');

    const disabledRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`chat_drop_expired|${dropId}`)
        .setLabel('Kedaluwarsa')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('⌛')
        .setDisabled(true)
    );

    await sentMsg.edit({ embeds: [expiredEmbed], components: [disabledRow] }).catch(() => {});
  }, durationSec * 1000);
  if (typeof timer.unref === 'function') timer.unref();

  const dropData = {
    dropId,
    guildId,
    channelId: channel.id,
    messageId: sentMsg.id,
    tier: reward,
    coins: reward.coins,
    xp: reward.xp,
    expiresAt,
    timer,
  };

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

  // Jangan spawn jika masih ada drop aktif di channel ini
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
 * Klaim peti harta karun oleh pemain tercepat (atomik, anti double-claim)
 */
async function claimDrop(dropId, interaction) {
  const drop = activeDrops.get(dropId);
  if (!drop) {
    return interaction.reply({
      content: '⌛ Peti harta karun ini sudah diklaim oleh member lain atau sudah kedaluwarsa!',
      flags: MessageFlags.Ephemeral,
    });
  }

  // Hapus segera sebelum operasi async untuk mencegah race condition / double claim
  activeDrops.delete(dropId);
  if (drop.timer) clearTimeout(drop.timer);

  const guildId = interaction.guildId;
  const userId = interaction.user.id;

  // Berikan koin via economyService (dengan fallback ke gameManager jika Prisma offline)
  let rewarded = false;
  try {
    const economyService = require('./economyService.js');
    await economyService.modifyBalance({
      guildId,
      userId,
      amount: drop.coins,
      type: 'CHAT_DROP',
      description: `Klaim ${drop.tier.label}`,
      idempotencyKey: `chatdrop_${dropId}_${userId}`,
    });
    rewarded = true;
  } catch (_) {}

  if (!rewarded) {
    try {
      const { addCoins } = require('./gameManager.js');
      addCoins(guildId, userId, drop.coins);
    } catch (_) {}
  }

  // Berikan bonus XP (non-blocking)
  try {
    const { levelAchievementManager } = require('./levelAchievementManager.js');
    levelAchievementManager.awardXp({
      guildId,
      userId,
      amount: drop.xp,
      source: 'admin',
      cooldownMs: 0,
    }).catch(() => {});
  } catch (_) {}

  const claimedEmbed = new EmbedBuilder()
    .setColor('#22C55E')
    .setTitle(`🎉 ${drop.tier.label} Berhasil Diklaim!`)
    .setDescription(
      `Selamat ${interaction.user}! Kamu adalah yang tercepat mengklaim peti harta karun ini!\n\n` +
      `• 💰 **Hadiah Koin:** \`+${drop.coins} Koin\`\n` +
      `• ⚡ **Bonus XP:** \`+${drop.xp} XP\``
    )
    .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
    .setFooter({ text: `Diklaim oleh ${interaction.user.username} • Random Chat Drop` })
    .setTimestamp();

  const disabledRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`chat_drop_claimed|${dropId}`)
      .setLabel(`Diklaim oleh ${interaction.user.username}`)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('✅')
      .setDisabled(true)
  );

  await interaction.update({
    embeds: [claimedEmbed],
    components: [disabledRow],
  }).catch(async () => {
    await interaction.reply({
      content: `🎉 Selamat ${interaction.user}! Kamu mendapatkan **+${drop.coins} Koin** dan **+${drop.xp} XP**!`,
    }).catch(() => {});
  });

  return { success: true, coins: drop.coins, xp: drop.xp };
}

function getActiveDropCount() {
  return activeDrops.size;
}

module.exports = {
  rollDropTier,
  spawnChatDrop,
  trackMessageForDrop,
  claimDrop,
  getActiveDropCount,
};
