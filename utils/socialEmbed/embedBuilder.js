/**
 * Discord Embed & Component Builder for Social Media Posts
 * Mengonversi NormalizedEmbedResult ke dalam tampilan Discord yang estetik,
 * responsif terhadap limit karakter Discord v10, dan menyertakan ActionRow tombol link.
 */

const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');

// Brand Colors
const PLATFORM_COLORS = {
  youtube: '#FF0000',
  twitter: '#1DA1F2',
  tiktok: '#EE1D52',
  reddit: '#FF4500',
  instagram: '#E1306C',
};

// Platform Display Names & Emojis
const PLATFORM_META = {
  youtube: { name: 'YouTube', icon: '▶️', emoji: '📺' },
  twitter: { name: 'X / Twitter', icon: '🐦', emoji: '🌐' },
  tiktok: { name: 'TikTok', icon: '🎵', emoji: '📱' },
  reddit: { name: 'Reddit', icon: '🤖', emoji: '💬' },
  instagram: { name: 'Instagram', icon: '📸', emoji: '📷' },
};

/**
 * Pangkas teks agar tidak melebihi batas panjang karakter Discord
 * @param {string} text
 * @param {number} maxLen
 * @returns {string}
 */
function truncate(text, maxLen) {
  if (!text || typeof text !== 'string') return '';
  if (text.length <= maxLen) return text;
  return text.substring(0, maxLen - 3) + '...';
}

/**
 * Validasi apakah URL media aman untuk dijadikan image/thumbnail Discord
 * @param {string} url
 * @returns {boolean}
 */
function isValidMediaUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (_) {
    return false;
  }
}

/**
 * Membangun Discord Embed dan Action Row dari NormalizedEmbedResult
 * @param {import('./normalizedResult')} result
 * @param {Object} [options]
 * @param {string} [options.requesterTag] - Tag pengguna pemanggil (jika dari slash command)
 * @returns {{ embeds: EmbedBuilder[], components: ActionRowBuilder[] }}
 */
function buildSocialEmbed(result, options = {}) {
  const meta = PLATFORM_META[result.platform] || { name: 'Social Media', icon: '🌐', emoji: '🔗' };
  const color = PLATFORM_COLORS[result.platform] || '#5865F2';

  const embed = new EmbedBuilder().setColor(color);

  // 1. Author: Nama kreator & platform
  let authorName = `${meta.name} • ${result.contentType}`;
  if (result.creator?.name) {
    authorName = `${meta.name} • ${truncate(result.creator.name, 100)}`;
    if (result.creator.handle && !result.creator.name.includes(result.creator.handle)) {
      authorName += ` (${truncate(result.creator.handle, 50)})`;
    }
  }

  const authorOptions = { name: truncate(authorName, 256) };
  if (result.creator?.url && isValidMediaUrl(result.creator.url)) {
    authorOptions.url = result.creator.url;
  }
  if (result.creator?.avatarUrl && isValidMediaUrl(result.creator.avatarUrl)) {
    authorOptions.iconURL = result.creator.avatarUrl;
  }
  embed.setAuthor(authorOptions);

  // 2. Title & URL
  if (result.title) {
    embed.setTitle(truncate(result.title, 256));
    embed.setURL(result.canonicalUrl);
  }

  // 3. Description / Caption
  if (result.description) {
    embed.setDescription(truncate(result.description, 2048));
  } else if (!result.title && result.isFallback) {
    embed.setDescription(`[Klik di sini untuk melihat postingan di ${meta.name}](${result.canonicalUrl})`);
  }

  // 4. Fields: Metrik nyata jika tersedia (Tanpa memalsukan data)
  const fields = [];
  if (result.metrics) {
    if (result.metrics.duration) {
      fields.push({ name: '⏱️ Durasi', value: String(result.metrics.duration), inline: true });
    }
    if (typeof result.metrics.views === 'number') {
      fields.push({ name: '👀 Tayangan', value: result.metrics.views.toLocaleString(), inline: true });
    }
    if (typeof result.metrics.likes === 'number') {
      fields.push({ name: '❤️ Suka', value: result.metrics.likes.toLocaleString(), inline: true });
    }
    if (typeof result.metrics.score === 'number') {
      fields.push({ name: '⬆️ Upvotes', value: result.metrics.score.toLocaleString(), inline: true });
    }
    if (typeof result.metrics.comments === 'number') {
      fields.push({ name: '💬 Komentar', value: result.metrics.comments.toLocaleString(), inline: true });
    }
  }

  if (fields.length > 0) {
    embed.addFields(fields.slice(0, 25));
  }

  // 5. Image & Thumbnail
  if (isValidMediaUrl(result.mediaUrl)) {
    embed.setImage(result.mediaUrl);
  } else if (isValidMediaUrl(result.thumbnailUrl)) {
    embed.setThumbnail(result.thumbnailUrl);
  }

  // 6. Timestamp
  if (result.publishedAt) {
    const pubDate = new Date(result.publishedAt);
    if (!isNaN(pubDate.getTime())) {
      embed.setTimestamp(pubDate);
    }
  }

  // 7. Footer
  let footerText = `${meta.name} Embedder`;
  if (result.isFallback && result.fallbackReason) {
    footerText += ` • ${truncate(result.fallbackReason, 100)}`;
  } else if (options.requesterTag) {
    footerText += ` • Diminta oleh ${truncate(options.requesterTag, 50)}`;
  }
  embed.setFooter({ text: truncate(footerText, 2048) });

  // 8. Action Row Button
  const button = new ButtonBuilder()
    .setLabel(truncate(`Buka di ${meta.name}`, 80))
    .setStyle(ButtonStyle.Link)
    .setURL(result.canonicalUrl);

  const row = new ActionRowBuilder().addComponents(button);

  return {
    embeds: [embed],
    components: [row],
  };
}

module.exports = {
  buildSocialEmbed,
  PLATFORM_COLORS,
  PLATFORM_META,
  truncate,
  isValidMediaUrl,
};
