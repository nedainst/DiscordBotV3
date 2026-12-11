const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  UserFlagsBitField,
} = require('discord.js');
const { getWarnings } = require('../config/database.js');
const config = require('../config.json');

const BADGE_MAP = {
  Staff: '👨‍💼 Discord Staff',
  Partner: '🤝 Partnered Server Owner',
  Hypesquad: '🏠 HypeSquad Events',
  BugHunterLevel1: '🐛 Bug Hunter Tier 1',
  BugHunterLevel2: '🪲 Bug Hunter Tier 2',
  HypeSquadOnlineHouse1: '⚔️ HypeSquad Bravery',
  HypeSquadOnlineHouse2: '🛡️ HypeSquad Brilliance',
  HypeSquadOnlineHouse3: '🔮 HypeSquad Balance',
  PremiumEarlySupporter: '👑 Early Supporter',
  TeamPseudoUser: '👥 Tim Discord',
  VerifiedBot: '🤖 Verified Bot',
  VerifiedDeveloper: '💻 Verified Bot Developer',
  CertifiedModerator: '👮 Certified Moderator',
  BotHTTPInteractions: '⚡ HTTP Interactions Bot',
  ActiveDeveloper: '🛠️ Active Developer',
};

/**
 * Membangun payload interaktif untuk User Info dengan data komprehensif,
 * visual badge, status server, izin penting, dan tombol navigasi aset.
 */
