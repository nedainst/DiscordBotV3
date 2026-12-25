const {
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../config/database.js');
const config = require('../config.json');

// Memory cache untuk pelacakan cooldown rate limit (maks 2 rename per 10 menit per channel)
const lastChannelUpdateTimes = new Map();
const scheduledGuildUpdates = new Map();

const RENAME_COOLDOWN_MS = 300_000; // 5 menit per channel cooldown aman

/**
 * Format angka ribuan (misal 1234 -> 1,234)
 */
function formatCount(num) {
  if (num === null || num === undefined || isNaN(num)) return '0';
  return Number(num).toLocaleString('id-ID');
}

/**
 * Mengambil data statistik aktual server
 */
async function fetchGuildLiveStats(guild) {
  let approximatePresence = 0;
  let approximateMembers = guild.memberCount || 0;

  try {
    const fetched = await guild.fetch().catch(() => null);
    if (fetched) {
      approximatePresence = fetched.approximatePresenceCount || 0;
      approximateMembers = fetched.approximateMemberCount || guild.memberCount || 0;
    }
  } catch (_) {}

  // Hitung jumlah bot di cache
  const botCount = guild.members.cache.filter((m) => m.user.bot).size;

  return {
    totalMembers: approximateMembers,
    onlineMembers: approximatePresence,
    botCount,
    botStatus: 'Online 🟢',
  };
}

/**
 * Menyiapkan Category & Voice Channels Terkunci untuk Server Status Tracker
 */
async function setupStatsTracker(guild, options = {}) {
  const serverConfig = getServerConfig(guild.id);
  const botMember = guild.members.me || (await guild.members.fetchMe().catch(() => null));

  if (!botMember || !botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
    throw new Error('Bot memerlukan izin **Manage Channels** untuk membuat channel statistik.');
  }

  // 1. Ambil atau Buat Kategori Statistik
  let category = null;
  if (serverConfig.statsCategoryId) {
    category = guild.channels.cache.get(serverConfig.statsCategoryId) ||
               (await guild.channels.fetch(serverConfig.statsCategoryId).catch(() => null));
  }

  const categoryName = options.categoryName || '📊 ── SERVER STATS ──';

  if (!category || category.type !== ChannelType.GuildCategory) {
    category = await guild.channels.create({
      name: categoryName,
      type: ChannelType.GuildCategory,
      position: 0, // Letakkan di paling atas server
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          allow: [PermissionFlagsBits.ViewChannel],
          deny: [PermissionFlagsBits.Connect, PermissionFlagsBits.Speak],
        },
        {
          id: botMember.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.Connect,
            PermissionFlagsBits.ManageChannels,
          ],
        },
      ],
    });
  }

  // 2. Ambil data statistik awal
  const stats = await fetchGuildLiveStats(guild);

  const totalName = `👥 Total Member: ${formatCount(stats.totalMembers)}`;
  const onlineName = `🟢 Online: ${formatCount(stats.onlineMembers)}`;
  const botName = `🤖 Status: ${stats.botStatus}`;

  // 3. Buat atau Temukan Channel Total Member
  let totalChannel = null;
  if (serverConfig.statsTotalChannelId) {
    totalChannel = guild.channels.cache.get(serverConfig.statsTotalChannelId) ||
                   (await guild.channels.fetch(serverConfig.statsTotalChannelId).catch(() => null));
  }
  if (!totalChannel) {
    totalChannel = await guild.channels.create({
      name: totalName,
      type: ChannelType.GuildVoice,
      parent: category.id,
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          allow: [PermissionFlagsBits.ViewChannel],
          deny: [PermissionFlagsBits.Connect, PermissionFlagsBits.Speak],
        },
      ],
    });
  } else {
    await totalChannel.setName(totalName).catch(() => {});
  }

  // 4. Buat atau Temukan Channel Member Online
  let onlineChannel = null;
  if (serverConfig.statsOnlineChannelId) {
    onlineChannel = guild.channels.cache.get(serverConfig.statsOnlineChannelId) ||
                    (await guild.channels.fetch(serverConfig.statsOnlineChannelId).catch(() => null));
  }
  if (!onlineChannel) {
    onlineChannel = await guild.channels.create({
      name: onlineName,
      type: ChannelType.GuildVoice,
      parent: category.id,
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          allow: [PermissionFlagsBits.ViewChannel],
          deny: [PermissionFlagsBits.Connect, PermissionFlagsBits.Speak],
        },
      ],
    });
  } else {
    await onlineChannel.setName(onlineName).catch(() => {});
  }

  // 5. Buat atau Temukan Channel Status Bot
  let botChannel = null;
  if (serverConfig.statsBotChannelId) {
    botChannel = guild.channels.cache.get(serverConfig.statsBotChannelId) ||
                 (await guild.channels.fetch(serverConfig.statsBotChannelId).catch(() => null));
  }
  if (!botChannel) {
    botChannel = await guild.channels.create({
      name: botName,
      type: ChannelType.GuildVoice,
      parent: category.id,
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          allow: [PermissionFlagsBits.ViewChannel],
          deny: [PermissionFlagsBits.Connect, PermissionFlagsBits.Speak],
        },
      ],
    });
  } else {
    await botChannel.setName(botName).catch(() => {});
  }

  // 6. Simpan Konfigurasi ID ke Database
  const newConfig = {
    statsTrackerEnabled: true,
    statsCategoryId: category.id,
    statsTotalChannelId: totalChannel.id,
    statsOnlineChannelId: onlineChannel.id,
    statsBotChannelId: botChannel.id,
    statsLastUpdated: Date.now(),
  };

  updateServerConfig(guild.id, newConfig);

  // Catat timestamp cooldown
  const now = Date.now();
  lastChannelUpdateTimes.set(totalChannel.id, now);
  lastChannelUpdateTimes.set(onlineChannel.id, now);
  lastChannelUpdateTimes.set(botChannel.id, now);

  return {
    category,
    totalChannel,
    onlineChannel,
    botChannel,
    stats,
  };
}

