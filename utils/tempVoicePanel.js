const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const config = require('../config.json');
const { messageRenderer } = require('./messages/messageRenderer.js');

/**
 * Membangun Pesan Banner Publik di Chat Voice Channel
 * Pesan ini terlihat di voice text chat, tetapi TIDAK menampilkan kontrol rahasia.
 * Kontrol rahasia hanya bisa dibuka oleh pemilik secara Ephemeral / via DM.
 * @param {import('discord.js').VoiceChannel} channel
 * @param {string} ownerId
 */
function buildVoicePublicBanner(channel, ownerId) {
  const currentMembersCount = channel.members.filter((m) => !m.user.bot).size;
  const serverConfig = getServerConfig(channel.guild.id);
  const panelColor = serverConfig.voicePanelColor || config.colors.primary;
  const panelTitle = serverConfig.voicePanelTitle || `🎙️ Voice Room Pribadi: ${channel.name}`;

  const defaultDesc =
    `Selamat datang di voice chat pribadi Anda, <@${ownerId}>!\n\n` +
    `🔒 **Keamanan & Privasi:**\n` +
    `Panel pengaturan room ini **bersifat rahasia** dan hanya dapat diakses serta dilihat oleh pemilik room.\n\n` +
    `• Panel kontrol lengkap telah dikirimkan ke **DM (Pesan Langsung)** <@${ownerId}>.\n` +
    `• Atau klik tombol **"Buka Panel Kontrol"** di bawah ini untuk membukanya secara pribadi *(hanya Anda yang dapat melihatnya)*.\n\n` +
    `*👥 Member Aktif:* \`${currentMembersCount} orang\` • *💡 Room otomatis terhapus saat kosong.*`;

  const embedDesc = serverConfig.voicePanelDesc
    ? serverConfig.voicePanelDesc
        .replace(/{user}/g, `<@${ownerId}>`)
        .replace(/{server}/g, channel.guild.name)
        .replace(/{channel}/g, channel.name)
    : defaultDesc;

  const embed = new EmbedBuilder()
    .setColor(panelColor)
    .setTitle(panelTitle)
    .setDescription(embedDesc)
    .setFooter({ text: serverConfig.voicePanelFooter || 'Sistem Voice Chat Pribadi • Panel Terproteksi' })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vc_btn_open_panel|${channel.id}|${ownerId}`)
      .setLabel('🎛️ Buka Panel Kontrol')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('⚙️'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_claim|${channel.id}|${ownerId}`)
      .setLabel('Klaim Room')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('👑')
  );

  return {
    embeds: [embed],
    components: [row],
  };
}

/**
 * Membangun Payload Panel Kontrol Voice Chat Lengkap (Privat untuk Owner)
 * @param {import('discord.js').VoiceChannel} channel
 * @param {string} ownerId
 */
