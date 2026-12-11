const fs = require('fs');
const path = require('path');
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const { resolveDirectMediaUrl } = require('./mediaResolver.js');
const { generateWelcomeCard } = require('./welcomeCard.js');
const { messageRenderer } = require('./messages/messageRenderer.js');
const config = require('../config.json');

/**
 * Format string template dengan placeholder dinamis
 * @param {string} template
 * @param {import('discord.js').GuildMember} member
 * @param {import('discord.js').Guild} guild
 */
function formatGreetingText(template, member, guild) {
  if (!template || typeof template !== 'string') return '';

  const userMention = member?.id ? `<@${member.id}>` : (member?.user?.username || 'Pengguna');
  const username = member?.user?.username || member?.displayName || 'Pengguna';
  const tag = member?.user?.tag || username;
  const userId = member?.id || '0';
  const serverName = guild?.name || 'Server';
  const memberCount = guild?.memberCount ? String(guild.memberCount) : '1';

  const createdTime = member?.user?.createdTimestamp
    ? Math.floor(member.user.createdTimestamp / 1000)
    : Math.floor(Date.now() / 1000);

  const joinedTime = member?.joinedTimestamp
    ? Math.floor(member.joinedTimestamp / 1000)
    : Math.floor(Date.now() / 1000);

  return template
    .replace(/{user}/g, userMention)
    .replace(/{username}/g, username)
    .replace(/{tag}/g, tag)
    .replace(/{id}/g, userId)
    .replace(/{server}/g, serverName)
    .replace(/{memberCount}/g, memberCount)
    .replace(/{createdTimestamp}/g, `<t:${createdTime}:R>`)
    .replace(/{joinedTimestamp}/g, `<t:${joinedTime}:R>`);
}

const SafeLRUCache = require('./safeLRUCache.js');

// In-Memory Cache untuk URL media yang sudah di-resolve: Bounded LRU (maks 250 entri, TTL 60 menit)
const resolvedUrlCache = new SafeLRUCache({ maxSize: 250, ttlMs: 60 * 60 * 1000 });

/**
 * Mendapatkan lampiran AttachmentBuilder yang tajam & jernih tanpa blur
 * @param {string} mediaUrl
 * @param {string} filenamePrefix
 */
async function resolveMediaAttachment(mediaUrl, filenamePrefix = 'greeting_banner') {
  if (!mediaUrl || typeof mediaUrl !== 'string') return null;
  const clean = mediaUrl.trim();
  if (!clean) return null;

  // 1. Jika berupa file lokal di disk server
  if (fs.existsSync(clean)) {
    const ext = path.extname(clean).replace('.', '') || 'png';
    const filename = `${filenamePrefix}.${ext}`;
    return {
      attachment: new AttachmentBuilder(clean, { name: filename }),
      filename,
      directUrl: null,
      isGif: ext.toLowerCase() === 'gif',
    };
  }

  // 2. Tentukan direct URL media
  let directUrl = null;

  // Jika URL ini adalah file CDN langsung (BUKAN halaman web tenor.com)
  const isDirectCdn =
    /^https?:\/\/.*(media[0-9]*\.tenor\.com|c\.tenor\.com|i\.giphy\.com|i\.imgur\.com|cdn\.discordapp\.com)(\/.*)?$/i.test(clean) ||
    (!clean.includes('tenor.com') && /\.(gif|png|jpe?g|webp)(\?.*)?$/i.test(clean));

  if (isDirectCdn) {
    directUrl = clean;
  } else {
    // Cek cache dulu
    const cached = resolvedUrlCache.get(clean);
    if (cached && Date.now() < cached.expiresAt) {
      directUrl = cached.directUrl;
    } else {
      // Resolve link Tenor (tenor.com/xxx, tenor.com/view/xxx) atau kata kunci
      directUrl = await resolveDirectMediaUrl(clean);
      if (directUrl) {
        resolvedUrlCache.set(clean, {
          directUrl,
          expiresAt: Date.now() + 60 * 60 * 1000,
        });
      }
    }
  }

  if (!directUrl) return null;

  // 3. Buat AttachmentBuilder dari directUrl agar Discord CDN meng-host langsung (Anti-Blur & Anti 0x0)
  const isGif = directUrl.toLowerCase().includes('.gif') || directUrl.includes('tenor.com');
  const ext = isGif ? 'gif' : directUrl.includes('.png') ? 'png' : 'jpg';
  const filename = `${filenamePrefix}.${ext}`;

  return {
    attachment: new AttachmentBuilder(directUrl, { name: filename }),
    filename,
    directUrl,
    isGif,
  };
}

