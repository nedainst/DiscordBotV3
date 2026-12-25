const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
} = require('discord.js');
const config = require('../config.json');

const VERIFICATION_LEVELS = {
  0: '🟢 Bebas (Tanpa Batasan)',
  1: '🟡 Rendah (Email Terverifikasi)',
  2: '🟠 Sedang (Terdaftar di Discord > 5 Menit)',
  3: '🔴 Tinggi (Anggota Server > 10 Menit)',
  4: '🔒 Tertinggi (Nomor HP Terverifikasi)',
};

const EXPLICIT_FILTER = {
  0: 'Nonaktif',
  1: 'Pindai Media Member Tanpa Role',
  2: 'Pindai Seluruh Pesan Member',
};

const FEATURE_NAMES = {
  COMMUNITY: '🌐 Komunitas',
  PARTNERED: '🤝 Mitra Partner',
  VERIFIED: '✅ Terverifikasi',
  DISCOVERABLE: '🔍 Eksplorasi Publik',
  VANITY_URL: '🔗 URL Khusus',
  BANNER: '🖼️ Banner Server',
  ANIMATED_ICON: '✨ Ikon Animasi',
  INVITE_SPLASH: '🎨 Layar Undangan',
  AUTO_MODERATION: '🤖 AutoMod',
  ROLE_ICONS: '🏷️ Ikon Role',
  WELCOME_SCREEN_ENABLED: '👋 Layar Sambutan',
  SOUNDBOARD: '🎵 Soundboard',
  MONETIZATION_ENABLED: '💎 Monetisasi',
};

function createProgressBar(current, max, size = 10) {
  const ratio = Math.min(Math.max(current / max, 0), 1);
  const filled = Math.round(ratio * size);
  const empty = size - filled;
  const bar = '█'.repeat(filled) + '░'.repeat(empty);
  const percent = Math.round(ratio * 100);
  return `\`[${bar}]\` **${percent}%**`;
}

/**
 * Membangun payload interaktif untuk Server Info dengan metrik statistik,
 * saluran, peran, keamanan, boost, dan tombol navigasi aset server.
 */