function buildVoiceControlPayload(channel, ownerId) {
  const guild = channel.guild;
  const everyoneRole = guild.roles.everyone;
  const everyoneOverwrite = channel.permissionOverwrites.cache.get(everyoneRole.id);

  // Status Kunci
  const isLocked = everyoneOverwrite ? everyoneOverwrite.deny.has(PermissionFlagsBits.Connect) : false;

  // Status Visibilitas
  const isHidden = everyoneOverwrite ? everyoneOverwrite.deny.has(PermissionFlagsBits.ViewChannel) : false;

  // Status Kapasitas
  const userLimit = channel.userLimit;
  const limitText = userLimit === 0 ? 'Bebas (Tanpa Batas)' : `${userLimit} Pengguna`;

  // Bitrate Suara
  const bitrateKbps = Math.round(channel.bitrate / 1000);

  // Member yang sedang terhubung
  const currentMembersCount = channel.members.filter((m) => !m.user.bot).size;
  const serverConfig = getServerConfig(guild.id);
  const panelTitle = serverConfig.voicePanelTitle || '🎙️ Panel Pengaturan Voice Chat Pribadi';
  const panelFooter = serverConfig.voicePanelFooter || 'Sistem Voice Chat Otomatis • Kendali Penuh Pemilik';
  const normalColor = serverConfig.voicePanelColor || config.colors.primary;

  const embed = new EmbedBuilder()
    .setColor(isLocked ? config.colors.danger : normalColor)
    .setTitle(panelTitle)
    .setDescription(
      `Selamat datang di voice chat pribadi Anda, <@${ownerId}>!\n` +
      `Gunakan tombol interaktif di bawah ini untuk mengontrol privasi, kuota member, dan status room Anda.\n\n` +
      `**📊 Status Room Terkini:**\n` +
      `• 👑 **Pemilik:** <@${ownerId}>\n` +
      `• 🔊 **Nama Channel:** \`${channel.name}\`\n` +
      `• 🔒 **Status Akses:** ${isLocked ? '🔴 **Terkunci** (Privat)' : '🟢 **Terbuka** (Publik)'}\n` +
      `• 👁️ **Visibilitas:** ${isHidden ? '🕶️ **Tersembunyi** (Hidden)' : '👁️ **Terlihat** (Visible)'}\n` +
      `• 👥 **Kapasitas:** \`${limitText}\` *(Aktif: ${currentMembersCount})*\n` +
      `• ⚡ **Kualitas Bitrate:** \`${bitrateKbps} kbps\`\n\n` +
      `*💡 Panel ini hanya dapat dilihat dan dioperasikan oleh Anda sebagai pemilik room.*`
    )
    .setFooter({ text: panelFooter })
    .setTimestamp();

  // Baris 1: Akses, Visibilitas, Kapasitas & Nama
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vc_btn_lock|${channel.id}|${ownerId}`)
      .setLabel(isLocked ? 'Buka Room' : 'Kunci Room')
      .setStyle(isLocked ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji(isLocked ? '🔓' : '🔒'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_hide|${channel.id}|${ownerId}`)
      .setLabel(isHidden ? 'Tampilkan' : 'Sembunyikan')
      .setStyle(isHidden ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji(isHidden ? '👁️' : '🕶️'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_limit|${channel.id}|${ownerId}`)
      .setLabel('Batas User')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('👥'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_rename|${channel.id}|${ownerId}`)
      .setLabel('Ganti Nama')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('✏️')
  );

  // Baris 2: Manajemen Member & Room
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vc_btn_permit|${channel.id}|${ownerId}`)
      .setLabel('Izinkan Masuk')
      .setStyle(ButtonStyle.Success)
      .setEmoji('✅'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_kick|${channel.id}|${ownerId}`)
      .setLabel('Keluarkan')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🚫'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_transfer|${channel.id}|${ownerId}`)
      .setLabel('Transfer')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_delete|${channel.id}|${ownerId}`)
      .setLabel('Tutup Room')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🗑️')
  );

  return {
    embeds: [embed],
    components: [row1, row2],
  };
}

/**
 * Membangun Pesan Banner Publik di Chat Voice Channel menggunakan Universal Template
 * @param {import('discord.js').VoiceChannel} channel
 * @param {string} ownerId
 */
async function renderVoicePublicBanner(channel, ownerId) {
  const currentMembersCount = channel.members ? channel.members.filter((m) => !m.user.bot).size : 1;
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vc_btn_open_panel|${channel.id}|${ownerId}`)
      .setLabel('🎛️ Buka Panel Kontrol')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('⚙️'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_claim|${channel.id}|${ownerId}`)
      .setLabel('Klaim Room')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('👑')
  );

  try {
    const rendered = await messageRenderer.render(channel.guild?.id || '0', 'VOICE_ROOM_CREATED', {
      guild: channel.guild,
      channel,
      voiceChannel: channel.name,
      user: `<@${ownerId}>`,
      userId: ownerId,
      voiceMembersCount: currentMembersCount,
    });
    return {
      content: rendered.content,
      embeds: rendered.embeds,
      components: [row],
      allowedMentions: rendered.allowedMentions,
    };
  } catch (_) {
    return buildVoicePublicBanner(channel, ownerId);
  }
}

/**
 * Membangun Payload Panel Kontrol Voice Chat Lengkap menggunakan Universal Template
 * @param {import('discord.js').VoiceChannel} channel
 * @param {string} ownerId
 */
async function renderVoiceControlPayload(channel, ownerId) {
  const guild = channel.guild;
  const everyoneRole = guild.roles?.everyone;
  const everyoneOverwrite = channel.permissionOverwrites?.cache?.get(everyoneRole?.id);
  const isLocked = everyoneOverwrite ? everyoneOverwrite.deny.has(PermissionFlagsBits.Connect) : false;
  const isHidden = everyoneOverwrite ? everyoneOverwrite.deny.has(PermissionFlagsBits.ViewChannel) : false;
  const userLimit = channel.userLimit || 0;
  const limitText = userLimit === 0 ? 'Bebas (Tanpa Batas)' : `${userLimit} Pengguna`;
  const bitrateKbps = Math.round((channel.bitrate || 64000) / 1000);
  const currentMembersCount = channel.members ? channel.members.filter((m) => !m.user.bot).size : 1;

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vc_btn_lock|${channel.id}|${ownerId}`)
      .setLabel(isLocked ? 'Buka Room' : 'Kunci Room')
      .setStyle(isLocked ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji(isLocked ? '🔓' : '🔒'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_hide|${channel.id}|${ownerId}`)
      .setLabel(isHidden ? 'Tampilkan' : 'Sembunyikan')
      .setStyle(isHidden ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji(isHidden ? '👁️' : '🕶️'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_limit|${channel.id}|${ownerId}`)
      .setLabel('Batas User')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('👥'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_rename|${channel.id}|${ownerId}`)
      .setLabel('Ganti Nama')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('✏️')
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vc_btn_permit|${channel.id}|${ownerId}`)
      .setLabel('Izinkan Masuk')
      .setStyle(ButtonStyle.Success)
      .setEmoji('✅'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_kick|${channel.id}|${ownerId}`)
      .setLabel('Keluarkan')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🚫'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_transfer|${channel.id}|${ownerId}`)
      .setLabel('Transfer')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_delete|${channel.id}|${ownerId}`)
      .setLabel('Tutup Room')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🗑️')
  );

  try {
    const rendered = await messageRenderer.render(guild?.id || '0', 'VOICE_ROOM_CONTROL_PANEL', {
      guild,
      channel,
      voiceChannel: channel.name,
      user: `<@${ownerId}>`,
      userId: ownerId,
      voiceLimit: limitText,
      voiceBitrate: bitrateKbps,
      voiceMembersCount: currentMembersCount,
    });
    return {
      content: rendered.content,
      embeds: rendered.embeds,
      components: [row1, row2],
      allowedMentions: rendered.allowedMentions,
    };
  } catch (_) {
    return buildVoiceControlPayload(channel, ownerId);
  }
}

/**
 * Memperbarui tampilan banner publik di chat voice channel
 * @param {import('discord.js').VoiceChannel} channel
 * @param {string} ownerId
 * @param {string} [bannerMessageId]
 */
async function updateVoiceControlBanner(channel, ownerId, bannerMessageId) {
  if (!channel) return;
  try {
    const payload = await renderVoicePublicBanner(channel, ownerId);

    if (bannerMessageId) {
      const msg = await channel.messages.fetch(bannerMessageId).catch(() => null);
      if (msg) {
        return await msg.edit(payload).catch(() => {});
      }
    }

    const messages = await channel.messages.fetch({ limit: 10 }).catch(() => null);
    if (messages) {
      const bannerMsg = messages.find(
        (m) => m.author.id === channel.client.user.id &&
               m.embeds.length > 0 &&
               m.embeds[0].title?.includes('Voice Room Pribadi')
      );
      if (bannerMsg) {
        return await bannerMsg.edit(payload).catch(() => {});
      }
    }
  } catch (err) {
    console.error('[UPDATE VOICE BANNER ERROR]', err);
  }
}

/**
 * Mengirim atau memperbarui pesan panel di DM pemilik voice chat
 * @param {import('discord.js').Client} client
 * @param {string} ownerId
 * @param {import('discord.js').VoiceChannel} channel
 * @param {string} [dmMessageId]
 * @returns {Promise<string|null>} ID pesan DM yang dikirim
 */
async function syncOwnerDmPanel(client, ownerId, channel, dmMessageId) {
  if (!client || !ownerId || !channel) return null;
  try {
    const user = await client.users.fetch(ownerId).catch(() => null);
    if (!user) return null;

    const payload = await renderVoiceControlPayload(channel, ownerId);

    // Jika pesan DM sebelumnya ada, coba edit
    if (dmMessageId) {
      try {
        const dmChannel = await user.createDM();
        const existingMsg = await dmChannel.messages.fetch(dmMessageId).catch(() => null);
        if (existingMsg) {
          await existingMsg.edit(payload).catch(() => {});
          return dmMessageId;
        }
      } catch (editErr) {}
    }

    // Jika belum ada atau gagal edit, kirim pesan DM baru
    const sentMsg = await user.send(payload).catch(() => null);
    return sentMsg ? sentMsg.id : null;
  } catch (err) {
    // Member mungkin menutup DM (DMs closed)
    return null;
  }
}

/**
 * Menghapus pesan panel di DM pemilik lama saat terjadi pergantian pemilik
 * @param {import('discord.js').Client} client
 * @param {string} oldOwnerId
 * @param {string} oldDmMessageId
 */
async function deleteOldOwnerDmPanel(client, oldOwnerId, oldDmMessageId) {
  if (!client || !oldOwnerId || !oldDmMessageId) return;
  try {
    const oldUser = await client.users.fetch(oldOwnerId).catch(() => null);
    if (!oldUser) return;

    const dmChannel = await oldUser.createDM();
    const oldMsg = await dmChannel.messages.fetch(oldDmMessageId).catch(() => null);
    if (oldMsg) {
      await oldMsg.delete().catch(() => {});
      console.log(`[TEMP VOICE] Berhasil menghapus panel kontrol dari DM owner lama (${oldOwnerId}).`);
    }
  } catch (err) {
    // Abaikan jika pesan sudah terhapus
  }
}

module.exports = {
  buildVoicePublicBanner,
  buildVoiceControlPayload,
  renderVoicePublicBanner,
  renderVoiceControlPayload,
  updateVoiceControlBanner,
  syncOwnerDmPanel,
  deleteOldOwnerDmPanel,
};