/**
 * Bangun payload pesan sambutan (Welcome atau Leave)
 * @param {Object} options
 * @param {'welcome'|'leave'} options.type
 * @param {import('discord.js').GuildMember|Object} options.member
 * @param {import('discord.js').Guild} options.guild
 * @param {boolean} [options.isTest=false]
 */
async function buildGreetingPayload({ type, member, guild, isTest = false }) {
  const serverConfig = getServerConfig(guild.id);
  const isWelcome = type === 'welcome';

  const mode = isWelcome ? (serverConfig.welcomeMode || 'embed') : (serverConfig.leaveMode || 'embed');
  const rawOuterMsg = isWelcome ? serverConfig.welcomeMessage : serverConfig.leaveMessage;
  const rawTitle = isWelcome ? serverConfig.welcomeTitle : serverConfig.leaveTitle;
  const rawDesc = isWelcome ? serverConfig.welcomeDescription : serverConfig.leaveDescription;
  const rawColor = isWelcome ? (serverConfig.welcomeColor || '#5865F2') : (serverConfig.leaveColor || '#F43F5E');
  const mediaInput = isWelcome ? serverConfig.welcomeMediaUrl : serverConfig.leaveMediaUrl;
  const thumbMode = isWelcome ? (serverConfig.welcomeThumbnail || 'member_avatar') : (serverConfig.leaveThumbnail || 'member_avatar');
  const rawFooter = isWelcome ? (serverConfig.welcomeFooter || '{server} • Selamat Datang!') : (serverConfig.leaveFooter || '{server} • Sampai Jumpa!');

  let content = formatGreetingText(rawOuterMsg, member, guild);
  const files = [];
  const embeds = [];

  let shouldGenerateEmbed = mode === 'embed' || mode === 'both';

  // Integrasi Universal Message Studio jika server memiliki template kustom
  const tplKey = isWelcome ? 'WELCOME_JOIN' : 'LEAVE_PART';
  if (guild?.id) {
    try {
      const customTpl = await messageRenderer.getEffectiveTemplate(guild.id, tplKey);
      if (customTpl?.isCustom && customTpl.enabled) {
        const rendered = await messageRenderer.render(guild.id, tplKey, { member, guild });
        if (rendered.content) content = rendered.content;
        if (rendered.embeds?.length > 0 && shouldGenerateEmbed) {
          embeds.push(...rendered.embeds);
          shouldGenerateEmbed = false; // Sudah di-handle oleh template kustom
        }
      }
    } catch (_) {}
  }

  // 1. Jika mode menyertakan Kartu Canvas Skia
  if (mode === 'card' || mode === 'both') {
    try {
      const avatarUrl = member.user?.displayAvatarURL
        ? member.user.displayAvatarURL({ extension: 'png', size: 256, forceStatic: true })
        : (member.displayAvatarURL ? member.displayAvatarURL({ extension: 'png', size: 256, forceStatic: true }) : '');

      const cardAttachment = await generateWelcomeCard({
        type: isWelcome ? 'welcome' : 'leave',
        username: member.user?.username || member.displayName || 'Pengguna',
        avatarUrl,
        serverName: guild.name,
        memberCount: guild.memberCount,
        title: rawTitle || (isWelcome ? 'SELAMAT DATANG!' : 'SAMPAI JUMPA!'),
        subtitle: isWelcome ? (serverConfig.welcomeSubtitle || '') : (serverConfig.leaveSubtitle || ''),
        layout: isWelcome ? (serverConfig.welcomeLayout || 'modern_left') : (serverConfig.leaveLayout || 'modern_left'),
        fontPreset: isWelcome ? (serverConfig.welcomeFont || 'modern') : (serverConfig.leaveFont || 'modern'),
        bgPreset: isWelcome ? (serverConfig.welcomeBgPreset || 'galaxy') : (serverConfig.leaveBgPreset || 'midnight'),
        customBgUrl: isWelcome ? (serverConfig.welcomeCustomBg || null) : (serverConfig.leaveCustomBg || null),
        accentColor: rawColor,
      });

      if (cardAttachment) {
        files.push(cardAttachment);
      } else if (mode === 'card') {
        // Fallback otomatis ke Embed jika modul Canvas tidak tersedia
        shouldGenerateEmbed = true;
      }
    } catch (err) {
      console.error('[GREETING CANVAS CARD ERROR]', err);
      if (mode === 'card') shouldGenerateEmbed = true;
    }
  }

  // 2. Jika mode menyertakan Discord Embed Modern
  if (shouldGenerateEmbed) {
    let embedColor = rawColor;
    if (embedColor && !embedColor.startsWith('#')) embedColor = '#' + embedColor;
    if (!/^#[0-9A-Fa-f]{6}$/.test(embedColor)) {
      embedColor = isWelcome ? '#5865F2' : '#F43F5E';
    }

    const embed = new EmbedBuilder()
      .setColor(embedColor)
      .setTitle(formatGreetingText(rawTitle || (isWelcome ? '🎉 SELAMAT DATANG!' : '👋 SAMPAI JUMPA!'), member, guild))
      .setDescription(formatGreetingText(rawDesc || '', member, guild))
      .setTimestamp();

    // Setup Thumbnail (Avatar Member / Server Icon / Custom)
    if (thumbMode === 'member_avatar') {
      const avatarUrl = member.user?.displayAvatarURL
        ? member.user.displayAvatarURL({ dynamic: true, size: 512 })
        : (member.displayAvatarURL ? member.displayAvatarURL({ dynamic: true, size: 512 }) : null);
      if (avatarUrl) embed.setThumbnail(avatarUrl);
    } else if (thumbMode === 'server_icon') {
      const iconUrl = guild.iconURL({ dynamic: true, size: 512 });
      if (iconUrl) embed.setThumbnail(iconUrl);
    } else if (thumbMode && thumbMode.startsWith('http')) {
      embed.setThumbnail(thumbMode);
    }

    // Setup Footer
    const formattedFooter = formatGreetingText(rawFooter, member, guild);
    if (formattedFooter) {
      embed.setFooter({
        text: formattedFooter,
        iconURL: guild.iconURL({ dynamic: true, size: 128 }) || undefined,
      });
    }

    // Setup Banner Media (Foto / Animated GIF dari Tenor atau Direct URL)
    if (mediaInput) {
      const bannerMedia = await resolveMediaAttachment(mediaInput, `${type}_banner`);
      if (bannerMedia) {
        if (bannerMedia.attachment && bannerMedia.filename) {
          embed.setImage(`attachment://${bannerMedia.filename}`);
          files.push(bannerMedia.attachment);
        } else if (bannerMedia.directUrl) {
          embed.setImage(bannerMedia.directUrl);
        }
      }
    }

    embeds.push(embed);
  }

  return {
    content: isTest ? `[🧪 **UJI COBA SIMULASI ${type.toUpperCase()}**]\n${content}` : content,
    embeds,
    files,
  };
}

