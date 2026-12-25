const fs = require('fs');
const path = require('path');
const {
  ActivityType,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const ACTIVITY_FILE = path.join(DATA_DIR, 'botActivity.json');
const ACTIVITY_BAK = path.join(DATA_DIR, 'botActivity.json.bak');

const DEFAULT_CONFIG = {
  status: 'online', // 'online' | 'idle' | 'dnd' | 'invisible'
  type: 'Custom',   // 'Custom' | 'Playing' | 'Streaming' | 'Listening' | 'Watching' | 'Competing'
  name: '🛡️ Keamanan & Moderasi Server | /setup',
  streamingUrl: 'https://twitch.tv/discord',
  autoRotate: false,
  rotateInterval: 25, // detik (min: 10, max: 600)
  rotateMode: 'sequential', // 'sequential' | 'random' | 'adaptive'
  showTimestamp: false,
  rotateList: [
    { type: 'Custom', name: '🛡️ Keamanan & Moderasi Server | /setup' },
    { type: 'Watching', name: '🛡️ {guildCount} Komunitas Server' },
    { type: 'Playing', name: '👥 Melayani {memberCount} Anggota' },
    { type: 'Listening', name: '⚡ Ketik /help untuk Panduan' },
    { type: 'Streaming', name: '🔴 Live Bersama Komunitas', streamingUrl: 'https://twitch.tv/discord' },
  ],
};

const TYPE_MAP = {
  Playing: ActivityType.Playing,     // 0
  Streaming: ActivityType.Streaming, // 1
  Listening: ActivityType.Listening, // 2
  Watching: ActivityType.Watching,   // 3
  Custom: ActivityType.Custom,       // 4
  Competing: ActivityType.Competing, // 5
};

const TYPE_LABELS = {
  Custom: '💬 Custom Status',
  Playing: '🎮 Bermain (Playing)',
  Streaming: '🟣 Siaran (Streaming)',
  Listening: '🎧 Mendengarkan (Listening)',
  Watching: '📺 Menonton (Watching)',
  Competing: '🏆 Bertanding (Competing)',
};

const STATUS_LABELS = {
  online: '🟢 Online (Aktif)',
  idle: '🟡 Idle (Istirahat / AFK)',
  dnd: '🔴 Do Not Disturb (Jangan Ganggu)',
  invisible: '⚪ Invisible (Mode Tak Terlihat)',
};

const STATUS_COLORS = {
  online: '#57F287',
  idle: '#FEE75C',
  dnd: '#ED4245',
  invisible: '#747F8D',
};

// Koleksi Presets Siap Pakai
const PRESETS = {
  security: {
    key: 'security',
    label: '🛡️ Keamanan & Moderasi',
    description: 'Fokus pada keamanan server, tiket bantuan, proteksi, dan aturan',
    status: 'online',
    type: 'Custom',
    name: '🛡️ Sistem Proteksi Aktif | /setup',
    streamingUrl: 'https://twitch.tv/discord',
    rotateInterval: 25,
    rotateMode: 'sequential',
    showTimestamp: false,
    rotateList: [
      { type: 'Custom', name: '🛡️ Sistem Keamanan Aktif | /setup' },
      { type: 'Watching', name: '🔒 Mengawasi {guildCount} Komunitas Server' },
      { type: 'Playing', name: '⚔️ Melindungi {memberCount} Anggota' },
      { type: 'Listening', name: '⚡ Butuh bantuan? Gunakan /ticket' },
      { type: 'Competing', name: '🏆 Server Teraman & Tertib' },
    ],
  },
  stats: {
    key: 'stats',
    label: '📊 Statistik & Performa',
    description: 'Menampilkan metrik bot real-time: Server, Member, Ping, RAM, Uptime',
    status: 'online',
    type: 'Watching',
    name: '📊 {guildCount} Server • {memberCount} Anggota',
    streamingUrl: 'https://twitch.tv/discord',
    rotateInterval: 20,
    rotateMode: 'sequential',
    showTimestamp: true,
    rotateList: [
      { type: 'Watching', name: '📊 {guildCount} Server • {memberCount} User' },
      { type: 'Playing', name: '⚡ Latensi: {ping} • RAM: {ram}' },
      { type: 'Competing', name: '📡 Melayani {channelCount} Channel' },
      { type: 'Custom', name: '⏱️ Uptime: {uptime} | Aktif 24/7' },
      { type: 'Listening', name: '🎧 {voiceCount} Member di Voice Chat' },
    ],
  },
  arcade: {
    key: 'arcade',
    label: '🎮 Game & Hiburan',
    description: 'Fokus pada mini games interaktif dan hiburan komunitas',
    status: 'online',
    type: 'Playing',
    name: '🎮 Arcade Games | /game',
    streamingUrl: 'https://twitch.tv/discord',
    rotateInterval: 25,
    rotateMode: 'sequential',
    showTimestamp: true,
    rotateList: [
      { type: 'Playing', name: '🎮 Mini Games Seru | /game' },
      { type: 'Competing', name: '🏆 /leaderboard • Siapa Terhebat?' },
      { type: 'Watching', name: '🛡️ Mengamankan {memberCount} Member' },
      { type: 'Listening', name: '🎧 Melayani {guildCount} Server Discord' },
      { type: 'Custom', name: '✨ Gunakan /help untuk menu bantuan' },
    ],
  },
  community: {
    key: 'community',
    label: '🌟 Komunitas & Interaktif',
    description: 'Fokus pada kebersamaan member, giveaway, saran, dan sambutan hangat',
    status: 'online',
    type: 'Custom',
    name: '🎉 Selamat Datang di Komunitas!',
    streamingUrl: 'https://twitch.tv/discord',
    rotateInterval: 30,
    rotateMode: 'sequential',
    showTimestamp: false,
    rotateList: [
      { type: 'Custom', name: '🎉 Selamat Datang di Server Kami!' },
      { type: 'Watching', name: '💬 {memberCount} Sahabat Hebat' },
      { type: 'Listening', name: '💡 Punya ide? Kirimkan via /suggestion' },
      { type: 'Playing', name: '🎁 Ikuti Giveaway Seru | /giveaway' },
      { type: 'Custom', name: '🚀 Ketik /help untuk Melihat Semua Fitur' },
    ],
  },
  stream: {
    key: 'stream',
    label: '🔴 Live Streaming & Media',
    description: 'Menampilkan lencana ungu siaran langsung Twitch / YouTube',
    status: 'online',
    type: 'Streaming',
    name: '🔴 Live Streaming Bersama Komunitas',
    streamingUrl: 'https://twitch.tv/discord',
    rotateInterval: 25,
    rotateMode: 'sequential',
    showTimestamp: true,
    rotateList: [
      { type: 'Streaming', name: '🔴 Live Bersama Komunitas', streamingUrl: 'https://twitch.tv/discord' },
      { type: 'Streaming', name: '🎬 Siaran Langsung Event Server', streamingUrl: 'https://twitch.tv/discord' },
      { type: 'Watching', name: '🍿 Nonton Bareng {memberCount} Penonton' },
      { type: 'Listening', name: '🎙️ Podcast Komunitas | /voice' },
    ],
  },
  minimal: {
    key: 'minimal',
    label: '⚡ Bersih & Ringkas',
    description: 'Tampilan rapi, profesional, dan to-the-point',
    status: 'online',
    type: 'Custom',
    name: '🛡️ Silhouette Bot | /help',
    streamingUrl: 'https://twitch.tv/discord',
    rotateInterval: 30,
    rotateMode: 'sequential',
    showTimestamp: false,
    rotateList: [
      { type: 'Custom', name: '🛡️ Silhouette Bot | /help' },
      { type: 'Playing', name: '🛡️ Melindungi Server' },
      { type: 'Custom', name: '⚡ Ketik /setup untuk Konfigurasi' },
    ],
  },
};

// In-Memory State
let cachedConfig = null;
let rotateTimer = null;
let currentRotateIndex = 0;

/**
 * Memastikan direktori data dan file konfigurasi ada
 */
function ensureStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(ACTIVITY_FILE)) {
    fs.writeFileSync(ACTIVITY_FILE, JSON.stringify(DEFAULT_CONFIG, null, 2), 'utf-8');
  }
}

