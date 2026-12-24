const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  PermissionFlagsBits,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const config = require('../config.json');

const VOICE_PRESETS = [
  { value: 'duo', label: '🎮 Duo (2 Orang)', desc: 'Atur kapasitas room maksimal 2 orang', emoji: '🎮' },
  { value: 'trio', label: '🎯 Trio (3 Orang)', desc: 'Atur kapasitas room maksimal 3 orang', emoji: '🎯' },
  { value: 'squad', label: '🔥 Squad (4 Orang)', desc: 'Atur kapasitas room maksimal 4 orang', emoji: '🔥' },
  { value: 'five', label: '⚔️ 5-Stack / Mabar (5 Orang)', desc: 'Atur kapasitas room maksimal 5 orang', emoji: '⚔️' },
  { value: 'unlimited', label: '♾️ Bebas (Tanpa Batas)', desc: 'Hapus batas user & buka kunci room', emoji: '♾️' },
  { value: 'private', label: '🔒 Mode Privat (Kunci + Sembunyi)', desc: 'Kunci dan sembunyikan room dari publik', emoji: '🔒' },
  { value: 'public', label: '🔓 Mode Publik (Buka + Tampilkan)', desc: 'Buka kunci dan tampilkan room ke publik', emoji: '🔓' },
];

/**
 * Membangun Control Deck Interaktif All-in-One untuk Voice Room
 * Bisa dipakai langsung di Voice Chat Room maupun secara Ephemeral.
 * Tombol otomatis memvalidasi bahwa hanya Pemilik Room / Admin yang bisa mengoperasikan.
 * @param {import('discord.js').VoiceChannel} channel
 * @param {string} ownerId
 */