/**
 * Kirim sambutan Member Masuk (guildMemberAdd)
 * @param {import('discord.js').GuildMember} member
 */
async function sendWelcomeGreeting(member) {
  const serverConfig = getServerConfig(member.guild.id);
  if (!serverConfig.welcomeEnabled || !serverConfig.welcomeChannel) return;

  const welcomeChan = member.guild.channels.cache.get(serverConfig.welcomeChannel);
  if (!welcomeChan) return;

  try {
    const payload = await buildGreetingPayload({
      type: 'welcome',
      member,
      guild: member.guild,
      isTest: false,
    });

    await welcomeChan.send(payload);

    // Auto-Role otomatis jika dikonfigurasi
    if (serverConfig.welcomeAutoRole) {
      const autoRole = member.guild.roles.cache.get(serverConfig.welcomeAutoRole);
      if (autoRole) {
        const botMember = member.guild.members.me;
        if (
          botMember &&
          botMember.permissions.has('ManageRoles') &&
          botMember.roles.highest.position > autoRole.position
        ) {
          await member.roles.add(autoRole).catch((err) =>
            console.warn('[AUTO-ROLE WARNING]', err.message)
          );
        }
      }
    }

    // DM Pribadi jika diaktifkan (via Universal Message Studio atau fallback)
    if (serverConfig.welcomeDmEnabled) {
      try {
        const dmPayload = await messageRenderer.render(member.guild.id, 'WELCOME_DM', { member, guild: member.guild });
        if (dmPayload.embeds?.length > 0 || dmPayload.content) {
          await member.send(dmPayload).catch(() => {});
        } else {
          const dmText =
            `Halo ${member.user?.username || 'Kak'}, selamat datang di **${member.guild.name}**! 🎉\n` +
            `Semoga harimu menyenangkan dan betah bergabung bersama kami.`;
          await member.send({ content: dmText }).catch(() => {});
        }
      } catch (_) {
        const dmText =
          `Halo ${member.user?.username || 'Kak'}, selamat datang di **${member.guild.name}**! 🎉\n` +
          `Semoga harimu menyenangkan dan betah bergabung bersama kami.`;
        await member.send({ content: dmText }).catch(() => {});
      }
    }
  } catch (err) {
    console.error('[WELCOME GREETING ERROR]', err);
  }
}