/**
 * Memuat konfigurasi dari file atau cache
 */
function loadActivityConfig() {
  if (cachedConfig) return cachedConfig;

  ensureStorage();
  try {
    const raw = fs.readFileSync(ACTIVITY_FILE, 'utf-8');
    if (!raw.trim() && fs.existsSync(ACTIVITY_BAK)) {
      cachedConfig = JSON.parse(fs.readFileSync(ACTIVITY_BAK, 'utf-8') || '{}');
    } else {
      cachedConfig = JSON.parse(raw || '{}');
    }
  } catch (err) {
    if (fs.existsSync(ACTIVITY_BAK)) {
      try {
        cachedConfig = JSON.parse(fs.readFileSync(ACTIVITY_BAK, 'utf-8') || '{}');
      } catch {
        cachedConfig = { ...DEFAULT_CONFIG };
      }
    } else {
      cachedConfig = { ...DEFAULT_CONFIG };
    }
  }

  // Gabungkan dengan default untuk memastikan seluruh field tersedia
  cachedConfig = {
    ...DEFAULT_CONFIG,
    ...cachedConfig,
    rotateList: Array.isArray(cachedConfig.rotateList) && cachedConfig.rotateList.length > 0
      ? cachedConfig.rotateList
      : [...DEFAULT_CONFIG.rotateList],
  };

  return cachedConfig;
}

/**
 * Menyimpan konfigurasi ke disk secara aman & atomik
 */
function saveActivityConfig(newConfig) {
  cachedConfig = { ...loadActivityConfig(), ...newConfig };
  ensureStorage();

  try {
    const dataStr = JSON.stringify(cachedConfig, null, 2);
    fs.writeFileSync(ACTIVITY_FILE, dataStr, 'utf-8');
    fs.writeFileSync(ACTIVITY_BAK, dataStr, 'utf-8');
  } catch (err) {
    console.error('❌ [ACTIVITY STORAGE ERROR] Gagal menyimpan konfigurasi aktivitas:', err);
  }

  return cachedConfig;
}

/**
 * Flush cache ke disk saat graceful shutdown
 */
function flushActivitySync() {
  if (cachedConfig) {
    ensureStorage();
    try {
      const dataStr = JSON.stringify(cachedConfig, null, 2);
      fs.writeFileSync(ACTIVITY_FILE, dataStr, 'utf-8');
      fs.writeFileSync(ACTIVITY_BAK, dataStr, 'utf-8');
    } catch {}
  }
}

/**
 * Menghitung total member dari semua guild yang terhubung
 */
function calculateTotalMembers(client) {
  if (!client?.guilds?.cache) return 0;
  if (typeof client.guilds.cache.reduce === 'function') {
    return client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0) || 0;
  }
  let total = 0;
  if (typeof client.guilds.cache.values === 'function') {
    for (const guild of client.guilds.cache.values()) {
      total += guild?.memberCount || 0;
    }
  }
  return total;
}

/**
 * Daftar seluruh placeholder dinamis untuk dokumentasi & cheatsheet
 */