/**
 * Memperbarui Nama Channel Statistik (Dengan Proteksi Anti-429 Rate Limit)
 */
async function updateStatsTracker(guild, force = false) {
  const serverConfig = getServerConfig(guild.id);
  if (!serverConfig.statsTrackerEnabled) return null;

  const totalChanId = serverConfig.statsTotalChannelId;
  const onlineChanId = serverConfig.statsOnlineChannelId;
  const botChanId = serverConfig.statsBotChannelId;

  if (!totalChanId && !onlineChanId && !botChanId) return null;

  const now = Date.now();
  const stats = await fetchGuildLiveStats(guild);

  const updates = [
    {
      channelId: totalChanId,
      newName: `👥 Total Member: ${formatCount(stats.totalMembers)}`,
    },
    {
      channelId: onlineChanId,
      newName: `🟢 Online: ${formatCount(stats.onlineMembers)}`,
    },
    {
      channelId: botChanId,
      newName: `🤖 Status: ${stats.botStatus}`,
    },
  ];

  for (const item of updates) {
    if (!item.channelId) continue;

    const channel = guild.channels.cache.get(item.channelId) ||
                    (await guild.channels.fetch(item.channelId).catch(() => null));
    if (!channel) continue;

    // Jika nama sama persis, lewati untuk menghemat kuota API Discord
    if (channel.name === item.newName) continue;

    // Cek Cooldown (kecuali force === true)
    const lastUpdate = lastChannelUpdateTimes.get(item.channelId) || 0;
    const timeSinceLastUpdate = now - lastUpdate;

    if (!force && timeSinceLastUpdate < RENAME_COOLDOWN_MS) {
      // Cooldown belum habis, jadwalkan delayed update
      scheduleDelayedGuildUpdate(guild, RENAME_COOLDOWN_MS - timeSinceLastUpdate + 2000);
      continue;
    }

    try {
      await channel.setName(item.newName);
      lastChannelUpdateTimes.set(item.channelId, now);
    } catch (err) {
      if (err.code === 50013) {
        console.warn(`[STATS TRACKER] Bot kekurangan izin untuk rename channel ${channel.id}`);
      } else {
        console.warn(`[STATS TRACKER RENAME WARN] ${err.message}`);
      }
    }
  }

  updateServerConfig(guild.id, { statsLastUpdated: now });
  return stats;
}

/**
 * Menjadwalkan pembaruan berjarak waktu (Debounce 30 detik untuk member join/leave massal)
 */
function scheduleStatsUpdate(guild) {
  if (!guild?.id) return;
  const serverConfig = getServerConfig(guild.id);
  if (!serverConfig.statsTrackerEnabled) return;

  if (scheduledGuildUpdates.has(guild.id)) return;

  const timer = setTimeout(async () => {
    scheduledGuildUpdates.delete(guild.id);
    await updateStatsTracker(guild, false).catch(() => {});
  }, 30_000); // 30 detik debounce buffer

  scheduledGuildUpdates.set(guild.id, timer);
}

function scheduleDelayedGuildUpdate(guild, delayMs) {
  if (!guild?.id) return;
  if (scheduledGuildUpdates.has(guild.id)) return;

  const timer = setTimeout(async () => {
    scheduledGuildUpdates.delete(guild.id);
    await updateStatsTracker(guild, false).catch(() => {});
  }, delayMs);

  scheduledGuildUpdates.set(guild.id, timer);
}

/**
 * Menghapus Kategori dan Seluruh Channel Status Tracker
 */
