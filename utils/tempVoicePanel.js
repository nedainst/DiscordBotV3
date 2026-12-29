const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  PermissionFlagsBits,
  OverwriteType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');

const VOICE_PRESETS = [
  { value: 'duo', label: 'Duo (2 Orang)', desc: 'Atur batas room maksimal 2 orang' },
  { value: 'trio', label: 'Trio (3 Orang)', desc: 'Atur batas room maksimal 3 orang' },
  { value: 'squad', label: 'Squad (4 Orang)', desc: 'Atur batas room maksimal 4 orang' },
  { value: 'five', label: '5-Stack / Mabar (5 Orang)', desc: 'Atur batas room maksimal 5 orang' },
  { value: 'unlimited', label: 'Bebas (Tanpa Batas)', desc: 'Hapus batas anggota & buka kunci room' },
  { value: 'private', label: 'Mode Privat (Kunci + Sembunyi)', desc: 'Kunci dan sembunyikan room dari publik' },
  { value: 'public', label: 'Mode Publik (Buka + Tampilkan)', desc: 'Buka kunci dan tampilkan room ke publik' },
];

/**
 * Membangun Control Deck Interaktif Minimalis untuk Temp Voice Room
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
  const currentMembersCount = humanMembers ? humanMembers.size : 0;
  const limitText = userLimit === 0 ? `${currentMembersCount} / ∞` : `${currentMembersCount} / ${userLimit}`;
  const bitrateKbps = Math.round((channel.bitrate || 64000) / 1000);
  const ownerInRoom = channel.members ? channel.members.has(ownerId) : true;

  // Hitung user yang diizinkan / diblokir khusus di room ini
  let permittedCount = 0;
  let blockedCount = 0;
  if (channel.permissionOverwrites?.cache) {
    for (const ow of channel.permissionOverwrites.cache.values()) {
      if (ow.type !== OverwriteType.Member) continue;
      if (ow.id === ownerId || ow.id === guild.members.me?.id) continue;
      if (ow.deny.has(PermissionFlagsBits.Connect)) blockedCount++;
      else if (ow.allow.has(PermissionFlagsBits.Connect)) permittedCount++;
    }
  }

  const memberMentions =
    humanMembers && humanMembers.size > 0
      ? Array.from(humanMembers.values())
          .slice(0, 10)
          .map((m) => `<@${m.id}>`)
          .join(', ') + (humanMembers.size > 10 ? ` *(+${humanMembers.size - 10} lainnya)*` : '')
      : '*Belum ada peserta*';

  const serverConfig = getServerConfig(guild.id);
  const normalColor = serverConfig.voicePanelColor || '#2B2D31';
  const panelColor = isLocked ? '#ED4245' : normalColor;
  const panelTitle = serverConfig.voicePanelTitle || `Control Deck • ${channel.name}`;
  const panelDesc =
    serverConfig.voicePanelDesc ||
    'Kendalikan akses, kapasitas, dan audio voice room Anda melalui tombol di bawah.';

  const ownerLine = ownerInRoom
    ? `<@${ownerId}>`
    : `<@${ownerId}> *(Keluar — klik **Klaim Room**)*`;

  const embed = new EmbedBuilder()
    .setColor(panelColor)
    .setAuthor({
      name: `${guild.name} • Temp Voice`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(panelTitle)
    .setDescription(panelDesc)
    .addFields(
      {
        name: 'Status Room',
        value:
          `**Pemilik:** ${ownerLine}\n` +
          `**Akses:** \`${isLocked ? 'Terkunci' : 'Terbuka'}\`  •  **Visibilitas:** \`${isHidden ? 'Tersembunyi' : 'Publik'}\``,
        inline: true,
      },
      {
        name: 'Kapasitas & Audio',
        value:
          `**Peserta:** \`${limitText}\`  •  **Bitrate:** \`${bitrateKbps} kbps\`\n` +
          `**Izin Khusus:** \`${permittedCount} diizinkan\`  •  \`${blockedCount} diblokir\``,
        inline: true,
      },
      {
        name: `Peserta Aktif (${currentMembersCount})`,
        value: memberMentions,
        inline: false,
      }
    )
    .setFooter({
      text: serverConfig.voicePanelFooter || 'Temp Voice • Room otomatis terhapus saat seluruh peserta keluar.',
    });

  // Row 1: Preset Cepat 1-Klik
  const rowPreset = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`vc_sel_preset|${channel.id}|${ownerId}`)
      .setPlaceholder('Preset cepat 1-klik (Duo, Squad, Privat, Publik)...')
      .addOptions(
        VOICE_PRESETS.map((p) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(p.label)
            .setValue(p.value)
            .setDescription(p.desc)
        )
      )
  );

  // Row 2: Kontrol Room Utama
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vc_btn_lock|${channel.id}|${ownerId}`)
      .setLabel(isLocked ? 'Buka Kunci' : 'Kunci')
      .setStyle(isLocked ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`vc_btn_hide|${channel.id}|${ownerId}`)
      .setLabel(isHidden ? 'Tampilkan' : 'Sembunyikan')
      .setStyle(isHidden ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`vc_btn_limit|${channel.id}|${ownerId}`)
      .setLabel('Limit')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`vc_btn_rename|${channel.id}|${ownerId}`)
      .setLabel('Ubah Nama')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`vc_btn_bitrate|${channel.id}|${ownerId}`)
      .setLabel(`${bitrateKbps} kbps`)
      .setStyle(ButtonStyle.Secondary)
  );

  // Row 3: Manajemen Member & Template
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vc_btn_permit|${channel.id}|${ownerId}`)
      .setLabel('Izinkan')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`vc_btn_kick|${channel.id}|${ownerId}`)
      .setLabel('Kick / Blokir')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`vc_btn_transfer|${channel.id}|${ownerId}`)
      .setLabel('Transfer')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`vc_btn_invite|${channel.id}|${ownerId}`)
      .setLabel('Undang')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`vc_btn_save_pref|${channel.id}|${ownerId}`)
      .setLabel('Simpan Template')
      .setStyle(ButtonStyle.Secondary)
  );

  // Row 4: Utilitas & Kontrol Akhir
  const row3 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`vc_btn_claim|${channel.id}|${ownerId}`)
      .setLabel('Klaim Room')
      .setStyle(ownerInRoom ? ButtonStyle.Secondary : ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`vc_btn_unblock_all|${channel.id}|${ownerId}`)
      .setLabel(`Buka Blokir (${blockedCount})`)
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(blockedCount === 0),
    new ButtonBuilder()
      .setCustomId(`vc_btn_delete|${channel.id}|${ownerId}`)
      .setLabel('Tutup Room')
      .setStyle(ButtonStyle.Danger)
  );

  return {
    embeds: [embed],
    components: [rowPreset, row1, row2, row3],
  };
}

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
 * Memperbarui Control Deck di chat voice channel (mendukung custom title via deteksi customId)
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

    const messages = await channel.messages.fetch({ limit: 15 }).catch(() => null);
    if (messages) {
      const bannerMsg = messages.find(
        (m) =>
          m.author.id === channel.client.user.id &&
          m.components?.some((row) =>
            row.components?.some((c) => typeof c.customId === 'string' && c.customId.startsWith('vc_btn_'))
          )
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
  return null;
}

async function deleteOldOwnerDmPanel(client, oldOwnerId, oldDmMessageId) {
  if (!client || !oldOwnerId || !oldDmMessageId) return;
  try {
    const oldUser = await client.users.fetch(oldOwnerId).catch(() => null);
    if (!oldUser) return;
    const dmChannel = await oldUser.createDM();
    const oldMsg = await dmChannel.messages.fetch(oldDmMessageId).catch(() => null);
    if (oldMsg) await oldMsg.delete().catch(() => {});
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