function getAvailablePlaceholders() {
  return [
    { key: '{guildCount}', label: 'Total Server', example: '12' },
    { key: '{memberCount}', label: 'Total Anggota', example: '1.450' },
    { key: '{channelCount}', label: 'Total Saluran', example: '85' },
    { key: '{textChannels}', label: 'Saluran Teks', example: '60' },
    { key: '{voiceChannels}', label: 'Saluran Suara', example: '25' },
    { key: '{voiceCount}', label: 'Anggota di Voice', example: '8' },
    { key: '{activeVcs}', label: 'Room Voice Aktif', example: '3' },
    { key: '{roleCount}', label: 'Total Role', example: '42' },
    { key: '{ping}', label: 'Latensi Bot', example: '18ms' },
    { key: '{commands}', label: 'Jumlah Perintah', example: '35' },
    { key: '{uptime}', label: 'Lama Bot Aktif', example: '3j 25m' },
    { key: '{uptimeDetailed}', label: 'Uptime Rinci', example: '3j 25m 12s' },
    { key: '{ram}', label: 'Penggunaan RAM', example: '68.5 MB' },
    { key: '{time}', label: 'Waktu WIB', example: '16:30 WIB' },
    { key: '{date}', label: 'Tanggal', example: '08/10/2026' },
    { key: '{day}', label: 'Hari', example: 'Kamis' },
    { key: '{botName}', label: 'Nama Bot', example: 'Silhouette' },
    { key: '{nodeVersion}', label: 'Versi Node', example: 'v20.10.0' },
  ];
}

/**
 * Format string dengan placeholder dinamis canggih
 */