async function deleteStatsTracker(guild) {
  const serverConfig = getServerConfig(guild.id);
  const botMember = guild.members.me || (await guild.members.fetchMe().catch(() => null));

  if (!botMember || !botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
    throw new Error('Bot memerlukan izin **Manage Channels** untuk menghapus channel.');
  }

  const channelIds = [
    serverConfig.statsTotalChannelId,
    serverConfig.statsOnlineChannelId,
    serverConfig.statsBotChannelId,
    serverConfig.statsCategoryId,
  ].filter(Boolean);

  let deletedCount = 0;
  for (const id of channelIds) {
    try {
      const channel = guild.channels.cache.get(id) || (await guild.channels.fetch(id).catch(() => null));
      if (channel) {
        await channel.delete('Menghapus Server Status Tracker');
        deletedCount++;
      }
    } catch (_) {}
  }

  updateServerConfig(guild.id, {
    statsTrackerEnabled: false,
    statsCategoryId: null,
    statsTotalChannelId: null,
    statsOnlineChannelId: null,
    statsBotChannelId: null,
  });

  return deletedCount;
}

/**
 * Inisialisasi Tracker Global (Sync Berkala Tiap 10 Menit di clientReady)
 */
function initGlobalStatsTracker(client) {
  console.log('[STATS TRACKER] Menginisialisasi sistem pelacak status server realtime...');

  // Jalankan sinkronisasi awal untuk setiap server bot
  client.guilds.cache.forEach((guild) => {
    const cfg = getServerConfig(guild.id);
    if (cfg.statsTrackerEnabled) {
      updateStatsTracker(guild, false).catch(() => {});
    }
  });

  // Interval sinkronisasi global tiap 10 menit (600,000 ms)
  setInterval(() => {
    client.guilds.cache.forEach((guild) => {
      const cfg = getServerConfig(guild.id);
      if (cfg.statsTrackerEnabled) {
        updateStatsTracker(guild, false).catch(() => {});
      }
    });
  }, 600_000);
}

/**
 * Membuat Embed Dashboard Server Status Tracker
 */
function buildStatsTrackerEmbed(guild, liveStats) {
  const serverConfig = getServerConfig(guild.id);
  const isEnabled = Boolean(serverConfig.statsTrackerEnabled);

  const totalChan = serverConfig.statsTotalChannelId ? `<#${serverConfig.statsTotalChannelId}>` : '`Belum Dibuat`';
  const onlineChan = serverConfig.statsOnlineChannelId ? `<#${serverConfig.statsOnlineChannelId}>` : '`Belum Dibuat`';
  const botChan = serverConfig.statsBotChannelId ? `<#${serverConfig.statsBotChannelId}>` : '`Belum Dibuat`';
  const catChan = serverConfig.statsCategoryId ? `<#${serverConfig.statsCategoryId}>` : '`Belum Dibuat`';

  const embed = new EmbedBuilder()
    .setColor(isEnabled ? config.colors.success : config.colors.primary)
    .setTitle(`📊 Server Status Tracker: ${guild.name}`)
    .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }) || null)
    .setDescription(
      `Sistem ini membuat **channel suara terkunci 🔒** di posisi teratas server Anda untuk menampilkan statistik real-time anggota, member online, dan status bot secara profesional.\n\n` +
      `• **Status Tracker:** ${isEnabled ? '🟢 **AKTIF & REALTIME**' : '⚪ **Belum Aktif**'}\n` +
      `• **Kategori:** ${catChan}\n\n` +
      `### 📌 Channel Statistik Terkunci:\n` +
      `• **Total Member:** ${totalChan} (Nilai: \`${formatCount(liveStats?.totalMembers || guild.memberCount)}\`)\n` +
      `• **Member Online:** ${onlineChan} (Nilai: \`${formatCount(liveStats?.onlineMembers || 0)}\`)\n` +
      `• **Status Bot:** ${botChan} (Nilai: \`${liveStats?.botStatus || 'Online 🟢'}\`)\n\n` +
      `> 💡 *Catatan: Discord membatasi penggantian nama channel maksimal 2 kali per 10 menit untuk mencegah rate limit. Sistem ini dilengkapi proteksi smart-debounce otomatis.*`
    )
    .setFooter({ text: 'Silhouette Server Tracker • Auto-Updating' })
    .setTimestamp();

  return embed;
}

/**
 * Membuat Baris Tombol Interaktif Dashboard Tracker
 */
function buildStatsTrackerButtons(isEnabled) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(isEnabled ? 'stats_btn_refresh' : 'stats_btn_setup')
      .setLabel(isEnabled ? 'Sinkronkan Sekarang' : 'Pasang Tracker Sekarang')
      .setStyle(isEnabled ? ButtonStyle.Primary : ButtonStyle.Success)
      .setEmoji(isEnabled ? '🔄' : '🚀'),
    new ButtonBuilder()
      .setCustomId('stats_btn_delete')
      .setLabel('Hapus Tracker')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(!isEnabled)
      .setEmoji('🗑️')
  );

  return [row];
}

module.exports = {
  setupStatsTracker,
  updateStatsTracker,
  scheduleStatsUpdate,
  deleteStatsTracker,
  initGlobalStatsTracker,
  fetchGuildLiveStats,
  buildStatsTrackerEmbed,
  buildStatsTrackerButtons,
};