async function buildServerInfoPayload(guild, requestedBy) {
  // Ambil pemilik server
  let owner = null;
  try {
    owner = await guild.fetchOwner();
  } catch (_) {
    owner = null;
  }

  // Hitung anggota manusia vs bot
  const totalMembers = guild.memberCount || 0;
  const botCount = guild.members.cache.filter((m) => m.user.bot).size;
  const humanCount = Math.max(totalMembers - botCount, 0);

  // Breakdown Saluran
  const channels = guild.channels.cache;
  const textCount = channels.filter((c) => c.type === ChannelType.GuildText).size;
  const voiceCount = channels.filter((c) => c.type === ChannelType.GuildVoice).size;
  const newsCount = channels.filter((c) => c.type === ChannelType.GuildAnnouncement).size;
  const stageCount = channels.filter((c) => c.type === ChannelType.GuildStageVoice).size;
  const forumCount = channels.filter((c) => c.type === ChannelType.GuildForum).size;
  const categoryCount = channels.filter((c) => c.type === ChannelType.GuildCategory).size;

  // Breakdown Emoji & Stiker
  const emojis = guild.emojis.cache;
  const staticEmojis = emojis.filter((e) => !e.animated).size;
  const animatedEmojis = emojis.filter((e) => e.animated).size;
  const stickersCount = guild.stickers.cache.size;

  // Breakdown Role
  const roles = guild.roles.cache.filter((r) => r.id !== guild.id);
  const highestRole = guild.roles.highest && guild.roles.highest.id !== guild.id
    ? guild.roles.highest
    : null;

  // Boost Metrics
  const boostCount = guild.premiumSubscriptionCount || 0;
  const boostTier = guild.premiumTier || 0;
  const nextTierBoosts = boostTier === 0 ? 2 : boostTier === 1 ? 7 : boostTier === 2 ? 14 : 14;
  const boostProgress = boostTier >= 3
    ? '`[██████████]` **Maksimal (Level 3)**'
    : createProgressBar(boostCount, nextTierBoosts, 8);

  // Fitur Server
  const features = (guild.features || [])
    .map((f) => FEATURE_NAMES[f] || null)
    .filter(Boolean);

  const createdSec = Math.floor(guild.createdTimestamp / 1000);
  const iconUrl = guild.iconURL({ dynamic: true, size: 512 });
  const bannerUrl = guild.bannerURL({ size: 1024 });
  const splashUrl = guild.splashURL({ size: 1024 });

  const embed = new EmbedBuilder()
    .setColor(config.colors.primary || '#5865F2')
    .setAuthor({
      name: `${guild.name}`,
      iconURL: iconUrl || undefined,
    })
    .setTitle(`🏰 Informasi Server: ${guild.name}`)
    .setThumbnail(iconUrl || null)
    .setDescription(
      (guild.description ? `*${guild.description}*\n\n` : '') +
      `👑 **Pemilik:** ${owner ? `${owner} (\`${owner.user?.tag || owner.id}\`)` : 'Tidak diketahui'}\n` +
      `🆔 **ID Server:** \`${guild.id}\`\n` +
      `📅 **Dibuat Pada:** <t:${createdSec}:F> (<t:${createdSec}:R>)\n` +
      `🔗 **URL Kustom:** ${guild.vanityURLCode ? `\`discord.gg/${guild.vanityURLCode}\`` : '*-*'}`
    )
    .addFields(
      {
        name: `👥 Populasi (${totalMembers.toLocaleString('id-ID')})`,
        value:
          `• 👤 Pengguna Asli: **${humanCount.toLocaleString('id-ID')}**\n` +
          `• 🤖 Akun Bot: **${botCount.toLocaleString('id-ID')}**\n` +
          `• 🚀 Server Booster: **${guild.members.cache.filter((m) => m.premiumSince).size}**`,
        inline: true,
      },
      {
        name: `💬 Saluran (${channels.size})`,
        value:
          `• 📝 Teks: **${textCount}** | 🔊 Suara: **${voiceCount}**\n` +
          `• 📢 Berita: **${newsCount}** | 🎭 Stage: **${stageCount}**\n` +
          `• 💡 Forum: **${forumCount}** | 📁 Kategori: **${categoryCount}**`,
        inline: true,
      },
      {
        name: `🎭 Peran & Aset (${roles.size} Role)`,
        value:
          `• 👑 Role Tertinggi: ${highestRole || '*-*'}\n` +
          `• ✨ Emoji: **${emojis.size}** *(🖼️ ${staticEmojis} • 🎞️ ${animatedEmojis})*\n` +
          `• 🏷️ Stiker Server: **${stickersCount}** stiker`,
        inline: true,
      },
      {
        name: `🚀 Status Nitro Boost (Level ${boostTier})`,
        value:
          `• **${boostCount}** Langganan Boost aktif\n` +
          `• Progres: ${boostProgress}`,
        inline: true,
      },
      {
        name: '🛡️ Keamanan & Moderasi',
        value:
          `• **Verifikasi:** ${VERIFICATION_LEVELS[guild.verificationLevel] || guild.verificationLevel}\n` +
          `• **Filter Konten:** ${EXPLICIT_FILTER[guild.explicitContentFilter] || 'Bawaan'}\n` +
          `• **2FA Moderator:** ${guild.mfaLevel === 1 ? '🔒 Wajib Aktif' : '🔓 Tidak Wajib'}`,
        inline: true,
      },
      {
        name: `🌟 Fitur Unggulan Server (${features.length})`,
        value: features.length > 0 ? features.join(' • ') : 'Standar Server Discord',
        inline: false,
      }
    );

  // Jika ada banner atau splash, jadikan image utama embed
  if (bannerUrl) {
    embed.setImage(bannerUrl);
  } else if (splashUrl) {
    embed.setImage(splashUrl);
  }

  embed.setFooter({
    text: `Diminta oleh ${requestedBy.tag || requestedBy.username} • Dikelola oleh Silhouette Bot`,
    iconURL: requestedBy.displayAvatarURL({ dynamic: true }),
  }).setTimestamp();

  // Action Row Tombol
  const row = new ActionRowBuilder();

  if (iconUrl) {
    row.addComponents(
      new ButtonBuilder()
        .setLabel('Ikon Server')
        .setStyle(ButtonStyle.Link)
        .setURL(iconUrl)
        .setEmoji('🖼️')
    );
  }

  if (bannerUrl) {
    row.addComponents(
      new ButtonBuilder()
        .setLabel('Banner Server')
        .setStyle(ButtonStyle.Link)
        .setURL(bannerUrl)
        .setEmoji('🎨')
    );
  }

  if (splashUrl) {
    row.addComponents(
      new ButtonBuilder()
        .setLabel('Layar Sambutan')
        .setStyle(ButtonStyle.Link)
        .setURL(splashUrl)
        .setEmoji('🌟')
    );
  }

  row.addComponents(
    new ButtonBuilder()
      .setCustomId('serverinfo_refresh')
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
  buildServerInfoPayload,
};