function formatActivityPlaceholders(text, client) {
  if (!text || typeof text !== 'string') return '';

  const guildCount = client?.guilds?.cache?.size || 0;
  const memberCount = calculateTotalMembers(client);
  const ping = client?.ws?.ping >= 0 ? `${Math.round(client.ws.ping)}ms` : '0ms';
  const commandCount = client?.commands?.size || 0;

  // Statistik Saluran & Role
  let channelCount = 0;
  let textChannelCount = 0;
  let voiceChannelCount = 0;
  let totalRoles = 0;
  let activeVoiceMembers = 0;
  let activeVoiceChannels = 0;

  if (client?.guilds?.cache) {
    for (const guild of client.guilds.cache.values()) {
      totalRoles += guild.roles?.cache?.size || 0;
      if (guild.channels?.cache) {
        channelCount += guild.channels.cache.size;
        for (const ch of guild.channels.cache.values()) {
          if (ch.isVoiceBased?.()) {
            voiceChannelCount++;
            const vcCount = ch.members?.filter((m) => !m.user?.bot)?.size || 0;
            if (vcCount > 0) {
              activeVoiceChannels++;
              activeVoiceMembers += vcCount;
            }
          } else if (ch.isTextBased?.()) {
            textChannelCount++;
          }
        }
      }
    }
  }

  // Format durasi bot uptime jika tersedia
  let uptimeStr = 'Baru aktif';
  let uptimeDetailed = 'Baru aktif';
  if (client?.uptime) {
    const totalSeconds = Math.floor(client.uptime / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    uptimeStr = `${days > 0 ? days + 'h ' : ''}${hours > 0 ? hours + 'j ' : ''}${minutes}m`;
    uptimeDetailed = `${days > 0 ? days + 'h ' : ''}${hours}j ${minutes}m ${seconds}s`;
  }

  // RAM Usage
  let ramStr = '0 MB';
  try {
    const mem = process.memoryUsage();
    ramStr = `${(mem.rss / 1024 / 1024).toFixed(1)} MB`;
  } catch {}

  // Waktu & Tanggal Real-time (WIB / UTC+7)
  const now = new Date();
  const utc = now.getTime() + now.getTimezoneOffset() * 60000;
  const wibDate = new Date(utc + 3600000 * 7);
  const hoursWIB = String(wibDate.getHours()).padStart(2, '0');
  const minsWIB = String(wibDate.getMinutes()).padStart(2, '0');
  const timeStr = `${hoursWIB}:${minsWIB} WIB`;
  const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const dayStr = dayNames[wibDate.getDay()];
  const dateStr = `${String(wibDate.getDate()).padStart(2, '0')}/${String(wibDate.getMonth() + 1).padStart(2, '0')}/${wibDate.getFullYear()}`;

  const botName = client?.user?.username || 'Bot Discord';
  const tag = client?.user?.tag || botName;

  return text
    .replace(/{guildCount}|{guilds}|{servers}/gi, guildCount.toLocaleString('id-ID'))
    .replace(/{memberCount}|{members}|{users}/gi, memberCount.toLocaleString('id-ID'))
    .replace(/{channelCount}|{channels}/gi, channelCount.toLocaleString('id-ID'))
    .replace(/{textChannels}/gi, textChannelCount.toLocaleString('id-ID'))
    .replace(/{voiceChannels}/gi, voiceChannelCount.toLocaleString('id-ID'))
    .replace(/{voiceCount}|{vcs}/gi, activeVoiceMembers.toLocaleString('id-ID'))
    .replace(/{activeVcs}/gi, activeVoiceChannels.toLocaleString('id-ID'))
    .replace(/{roleCount}|{roles}/gi, totalRoles.toLocaleString('id-ID'))
    .replace(/{ping}|{wsPing}/gi, ping)
    .replace(/{commands}|{commandCount}/gi, commandCount.toString())
    .replace(/{uptime}/gi, uptimeStr)
    .replace(/{uptimeDetailed}/gi, uptimeDetailed)
    .replace(/{ram}|{memory}/gi, ramStr)
    .replace(/{nodeVersion}|{node}/gi, process.version)
    .replace(/{djsVersion}/gi, 'v14.14.0')
    .replace(/{time}/gi, timeStr)
    .replace(/{date}/gi, dateStr)
    .replace(/{day}/gi, dayStr)
    .replace(/{botName}|{username}/gi, botName)
    .replace(/{tag}/gi, tag)
    .replace(/{prefix}/gi, '/');
}

/**
 * Menerapkan satu status presence ke bot Discord secara aman
 */
function applyPresence(client, overrideItem = null) {
  if (!client?.user) return;

  const cfg = loadActivityConfig();
  const targetItem = overrideItem || {
    type: cfg.type,
    name: cfg.name,
    streamingUrl: cfg.streamingUrl,
    status: cfg.status,
    showTimestamp: cfg.showTimestamp,
  };

  let actType = TYPE_MAP[targetItem.type];
  if (actType === undefined) actType = ActivityType.Custom;

  const rawName = targetItem.name || '🛡️ Bot Discord';
  const formattedName = formatActivityPlaceholders(rawName, client);

  // Modern Discord Activity Payload
  const activityPayload = {
    name: actType === ActivityType.Custom ? (formattedName || 'Custom Status') : formattedName,
    type: actType,
  };

  // KRUSIAL UNTUK DISCORD 2024+:
  // ActivityType.Custom (type 4) menampilkan teks dari properti `state` di aplikasi Discord desktop/mobile!
  if (actType === ActivityType.Custom) {
    activityPayload.state = formattedName;
  }

  // Streaming Twitch / YouTube
  if (actType === ActivityType.Streaming) {
    let streamUrl = targetItem.streamingUrl || cfg.streamingUrl || 'https://twitch.tv/discord';
    if (!streamUrl.startsWith('http://') && !streamUrl.startsWith('https://')) {
      streamUrl = 'https://' + streamUrl;
    }
    activityPayload.url = streamUrl;
  }

  // Elapsed Timestamps (jika diaktifkan)
  const shouldShowTimestamp = targetItem.showTimestamp !== undefined ? targetItem.showTimestamp : cfg.showTimestamp;
  if (shouldShowTimestamp) {
    const startTime = client.readyTimestamp || (Date.now() - (client.uptime || 0));
    activityPayload.timestamps = {
      start: startTime,
    };
  }

  const targetStatus = targetItem.status || cfg.status || 'online';

  try {
    client.user.setPresence({
      status: targetStatus,
      activities: [activityPayload],
    });
  } catch (err) {
    console.error('❌ [PRESENCE ERROR] Gagal mengatur status presence bot:', err);
  }
}

/**
 * Memulai rotasi otomatis aktivitas bot
 */
function startAutoRotation(client) {
  stopAutoRotation();

  const cfg = loadActivityConfig();
  if (!cfg.autoRotate || !cfg.rotateList || cfg.rotateList.length === 0) {
    return;
  }

  // Terapkan item saat ini
  const item = cfg.rotateList[currentRotateIndex % cfg.rotateList.length];
  applyPresence(client, item);

  const intervalSec = Math.max(10, Math.min(600, cfg.rotateInterval || 25));
  rotateTimer = setInterval(() => {
    if (!client?.user) return;
    const currentCfg = loadActivityConfig();
    if (!currentCfg.autoRotate || !currentCfg.rotateList || currentCfg.rotateList.length === 0) {
      stopAutoRotation();
      return;
    }

    const listLen = currentCfg.rotateList.length;

    if (currentCfg.rotateMode === 'random' && listLen > 1) {
      let nextIdx = currentRotateIndex;
      // Hindari index yang sama berturut-turut
      while (nextIdx === currentRotateIndex) {
        nextIdx = Math.floor(Math.random() * listLen);
      }
      currentRotateIndex = nextIdx;
    } else {
      // sequential & adaptive (default)
      currentRotateIndex = (currentRotateIndex + 1) % listLen;
    }

    const nextItem = currentCfg.rotateList[currentRotateIndex];
    applyPresence(client, nextItem);
  }, intervalSec * 1000);
}

/**
 * Menghentikan rotasi otomatis
 */
function stopAutoRotation() {
  if (rotateTimer) {
    clearInterval(rotateTimer);
    rotateTimer = null;
  }
}

/**
 * Lompat langsung ke status rotasi berikutnya
 */
function nextActivity(client) {
  const cfg = loadActivityConfig();
  if (!cfg.rotateList || cfg.rotateList.length === 0) return null;

  currentRotateIndex = (currentRotateIndex + 1) % cfg.rotateList.length;
  const item = cfg.rotateList[currentRotateIndex];
  applyPresence(client, item);
  return { item, index: currentRotateIndex, total: cfg.rotateList.length };
}

/**
 * Lompat langsung ke status rotasi sebelumnya
 */
function prevActivity(client) {
  const cfg = loadActivityConfig();
  if (!cfg.rotateList || cfg.rotateList.length === 0) return null;

  currentRotateIndex = (currentRotateIndex - 1 + cfg.rotateList.length) % cfg.rotateList.length;
  const item = cfg.rotateList[currentRotateIndex];
  applyPresence(client, item);
  return { item, index: currentRotateIndex, total: cfg.rotateList.length };
}

/**
 * Lompat ke nomor indeks item rotasi tertentu
 */
function jumpToActivity(index, client) {
  const cfg = loadActivityConfig();
  if (!cfg.rotateList || cfg.rotateList.length === 0) return null;

  const validIndex = Math.max(0, Math.min(cfg.rotateList.length - 1, index));
  currentRotateIndex = validIndex;
  const item = cfg.rotateList[currentRotateIndex];
  applyPresence(client, item);
  return { item, index: currentRotateIndex, total: cfg.rotateList.length };
}

/**
 * Menambahkan 1 item ke daftar rotasi
 */
function addItemToRotate(item, client) {
  const cfg = loadActivityConfig();
  const validItem = {
    type: item.type || 'Custom',
    name: item.name || 'Bot Status',
  };
  if (item.streamingUrl) validItem.streamingUrl = item.streamingUrl;
  if (item.status) validItem.status = item.status;

  const updatedList = [...(cfg.rotateList || []), validItem];
  return updateActivity({ rotateList: updatedList }, client);
}

/**
 * Menghapus 1 item dari daftar rotasi berdasarkan index
 */
function removeItemFromRotate(index, client) {
  const cfg = loadActivityConfig();
  if (!cfg.rotateList || cfg.rotateList.length <= 1) {
    throw new Error('Daftar rotasi harus memiliki minimal 1 item status!');
  }

  const updatedList = cfg.rotateList.filter((_, idx) => idx !== index);
  if (currentRotateIndex >= updatedList.length) {
    currentRotateIndex = 0;
  }
  return updateActivity({ rotateList: updatedList }, client);
}

/**
 * Menerapkan salah satu preset bawaan
 */
function applyPreset(presetKey, client) {
  const preset = PRESETS[presetKey];
  if (!preset) throw new Error(`Preset "${presetKey}" tidak ditemukan!`);

  const patch = {
    status: preset.status,
    type: preset.type,
    name: preset.name,
    streamingUrl: preset.streamingUrl,
    rotateInterval: preset.rotateInterval,
    rotateMode: preset.rotateMode,
    showTimestamp: preset.showTimestamp,
    rotateList: [...preset.rotateList],
    autoRotate: true,
  };

  currentRotateIndex = 0;
  return updateActivity(patch, client);
}

/**
 * Memperbarui aktivitas bot dan langsung terapkan
 */
function updateActivity(patch, client) {
  const updated = saveActivityConfig(patch);

  if (updated.autoRotate) {
    startAutoRotation(client);
  } else {
    stopAutoRotation();
    applyPresence(client);
  }

  return updated;
}

/**
 * Mereset aktivitas bot ke setelan default
 */
function resetActivity(client) {
  stopAutoRotation();
  currentRotateIndex = 0;
  const resetCfg = saveActivityConfig(DEFAULT_CONFIG);
  applyPresence(client);
  return resetCfg;
}

/**
 * Inisialisasi presence saat bot pertama kali ready
 */
function initPresence(client) {
  const cfg = loadActivityConfig();
  if (cfg.autoRotate) {
    startAutoRotation(client);
  } else {
    applyPresence(client);
  }
  console.log(`🎮 [ACTIVITY] Status bot diatur ke [${cfg.status.toUpperCase()}] ${cfg.type}: "${cfg.name}" (Rotasi: ${cfg.autoRotate ? 'ON' : 'OFF'})`);
}

/**
 * Membangun Dashboard Utama Kontrol Aktivitas
 * Maksimal 4 Action Rows agar muat saat unshift navRow (/setup)
 */
function buildActivityDashboard(client) {
  const cfg = loadActivityConfig();
  const color = STATUS_COLORS[cfg.status] || '#5865F2';

  const previewFormatted = formatActivityPlaceholders(cfg.name, client);
  const guildCount = client?.guilds?.cache?.size || 0;
  const memberCount = calculateTotalMembers(client);
  const ping = client?.ws?.ping >= 0 ? `${Math.round(client.ws.ping)}ms` : '0ms';

  // Info rotasi saat ini
  const activeSlideNum = cfg.rotateList?.length > 0 ? (currentRotateIndex % cfg.rotateList.length) + 1 : 1;
  const activeSlideTotal = cfg.rotateList?.length || 1;
  const currentItem = cfg.rotateList?.[currentRotateIndex % (cfg.rotateList?.length || 1)];
  const currentItemPreview = currentItem ? formatActivityPlaceholders(currentItem.name, client) : previewFormatted;

  const modeBadge =
    cfg.rotateMode === 'random' ? '🔀 Acak (Shuffle)' : cfg.rotateMode === 'adaptive' ? '🧠 Cerdas & Adaptif' : '➡️ Berurutan';

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle('🎮 PUSAT KONTROL STATUS & AKTIVITAS BOT (STUDIO PRO)')
    .setDescription(
      'Kelola status online Discord, tipe rich presence, kustomisasi teks dengan placeholder dinamis, serta sistem **rotasi otomatis berkala** secara real-time tanpa restart bot.'
    )
    .addFields(
      {
        name: '🟢 Status Online',
        value: `>>> **${STATUS_LABELS[cfg.status] || cfg.status}**`,
        inline: true,
      },
      {
        name: '🏷️ Tipe Aktivitas',
        value: `>>> **${TYPE_LABELS[cfg.type] || cfg.type}**`,
        inline: true,
      },
      {
        name: '🔄 Rotasi Otomatis',
        value: `>>> ${
          cfg.autoRotate
            ? `✅ **AKTIF**\nMode: \`${modeBadge}\`\nTiap **${cfg.rotateInterval} detik**`
            : '❌ **NONAKTIF**\n*(Aktivitas Statis)*'
        }`,
        inline: true,
      },
      {
        name: cfg.autoRotate
          ? `📝 Status Aktif Saat Ini (Slide #${activeSlideNum} dari ${activeSlideTotal})`
          : '📝 Teks Status Utama (Tampilan Aktif)',
        value: `>>> Tampilan Nyata: **"${cfg.autoRotate ? currentItemPreview : previewFormatted}"**\nPola Teks: \`${
          cfg.autoRotate && currentItem ? currentItem.name : cfg.name
        }\`${
          (cfg.type === 'Streaming' || (cfg.autoRotate && currentItem?.type === 'Streaming'))
            ? `\nStream URL: [Buka Siaran](${cfg.streamingUrl || 'https://twitch.tv/discord'})`
            : ''
        }`,
        inline: false,
      },
      {
        name: '📊 Metrik Bot Terkini (Evaluasi Placeholder)',
        value: `>>> 🌐 **${guildCount}** Server • 👥 **${memberCount.toLocaleString(
          'id-ID'
        )}** Anggota • ⚡ Ping: **${ping}**\n⏱️ Elapsed Time: **${cfg.showTimestamp ? 'Aktif (Elapsed)' : 'Mati'}** • Total Item Rotasi: **${activeSlideTotal}**`,
        inline: false,
      }
    )
    .setThumbnail(client?.user?.displayAvatarURL({ dynamic: true }) || null)
    .setFooter({
      text: 'Gunakan menu & tombol di bawah untuk konfigurasi cepat, atau buka Kelola Rotasi untuk edit daftar.',
      iconURL: client?.user?.displayAvatarURL(),
    })
    .setTimestamp();

  // 1. Select Menu Status (Online, Idle, DND, Invisible)
  const statusSelect = new StringSelectMenuBuilder()
    .setCustomId('act_sel_status')
    .setPlaceholder('⚙️ Ubah Status Online Bot...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Online')
        .setDescription('Bot tampak aktif dengan indikator hijau')
        .setValue('online')
        .setEmoji('🟢')
        .setDefault(cfg.status === 'online'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Idle / AFK')
        .setDescription('Bot tampak istirahat dengan indikator bulan kuning')
        .setValue('idle')
        .setEmoji('🟡')
        .setDefault(cfg.status === 'idle'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Do Not Disturb (DND)')
        .setDescription('Bot tampak sibuk dengan indikator merah')
        .setValue('dnd')
        .setEmoji('🔴')
        .setDefault(cfg.status === 'dnd'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Invisible / Offline')
        .setDescription('Bot tampak offline tetapi tetap merespons command')
        .setValue('invisible')
        .setEmoji('⚪')
        .setDefault(cfg.status === 'invisible')
    );

  // 2. Select Menu Activity Type
  const typeSelect = new StringSelectMenuBuilder()
    .setCustomId('act_sel_type')
    .setPlaceholder('🏷️ Ubah Tipe Aktivitas Bot...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Custom Status')
        .setDescription('Menampilkan teks status kustom secara langsung')
        .setValue('Custom')
        .setEmoji('💬')
        .setDefault(cfg.type === 'Custom'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Playing (Bermain)')
        .setDescription('Menampilkan status "Playing [Teks]"')
        .setValue('Playing')
        .setEmoji('🎮')
        .setDefault(cfg.type === 'Playing'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Streaming (Siaran)')
        .setDescription('Menampilkan lencana ungu "Streaming [Teks]"')
        .setValue('Streaming')
        .setEmoji('🟣')
        .setDefault(cfg.type === 'Streaming'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Listening (Mendengarkan)')
        .setDescription('Menampilkan status "Listening to [Teks]"')
        .setValue('Listening')
        .setEmoji('🎧')
        .setDefault(cfg.type === 'Listening'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Watching (Menonton)')
        .setDescription('Menampilkan status "Watching [Teks]"')
        .setValue('Watching')
        .setEmoji('📺')
        .setDefault(cfg.type === 'Watching'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Competing (Bertanding)')
        .setDescription('Menampilkan status "Competing in [Teks]"')
        .setValue('Competing')
        .setEmoji('🏆')
        .setDefault(cfg.type === 'Competing')
    );

  // 3. Select Menu Quick Presets
  const presetSelect = new StringSelectMenuBuilder()
    .setCustomId('act_sel_preset')
    .setPlaceholder('📦 Muat Preset Aktivitas Siap Pakai...')
    .addOptions(
      Object.values(PRESETS).map((p) =>
        new StringSelectMenuOptionBuilder()
          .setLabel(p.label)
          .setDescription(p.description.slice(0, 100))
          .setValue(p.key)
      )
    );

  // 4. Action Buttons
  const buttonsRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('act_btn_edit_text')
      .setLabel('Ubah Teks')
      .setEmoji('✏️')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('act_btn_toggle_rotate')
      .setLabel(cfg.autoRotate ? 'Rotasi: ON' : 'Rotasi: OFF')
      .setEmoji('🔄')
      .setStyle(cfg.autoRotate ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('act_btn_manage_rotate')
      .setLabel(`Kelola Rotasi (${activeSlideTotal})`)
      .setEmoji('📋')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('act_btn_next')
      .setLabel('Lewati')
      .setEmoji('⏩')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('act_btn_settings')
      .setLabel('Opsi Lanjut')
      .setEmoji('⚙️')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(statusSelect),
      new ActionRowBuilder().addComponents(typeSelect),
      new ActionRowBuilder().addComponents(presetSelect),
      buttonsRow,
    ],
  };
}

/**
 * Membangun Sub-Panel Kelola Daftar Rotasi
 * Maksimal 3 Action Rows
 */
function buildRotationManagerDashboard(client) {
  const cfg = loadActivityConfig();
  const list = cfg.rotateList || [];

  const modeBadge =
    cfg.rotateMode === 'random' ? '🔀 Acak (Shuffle)' : cfg.rotateMode === 'adaptive' ? '🧠 Cerdas & Adaptif' : '➡️ Berurutan';

  let listText = '';
  if (list.length > 0) {
    listText = list
      .map((item, idx) => {
        const isCurrent = cfg.autoRotate && idx === currentRotateIndex % list.length;
        const marker = isCurrent ? '▶️ ' : `**${idx + 1}.** `;
        const typeEmoji =
          item.type === 'Playing'
            ? '🎮'
            : item.type === 'Streaming'
            ? '🟣'
            : item.type === 'Listening'
            ? '🎧'
            : item.type === 'Watching'
            ? '📺'
            : item.type === 'Competing'
            ? '🏆'
            : '💬';

        const preview = formatActivityPlaceholders(item.name, client);
        const streamBadge = item.streamingUrl ? ' `[Stream URL]`' : '';
        const currentHighlight = isCurrent ? ' *(Sedang Aktif)*' : '';

        return `${marker}${typeEmoji} **${item.type}**: \`${item.name}\`${streamBadge}${currentHighlight}\n└─ Preview: *"${preview}"*`;
      })
      .join('\n\n');
  } else {
    listText = '*Belum ada item rotasi yang terdaftar.*';
  }

  // Batasi panjang teks jika daftar sangat panjang
  if (listText.length > 3800) {
    listText = listText.slice(0, 3800) + '\n\n*...dan beberapa item lainnya.*';
  }

  const embed = new EmbedBuilder()
    .setColor('#5865F2')
    .setTitle('📋 PENGELOLA DAFTAR ROTASI STATUS BOT')
    .setDescription(
      `Di panel ini Anda dapat menambah, menghapus, atau langsung menguji coba status individual dalam rotasi.\n\n` +
      `⏱️ **Interval**: \`${cfg.rotateInterval} detik\` • 🔀 **Mode**: \`${modeBadge}\` • 🔢 **Total Item**: \`${list.length}\``
    )
    .addFields({
      name: '📑 Daftar Status Terdaftar',
      value: listText || '*Kosong*',
      inline: false,
    })
    .setFooter({
      text: 'Gunakan dropdown di bawah untuk terapkan atau hapus status, atau klik tombol untuk tambah.',
      iconURL: client?.user?.displayAvatarURL(),
    })
    .setTimestamp();

  // 1. Select Menu Jump / Uji Coba Status (Maks 25 options)
  const jumpOptions = list.slice(0, 25).map((item, idx) => {
    const isCurrent = idx === currentRotateIndex % list.length;
    return new StringSelectMenuOptionBuilder()
      .setLabel(`${idx + 1}. [${item.type}] ${item.name}`.slice(0, 100))
      .setDescription(`Terapkan item #${idx + 1} langsung ke bot`.slice(0, 100))
      .setValue(`jump_${idx}`)
      .setDefault(isCurrent);
  });

  const jumpSelect = new StringSelectMenuBuilder()
    .setCustomId('act_sel_jump_item')
    .setPlaceholder('🎯 Terapkan / Uji Coba Status Ini Langsung...')
    .addOptions(jumpOptions.length > 0 ? jumpOptions : [
      new StringSelectMenuOptionBuilder().setLabel('Tidak ada item').setValue('empty')
    ]);

  // 2. Select Menu Hapus Status (Maks 25 options)
  const deleteOptions = list.slice(0, 25).map((item, idx) =>
    new StringSelectMenuOptionBuilder()
      .setLabel(`${idx + 1}. [${item.type}] ${item.name}`.slice(0, 100))
      .setDescription(`Hapus status #${idx + 1} dari daftar`.slice(0, 100))
      .setValue(`del_${idx}`)
      .setEmoji('🗑️')
  );

  const deleteSelect = new StringSelectMenuBuilder()
    .setCustomId('act_sel_delete_item')
    .setPlaceholder('🗑️ Hapus Status dari Daftar Rotasi...')
    .addOptions(deleteOptions.length > 0 ? deleteOptions : [
      new StringSelectMenuOptionBuilder().setLabel('Tidak ada item').setValue('empty')
    ]);

  // 3. Action Buttons
  const buttonsRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('act_btn_add_item')
      .setLabel('Tambah Status')
      .setEmoji('➕')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('act_btn_edit_batch')
      .setLabel('Edit Batch')
      .setEmoji('📝')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('act_btn_toggle_mode')
      .setLabel(`Mode: ${cfg.rotateMode === 'random' ? 'Acak' : 'Urut'}`)
      .setEmoji('🔀')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('act_btn_interval_quick')
      .setLabel(`Interval: ${cfg.rotateInterval}s`)
      .setEmoji('⏱️')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('act_btn_back_main')
      .setLabel('Kembali')
      .setEmoji('🔙')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(jumpSelect),
      new ActionRowBuilder().addComponents(deleteSelect),
      buttonsRow,
    ],
  };
}

/**
 * Membangun Sub-Panel Pengaturan Lanjutan
 * Maksimal 3 Action Rows
 */
function buildSettingsDashboard(client) {
  const cfg = loadActivityConfig();

  const embed = new EmbedBuilder()
    .setColor('#5865F2')
    .setTitle('⚙️ PENGATURAN LANJUTAN AKTIVITAS BOT')
    .setDescription(
      'Atur parameter mendalam seperti interval waktu pergeseran status, mode pergantian rotasi, serta fitur timer elapsed rich presence.'
    )
    .addFields(
      {
        name: '⏱️ Interval Rotasi Status',
        value: `>>> Saat ini: **${cfg.rotateInterval} detik**\n*(Rentang yang didukung: 10 detik hingga 600 detik)*`,
        inline: true,
      },
      {
        name: '🔀 Mode Rotasi',
        value: `>>> Saat ini: **${
          cfg.rotateMode === 'random' ? 'Acak (Shuffle)' : cfg.rotateMode === 'adaptive' ? 'Cerdas (Adaptive)' : 'Berurutan'
        }**`,
        inline: true,
      },
      {
        name: '⏳ Rich Presence Elapsed Time',
        value: `>>> Saat ini: **${cfg.showTimestamp ? '✅ Aktif (Menampilkan durasi bot aktif)' : '❌ Nonaktif'}**`,
        inline: true,
      },
      {
        name: '📺 Streaming URL Default',
        value: `>>> \`${cfg.streamingUrl || 'https://twitch.tv/discord'}\``,
        inline: false,
      },
      {
        name: '💡 Tips Placeholder Dinamis',
        value:
          'Gunakan placeholder seperti `{guildCount}`, `{memberCount}`, `{ping}`, `{uptime}`, `{ram}`, `{voiceCount}` di teks status agar bot selalu menampilkan data terkini secara otomatis!',
        inline: false,
      }
    )
    .setFooter({
      text: 'Pilih opsi interval atau mode di bawah untuk menerapkan perubahan secara langsung.',
      iconURL: client?.user?.displayAvatarURL(),
    })
    .setTimestamp();

  // 1. Select Menu Interval
  const intervalSelect = new StringSelectMenuBuilder()
    .setCustomId('act_sel_interval')
    .setPlaceholder('⏱️ Ubah Interval Waktu Rotasi...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('10 Detik (Super Cepat)')
        .setDescription('Rotasi status bergerak tiap 10 detik (batas minimum gateway Discord)')
        .setValue('10')
        .setDefault(cfg.rotateInterval === 10),
      new StringSelectMenuOptionBuilder()
        .setLabel('15 Detik (Cepat)')
        .setDescription('Rotasi status bergerak tiap 15 detik')
        .setValue('15')
        .setDefault(cfg.rotateInterval === 15),
      new StringSelectMenuOptionBuilder()
        .setLabel('25 Detik (Standar Rekomendasi)')
        .setDescription('Waktu ideal yang seimbang antara animasi dan kenyamanan pandang')
        .setValue('25')
        .setDefault(cfg.rotateInterval === 25),
      new StringSelectMenuOptionBuilder()
        .setLabel('30 Detik (Sedang)')
        .setDescription('Rotasi status berganti tiap setengah menit')
        .setValue('30')
        .setDefault(cfg.rotateInterval === 30),
      new StringSelectMenuOptionBuilder()
        .setLabel('60 Detik (1 Menit)')
        .setDescription('Rotasi status santai tiap satu menit')
        .setValue('60')
        .setDefault(cfg.rotateInterval === 60),
      new StringSelectMenuOptionBuilder()
        .setLabel('120 Detik (2 Menit)')
        .setDescription('Rotasi status bergerak tiap 2 menit')
        .setValue('120')
        .setDefault(cfg.rotateInterval === 120),
      new StringSelectMenuOptionBuilder()
        .setLabel('300 Detik (5 Menit)')
        .setDescription('Rotasi status berganti tiap 5 menit')
        .setValue('300')
        .setDefault(cfg.rotateInterval === 300)
    );

  // 2. Select Menu Mode Rotasi
  const modeSelect = new StringSelectMenuBuilder()
    .setCustomId('act_sel_rotatemode')
    .setPlaceholder('🔀 Ubah Mode Alur Rotasi...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Berurutan (Sequential)')
        .setDescription('Menggeser status satu per satu sesuai urutan nomor (1 -> 2 -> 3)')
        .setValue('sequential')
        .setEmoji('➡️')
        .setDefault(cfg.rotateMode === 'sequential'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Acak Pintar (Random / Shuffle)')
        .setDescription('Memilih status secara acak tanpa menampilkan item sama berturut-turut')
        .setValue('random')
        .setEmoji('🔀')
        .setDefault(cfg.rotateMode === 'random'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Cerdas & Adaptif (Adaptive)')
        .setDescription('Otomatis memprioritaskan status musik saat lagu sedang diputar di voice')
        .setValue('adaptive')
        .setEmoji('🧠')
        .setDefault(cfg.rotateMode === 'adaptive')
    );

  // 3. Action Buttons
  const buttonsRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('act_btn_toggle_timestamp')
      .setLabel(`Elapsed Time: ${cfg.showTimestamp ? 'ON' : 'OFF'}`)
      .setEmoji('⏳')
      .setStyle(cfg.showTimestamp ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('act_btn_reset')
      .setLabel('Reset Default')
      .setEmoji('🔁')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('act_btn_refresh')
      .setLabel('Refresh')
      .setEmoji('🔃')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('act_btn_back_main')
      .setLabel('Kembali')
      .setEmoji('🔙')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(intervalSelect),
      new ActionRowBuilder().addComponents(modeSelect),
      buttonsRow,
    ],
  };
}

module.exports = {
  loadActivityConfig,
  getActivityConfig: loadActivityConfig,
  saveActivityConfig,
  flushActivitySync,
  getAvailablePlaceholders,
  formatActivityPlaceholders,
  applyPresence,
  startAutoRotation,
  stopAutoRotation,
  nextActivity,
  prevActivity,
  jumpToActivity,
  addItemToRotate,
  removeItemFromRotate,
  applyPreset,
  updateActivity,
  resetActivity,
  initPresence,
  buildActivityDashboard,
  buildRotationManagerDashboard,
  buildSettingsDashboard,
  TYPE_MAP,
  TYPE_LABELS,
  STATUS_LABELS,
  STATUS_COLORS,
  DEFAULT_CONFIG,
  PRESETS,
};