/**
 * Kirim pesan perpisahan Member Keluar (guildMemberRemove)
 * @param {import('discord.js').GuildMember} member
 */
async function sendLeaveGreeting(member) {
  const serverConfig = getServerConfig(member.guild.id);
  if (!serverConfig.leaveEnabled) return;

  const channelId = serverConfig.leaveChannel || serverConfig.welcomeChannel;
  if (!channelId) return;

  const leaveChan = member.guild.channels.cache.get(channelId);
  if (!leaveChan) return;

  try {
    const payload = await buildGreetingPayload({
      type: 'leave',
      member,
      guild: member.guild,
      isTest: false,
    });

    await leaveChan.send(payload);
  } catch (err) {
    console.error('[LEAVE GREETING ERROR]', err);
  }
}

/**
 * Kirim pesan uji coba ke saluran Discord
 * @param {Object} options
 * @param {'welcome'|'leave'} options.type
 * @param {import('discord.js').Interaction} options.interaction
 * @param {import('discord.js').GuildTextBasedChannel} options.channel
 */
async function sendTestGreeting({ type, interaction, channel }) {
  const member = interaction.member || {
    id: interaction.user.id,
    user: interaction.user,
    displayName: interaction.user.displayName || interaction.user.username,
    displayAvatarURL: (opts) => interaction.user.displayAvatarURL(opts),
    joinedTimestamp: Date.now(),
  };

  const payload = await buildGreetingPayload({
    type,
    member,
    guild: interaction.guild,
    isTest: true,
  });

  return await channel.send(payload);
}

module.exports = {
  formatGreetingText,
  resolveMediaAttachment,
  buildGreetingPayload,
  sendWelcomeGreeting,
  sendLeaveGreeting,
  sendTestGreeting,
};