async function buildUserInfoPayload(guild, targetUser, requestedBy) {
  // Fetch user dengan force: true untuk mendapatkan banner dan accent color
  let fullUser = targetUser;
  try {
    fullUser = await targetUser.client.users.fetch(targetUser.id, { force: true });
  } catch (_) {
    fullUser = targetUser;
  }

  // Fetch target member jika ada di server ini
  let member = null;
  if (guild) {
    member = await guild.members.fetch(targetUser.id).catch(() => null);
  }

  // 1. Ekstraksi Badges & Lencana Pengguna
  const badges = [];
  try {
    const flags = fullUser.flags ? fullUser.flags.toArray() : [];
    for (const flag of flags) {
      if (BADGE_MAP[flag]) badges.push(BADGE_MAP[flag]);
    }
  } catch (_) {}

  if (fullUser.bot) badges.push('🤖 Bot Resmi');
  if (fullUser.system) badges.push('⚙️ Akun Sistem Discord');
  if (member?.premiumSince) {
    badges.push(`🚀 Server Booster (<t:${Math.floor(member.premiumSinceTimestamp / 1000)}:R>)`);
  }

  // 2. Timeline Akun & Keanggotaan
  const createdSec = Math.floor(fullUser.createdTimestamp / 1000);
  const joinedSec = member?.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : null;

  // 3. Urutan Bergabung (Join Rank Position)
  let joinRankText = null;
  if (member && guild) {
    const membersWithJoin = Array.from(guild.members.cache.values())
      .filter((m) => m.joinedTimestamp)
      .sort((a, b) => a.joinedTimestamp - b.joinedTimestamp);
    const index = membersWithJoin.findIndex((m) => m.id === member.id);
    if (index !== -1) {
      joinRankText = `#${index + 1} dari ${guild.memberCount.toLocaleString('id-ID')} anggota`;
    }
  }

  // 4. Role Server & Warna Profil
  let rolesDisplay = '*Bukan anggota server ini*';
  let highestRole = null;
  if (member) {
    const roles = member.roles.cache
      .filter((r) => r.id !== guild.id)
      .sort((a, b) => b.position - a.position);

    highestRole = member.roles.highest && member.roles.highest.id !== guild.id
      ? member.roles.highest
      : null;

    if (roles.size > 0) {
      if (roles.size <= 15) {
        rolesDisplay = roles.map((r) => r.toString()).join(' ');
      } else {
        const topSlice = roles.first(12).map((r) => r.toString()).join(' ');
        rolesDisplay = `${topSlice} *(+${roles.size - 12} role lainnya)*`;
      }
    } else {
      rolesDisplay = '*Tidak memiliki role khusus*';
    }
  }

  // 5. Izin Utama & Moderasi
  const keyPerms = [];
  let timeoutText = null;
  if (member) {
    if (member.permissions.has('Administrator')) {
      keyPerms.push('👑 Administrator');
    } else {
      if (member.permissions.has('ManageGuild')) keyPerms.push('⚙️ Kelola Server');
      if (member.permissions.has('ManageRoles')) keyPerms.push('🔑 Kelola Role');
      if (member.permissions.has('ManageChannels')) keyPerms.push('📁 Kelola Saluran');
      if (member.permissions.has('BanMembers')) keyPerms.push('🔨 Ban Anggota');
      if (member.permissions.has('KickMembers')) keyPerms.push('👢 Kick Anggota');
      if (member.permissions.has('ModerateMembers')) keyPerms.push('⏳ Timeout');
      if (member.permissions.has('ManageMessages')) keyPerms.push('💬 Kelola Pesan');
      if (member.permissions.has('MentionEveryone')) keyPerms.push('📢 Mention Everyone');
    }

    if (member.isCommunicationDisabled()) {
      const endSec = Math.floor(member.communicationDisabledUntilTimestamp / 1000);
      timeoutText = `⏳ Dibatasi (Timeout) sampai <t:${endSec}:R>`;
    }
  }

  // 6. Riwayat Peringatan (Warns)
  const warnings = guild ? (getWarnings(guild.id, fullUser.id) || []) : [];
  const warnText = warnings.length > 0
    ? `🔴 Memiliki **${warnings.length}** peringatan`
    : '🟢 Bersih (0 Pelanggaran)';

  // 7. Status Voice Channel
  let voiceText = null;
  if (member?.voice?.channel) {
    const vChan = member.voice.channel;
    const isMute = member.voice.mute ? 'Mute' : 'Unmute';
    const isDeaf = member.voice.deaf ? 'Deafen' : 'Undeaf';
    voiceText = `🔊 Terhubung ke ${vChan} (${isMute} • ${isDeaf})`;
  }

  // 8. Warna Sisi Embed
  const embedColor = member?.displayHexColor && member.displayHexColor !== '#000000'
    ? member.displayHexColor
    : fullUser.accentColor || config.colors.primary || '#5865F2';

  // 9. Merakit Embed
  const embed = new EmbedBuilder()
    .setColor(embedColor)
    .setAuthor({
      name: `${fullUser.username} (${fullUser.id})`,
      iconURL: fullUser.displayAvatarURL({ dynamic: true }),
    })
    .setTitle(`👤 Informasi Pengguna: ${member?.displayName || fullUser.globalName || fullUser.username}`)
    .setThumbnail(member?.displayAvatarURL({ dynamic: true, size: 512 }) || fullUser.displayAvatarURL({ dynamic: true, size: 512 }))
    .setDescription(
      `**Tag Akun:** \`@${fullUser.username}\` ${fullUser.discriminator && fullUser.discriminator !== '0' ? `#${fullUser.discriminator}` : ''}\n` +
      `**Nama Tampilan:** ${fullUser.globalName ? `\`${fullUser.globalName}\`` : '-'}\n` +
      `**Nama Panggilan Server:** ${member?.nickname ? `\`${member.nickname}\`` : '-'}\n` +
      `**Lencana & Tipe:** ${badges.length > 0 ? badges.join(' • ') : '👤 Pengguna Reguler'}`
    )
    .addFields(
      {
        name: '📅 Pembuatan Akun',
        value: `<t:${createdSec}:F>\n*(<t:${createdSec}:R>)*`,
        inline: true,
      },
      {
        name: '📥 Bergabung Server',
        value: joinedSec
          ? `<t:${joinedSec}:F>\n*(<t:${joinedSec}:R>)*`
          : '*Bukan anggota server*',
        inline: true,
      },
      {
        name: '🏅 Posisi Bergabung',
        value: joinRankText ? `\`${joinRankText}\`` : '`-`',
        inline: true,
      }
    );

  if (member) {
    embed.addFields(
      {
        name: `🎭 Peran Server (${member.roles.cache.filter((r) => r.id !== guild.id).size})`,
        value: rolesDisplay,
        inline: false,
      },
      {
        name: '🛡️ Hak Akses Utama',
        value: keyPerms.length > 0 ? keyPerms.join(' • ') : 'Anggota Standar',
        inline: true,
      },
      {
        name: '⚠️ Riwayat Moderasi',
        value: timeoutText ? `${warnText}\n${timeoutText}` : warnText,
        inline: true,
      }
    );

    if (highestRole) {
      embed.addFields({
        name: '👑 Role Tertinggi',
        value: `${highestRole} (\`${highestRole.hexColor}\`)`,
        inline: true,
      });
    }

    if (voiceText) {
      embed.addFields({
        name: '🎙️ Status Obrolan Suara',
        value: voiceText,
        inline: false,
      });
    }
  }

  // Tampilkan Banner jika ada
  const bannerUrl = fullUser.bannerURL({ dynamic: true, size: 1024 });
  if (bannerUrl) {
    embed.setImage(bannerUrl);
  }

  embed.setFooter({
    text: `Diminta oleh ${requestedBy.tag || requestedBy.username} • ID: ${fullUser.id}`,
    iconURL: requestedBy.displayAvatarURL({ dynamic: true }),
  }).setTimestamp();

  // 10. Tombol Aksi & Aset
  const row = new ActionRowBuilder();

  // Tombol Avatar Global
  row.addComponents(
    new ButtonBuilder()
      .setLabel('Avatar Global')
      .setStyle(ButtonStyle.Link)
      .setURL(fullUser.displayAvatarURL({ dynamic: true, size: 1024 }))
      .setEmoji('🖼️')
  );

  // Tombol Avatar Server (jika beda)
  if (member?.avatar) {
    row.addComponents(
      new ButtonBuilder()
        .setLabel('Avatar Server')
        .setStyle(ButtonStyle.Link)
        .setURL(member.displayAvatarURL({ dynamic: true, size: 1024 }))
        .setEmoji('🎭')
    );
  }

  // Tombol Banner (jika punya)
  if (bannerUrl) {
    row.addComponents(
      new ButtonBuilder()
        .setLabel('Banner Profil')
        .setStyle(ButtonStyle.Link)
        .setURL(bannerUrl)
        .setEmoji('🎨')
    );
  }

  // Tombol Refresh Interaktif
  row.addComponents(
    new ButtonBuilder()
      .setCustomId(`userinfo_refresh|${fullUser.id}`)
      .setLabel('Segarkan Data')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄')
  );

  return {
    embeds: [embed],
    components: [row],
  };
}

module.exports = {
  buildUserInfoPayload,
};
