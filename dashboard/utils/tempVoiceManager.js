const fs = require('fs');
const path = require('path');
const {
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const config = require('../config.json');
const {
  buildVoicePublicBanner,
  buildVoiceControlPayload,
  syncOwnerDmPanel,
  deleteOldOwnerDmPanel,
} = require('./tempVoicePanel.js');
const { tempVoiceBridge } = require('./tempVoiceBridge.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const TEMP_VOICE_FILE = path.join(DATA_DIR, 'tempVoiceChannels.json');

// In-memory tracker untuk temporary voice channels
const tempVoiceChannels = new Map(); // channelId -> { ownerId, guildId, createdAt }

// Lock concurrency per-user untuk mencegah double trigger/duplikasi channel
const creatingUserLock = new Set();

/**
 * Memuat temporary voice channels dari disk
 */
function loadTempVoiceChannels() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(TEMP_VOICE_FILE)) {
      const raw = fs.readFileSync(TEMP_VOICE_FILE, 'utf-8');
      const data = JSON.parse(raw || '{}');
      tempVoiceChannels.clear();
      for (const [key, val] of Object.entries(data)) {
        tempVoiceChannels.set(key, val);
      }
    }
  } catch (err) {
    console.error('[TEMP VOICE] Gagal memuat data temporary voice channels:', err);
  }
}

let tempVoiceWriteTimer = null;

/**
 * Menyimpan temporary voice channels ke disk secara Asynchronous & Non-blocking
 */
function saveTempVoiceChannels() {
  if (tempVoiceWriteTimer) clearTimeout(tempVoiceWriteTimer);
  tempVoiceWriteTimer = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const obj = {};
      for (const [key, val] of tempVoiceChannels.entries()) {
        obj[key] = val;
      }
      await fs.promises.writeFile(TEMP_VOICE_FILE, JSON.stringify(obj, null, 2), 'utf-8');
    } catch (err) {
      console.error('[TEMP VOICE] Gagal menyimpan data temporary voice channels:', err);
    }
  }, 300);
}

function flushTempVoiceSync() {
  if (tempVoiceWriteTimer) {
    clearTimeout(tempVoiceWriteTimer);
    tempVoiceWriteTimer = null;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const obj = {};
    for (const [key, val] of tempVoiceChannels.entries()) {
      obj[key] = val;
    }
    fs.writeFileSync(TEMP_VOICE_FILE, JSON.stringify(obj, null, 2), 'utf-8');
  } catch (err) {
    console.error('[TEMP VOICE] Gagal menyimpan data temporary voice channels (sync):', err);
  }
}

// Inisialisasi awal pembacaan dari storage
loadTempVoiceChannels();

/**
 * Bersihkan voice chat sementara yang kosong saat bot baru menyala (Ghost Channels)
 */
async function cleanupGhostVoiceChannels(client) {
  loadTempVoiceChannels();

  for (const guild of client.guilds.cache.values()) {
    try {
      const serverConfig = getServerConfig(guild.id);
      if (!serverConfig.tempVoiceEnabled) continue;

      // 1. Bersihkan berdasarkan kategori tempVoiceCategory
      if (serverConfig.tempVoiceCategory) {
        const category = guild.channels.cache.get(serverConfig.tempVoiceCategory);
        if (category) {
          const channelsInCategory = guild.channels.cache.filter(
            (ch) => ch.parentId === serverConfig.tempVoiceCategory &&
                    ch.type === ChannelType.GuildVoice &&
                    ch.id !== serverConfig.tempVoiceMasterChannel
          );

          for (const ch of channelsInCategory.values()) {
            const humanMembers = ch.members.filter((m) => !m.user.bot);
            if (humanMembers.size === 0) {
              tempVoiceChannels.delete(ch.id);
              await ch.delete('Membersihkan voice chat sementara kosong saat startup.').catch(() => {});
              console.log(`[TEMP VOICE CLEANUP] Menghapus channel kosong di kategori: ${ch.name} (${ch.id})`);
            }
          }
        }
      }

      // 2. Bersihkan channel yang tercatat di database namun sudah kosong
      for (const [chanId, data] of tempVoiceChannels.entries()) {
        if (data.guildId === guild.id) {
          const ch = guild.channels.cache.get(chanId);
          if (!ch) {
            tempVoiceChannels.delete(chanId);
          } else {
            const humanMembers = ch.members.filter((m) => !m.user.bot);
            if (humanMembers.size === 0) {
              tempVoiceChannels.delete(chanId);
              await ch.delete('Membersihkan voice chat sementara kosong saat startup.').catch(() => {});
              console.log(`[TEMP VOICE CLEANUP] Menghapus temporary channel kosong: ${ch.name} (${chanId})`);
            }
          }
        }
      }
    } catch (cleanErr) {
      console.error(`[TEMP VOICE CLEANUP ERROR] Guild ${guild.id}:`, cleanErr);
    }
  }

  saveTempVoiceChannels();
  await tempVoiceBridge.syncStartupRooms(client).catch(() => {});
}

/**
 * Handle aktivitas voice state untuk Join-To-Create & Auto-Delete
 */