function buildVoicePublicBanner(channel, ownerId) {
  const guild = channel.guild;
  const everyoneRole = guild.roles.everyone;
  const everyoneOverwrite = channel.permissionOverwrites?.cache?.get(everyoneRole.id);

  const isLocked = everyoneOverwrite ? everyoneOverwrite.deny.has(PermissionFlagsBits.Connect) : false;
  const isHidden = everyoneOverwrite ? everyoneOverwrite.deny.has(PermissionFlagsBits.ViewChannel) : false;

  const userLimit = channel.userLimit || 0;
  const humanMembers = channel.members ? channel.members.filter((m) => !m.user.bot) : null;
  const currentMembersCount = humanMembers ? humanMembers.size : 1;
  const limitText = userLimit === 0 ? `${currentMembersCount} / ∞ (Bebas)` : `${currentMembersCount} / ${userLimit} Orang`;
  const bitrateKbps = Math.round((channel.bitrate || 64000) / 1000);
  const ownerInRoom = channel.members ? channel.members.has(ownerId) : true;

  const memberMentions = humanMembers && humanMembers.size > 0
    ? Array.from(humanMembers.values()).slice(0, 8).map((m) => `<@${m.id}>`).join(', ') +
      (humanMembers.size > 8 ? ` *(+${humanMembers.size - 8} lainnya)*` : '')
    : '_Belum ada peserta_';

  const serverConfig = getServerConfig(guild.id);
  const normalColor = serverConfig.voicePanelColor || config.colors?.primary || '#5865F2';
  const panelColor = isLocked ? (config.colors?.danger || '#EF4444') : normalColor;
  const panelTitle = serverConfig.voicePanelTitle || `🎙️ Control Deck • ${channel.name}`;

  const ownerLine = ownerInRoom
    ? `<@${ownerId}>`
    : `<@${ownerId}> *(⚠️ Keluar — klik **👑 Klaim Room**)*`;

  const embed = new EmbedBuilder()
    .setColor(panelColor)
    .setTitle(panelTitle)
    .setDescription(
      `Kendalikan voice room pribadimu langsung dari panel di bawah ini.\n` +
      `*(Hanya pemilik room yang dapat menggunakan tombol pengaturan • Room otomatis terhapus saat kosong)*`
    )
    .addFields(
      { name: '👑 Pemilik Room', value: ownerLine, inline: true },
      { name: '🔒 Status Akses', value: isLocked ? '🔴 **Terkunci**' : '🟢 **Terbuka**', inline: true },
      { name: '👁️ Visibilitas', value: isHidden ? '🕶️ **Tersembunyi**' : '👁️ **Terlihat**', inline: true },
      { name: '👥 Kapasitas', value: `\`${limitText}\``, inline: true },
      { name: '🎚️ Kualitas Audio', value: `\`${bitrateKbps} kbps\``, inline: true },
      { name: '🔊 Nama Room', value: `\`${channel.name}\``, inline: true },
      { name: `🎧 Peserta Aktif (${currentMembersCount})`, value: memberMentions, inline: false }
    )
    .setFooter({ text: serverConfig.voicePanelFooter || 'Temp Voice 2.0 • Simpan Template agar pengaturanmu otomatis terpakai lain kali!' })
    .setTimestamp();

  // Row 1: Dropdown Preset Cepat 1-Klik
  const rowPreset = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`vc_sel_preset|${channel.id}|${ownerId}`)
      .setPlaceholder('⚡ Preset Cepat 1-Klik (Duo, Trio, Squad, Privat, Publik)...')
      .addOptions(
        VOICE_PRESETS.map((p) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(p.label)
            .setValue(p.value)
            .setDescription(p.desc)
            .setEmoji(p.emoji)
        )
      )
  );

  // Row 2: Kontrol Room Utama (5 tombol)
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vc_btn_lock|${channel.id}|${ownerId}`)
      .setLabel(isLocked ? 'Buka' : 'Kunci')
      .setStyle(isLocked ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji(isLocked ? '🔓' : '🔒'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_hide|${channel.id}|${ownerId}`)
      .setLabel(isHidden ? 'Tampilkan' : 'Sembunyi')
      .setStyle(isHidden ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji(isHidden ? '👁️' : '🕶️'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_limit|${channel.id}|${ownerId}`)
      .setLabel('Limit')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('👥'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_rename|${channel.id}|${ownerId}`)
      .setLabel('Rename')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('✏️'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_bitrate|${channel.id}|${ownerId}`)
      .setLabel(`${bitrateKbps}kbps`)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🎚️')
  );

  // Row 3: Manajemen Member & Utilitas (5 tombol)
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vc_btn_permit|${channel.id}|${ownerId}`)
      .setLabel('Izinkan')
      .setStyle(ButtonStyle.Success)
      .setEmoji('✅'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_kick|${channel.id}|${ownerId}`)
      .setLabel('Kick')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🚫'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_transfer|${channel.id}|${ownerId}`)
      .setLabel('Transfer')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_invite|${channel.id}|${ownerId}`)
      .setLabel('Undang')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🔗'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_save_pref|${channel.id}|${ownerId}`)
      .setLabel('Simpan Template')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('💾')
  );

  // Row 4: Klaim & Tutup Room
  const row3 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vc_btn_claim|${channel.id}|${ownerId}`)
      .setLabel('Klaim Room')
      .setStyle(ownerInRoom ? ButtonStyle.Secondary : ButtonStyle.Success)
      .setEmoji('👑'),
    new ButtonBuilder()
      .setCustomId(`vc_btn_delete|${channel.id}|${ownerId}`)
      .setLabel('Tutup Room')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🗑️')
  );

  return {
    embeds: [embed],
    components: [rowPreset, row1, row2, row3],
  };
}

/**
 * Alias Payload Panel Kontrol (digunakan oleh tombol-tombol lama & Ephemeral)
 */
function buildVoiceControlPayload(channel, ownerId) {
  return buildVoicePublicBanner(channel, ownerId);
}

async function renderVoicePublicBanner(channel, ownerId) {
  return buildVoicePublicBanner(channel, ownerId);
}

async function renderVoiceControlPayload(channel, ownerId) {
  return buildVoiceControlPayload(channel, ownerId);
}

/**
 * Memperbarui tampilan Control Deck di chat voice channel
 */
async function updateVoiceControlBanner(channel, ownerId, bannerMessageId) {
  if (!channel) return;
  try {
    const payload = buildVoicePublicBanner(channel, ownerId);

    if (bannerMessageId) {
      const msg = await channel.messages.fetch(bannerMessageId).catch(() => null);
      if (msg) {
        return await msg.edit(payload).catch(() => {});
      }
    }

    const messages = await channel.messages.fetch({ limit: 10 }).catch(() => null);
    if (messages) {
      const bannerMsg = messages.find(
        (m) =>
          m.author.id === channel.client.user.id &&
          m.embeds.length > 0 &&
          (m.embeds[0].title?.includes('Control Deck') || m.embeds[0].title?.includes('Voice Room Pribadi'))
      );
      if (bannerMsg) {
        return await bannerMsg.edit(payload).catch(() => {});
      }
    }
  } catch (err) {
    console.error('[UPDATE VOICE BANNER ERROR]', err);
  }
}

async function syncOwnerDmPanel() {
  // Dinonaktifkan pada Temp Voice 2.0 agar tidak spam DM member;
  // seluruh kontrol kini langsung tersedia di Control Deck dalam Voice Chat.
  return null;
}

async function deleteOldOwnerDmPanel(client, oldOwnerId, oldDmMessageId) {
  if (!client || !oldOwnerId || !oldDmMessageId) return;
  try {
    const oldUser = await client.users.fetch(oldOwnerId).catch(() => null);
    if (!oldUser) return;

    const dmChannel = await oldUser.createDM();
    const oldMsg = await dmChannel.messages.fetch(oldDmMessageId).catch(() => null);
    if (oldMsg) {
      await oldMsg.delete().catch(() => {});
    }
  } catch (_) {}
}

module.exports = {
  VOICE_PRESETS,
  buildVoicePublicBanner,
  buildVoiceControlPayload,
  renderVoicePublicBanner,
  renderVoiceControlPayload,
  updateVoiceControlBanner,
  syncOwnerDmPanel,
  deleteOldOwnerDmPanel,
};