async function handleVoiceState(oldState, newState) {
  const member = newState.member || oldState.member;
  if (!member || member.user.bot) return;

  const guild = newState.guild || oldState.guild;
  if (!guild) return;

  const serverConfig = getServerConfig(guild.id);

  // 1. AUTO-DELETE: Jika pengguna meninggalkan channel dan channel tersebut kosong
  if (oldState.channelId && oldState.channelId !== newState.channelId) {
    const oldChannel = oldState.channel;
    if (oldChannel) {
      // Cek apakah channel ini adalah channel sementara (baik di tracker atau di bawah kategori temp voice)
      const isTemp =
        tempVoiceChannels.has(oldState.channelId) ||
        (serverConfig.tempVoiceCategory &&
          oldChannel.parentId === serverConfig.tempVoiceCategory &&
          oldChannel.id !== serverConfig.tempVoiceMasterChannel);

      if (isTemp) {
        // Cek apakah semua member (non-bot) sudah keluar
        const humanMembers = oldChannel.members.filter((m) => !m.user.bot);
        if (humanMembers.size === 0) {
          const chData = tempVoiceChannels.get(oldState.channelId);
          if (chData && chData.dmMessageId) {
            await deleteOldOwnerDmPanel(guild.client, chData.ownerId, chData.dmMessageId);
          }

          tempVoiceChannels.delete(oldState.channelId);
          saveTempVoiceChannels();
          await tempVoiceBridge.unregisterRoom(oldState.channelId).catch(() => {});
          try {
            await oldChannel.delete('Semua pengguna telah meninggalkan voice chat pribadi.');
          } catch (delErr) {
            // Abaikan jika channel sudah terhapus
          }
        }
      }
    }
  }

  // 2. JOIN-TO-CREATE: Jika pengguna masuk ke Master Voice Hub
  if (
    newState.channelId &&
    serverConfig.tempVoiceEnabled &&
    serverConfig.tempVoiceMasterChannel &&
    newState.channelId === serverConfig.tempVoiceMasterChannel
  ) {
    // Hindari double trigger / race condition per member
    if (creatingUserLock.has(member.id)) {
      return;
    }
    creatingUserLock.add(member.id);

    try {
      // CEK ANTI-DUPLIKASI: Cek apakah member sudah memiliki room aktif di server ini
      let existingVoice = null;
      for (const [id, data] of tempVoiceChannels.entries()) {
        if (data.ownerId === member.id && data.guildId === guild.id) {
          const ch = guild.channels.cache.get(id);
          if (ch) {
            existingVoice = ch;
            break;
          } else {
            // Channel sudah tidak ada di Discord, bersihkan dari tracker
            tempVoiceChannels.delete(id);
          }
        }
      }

      // Jika user sudah punya room yang masih ada (meskipun namanya sudah diubah langsung dari voice-nya)
      if (existingVoice) {
        // Pindahkan user kembali ke room miliknya daripada membuat channel duplikat!
        await newState.setChannel(existingVoice).catch(() => {});
        saveTempVoiceChannels();
        return;
      }

      const channelName = `🔊・Room ${member.displayName || member.user.username}`;
      const parentCategory = serverConfig.tempVoiceCategory || newState.channel?.parentId;

      // Buat voice channel pribadi baru
      const newVoice = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildVoice,
        parent: parentCategory || undefined,
        permissionOverwrites: [
          {
            id: member.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.ManageChannels,
              PermissionFlagsBits.MoveMembers,
              PermissionFlagsBits.PrioritySpeaker,
              PermissionFlagsBits.Connect,
              PermissionFlagsBits.Speak,
            ],
          },
          {
            id: guild.members.me.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.ManageChannels,
              PermissionFlagsBits.MoveMembers,
              PermissionFlagsBits.Connect,
              PermissionFlagsBits.Speak,
            ],
          },
        ],
      });

      // Catat channel baru secara in-memory dan persisten ke file
      tempVoiceChannels.set(newVoice.id, {
        ownerId: member.id,
        guildId: guild.id,
        createdAt: Date.now(),
      });
      saveTempVoiceChannels();
      await tempVoiceBridge.registerRoom({
        guildId: guild.id,
        channelId: newVoice.id,
        ownerId: member.id,
      }).catch(() => {});

      // Pindahkan member ke channel yang baru dibuat
      await newState.setChannel(newVoice);

      // 1. Kirim banner publik terproteksi di chat teks voice channel
      const bannerPayload = buildVoicePublicBanner(newVoice, member.id);
      const bannerMsg = await newVoice.send(bannerPayload).catch(() => null);

      // 2. Kirim panel kontrol rahasia langsung ke DM pemilik room
      const dmMsgId = await syncOwnerDmPanel(guild.client, member.id, newVoice);

      // Simpan data channel, bannerMessageId, dan dmMessageId
      tempVoiceChannels.set(newVoice.id, {
        ownerId: member.id,
        guildId: guild.id,
        createdAt: Date.now(),
        bannerMessageId: bannerMsg?.id || null,
        dmMessageId: dmMsgId || null,
      });
      saveTempVoiceChannels();
    } catch (err) {
      console.error('[TEMP VOICE ERROR]', err);
    } finally {
      // Lepaskan lock setelah beberapa saat agar tidak ada bentrok
      setTimeout(() => {
        creatingUserLock.delete(member.id);
      }, 1500);
    }
  }
}

module.exports = {
  tempVoiceChannels,
  handleVoiceState,
  cleanupGhostVoiceChannels,
  saveTempVoiceChannels,
  loadTempVoiceChannels,
  flushTempVoiceSync,
};
