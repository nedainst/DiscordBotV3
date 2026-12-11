const fs = require('fs');
const path = require('path');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getServerConfig } = require('../config/database.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const STARBOARD_FILE = path.join(DATA_DIR, 'starboard.json');

// Map: sourceMessageId -> { starboardMessageId, guildId, channelId, count }
const starMap = new Map();
let saveTimer = null;

function loadStarboard() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STARBOARD_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STARBOARD_FILE, 'utf-8') || '{}');
      starMap.clear();
      for (const [k, v] of Object.entries(parsed)) {
        starMap.set(k, v);
      }
    }
  } catch (err) {
    console.warn('[STARBOARD LOAD WARN]', err.message);
  }
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) await fs.promises.mkdir(DATA_DIR, { recursive: true });
      const obj = {};
      for (const [k, v] of starMap.entries()) {
        obj[k] = v;
      }
      await fs.promises.writeFile(STARBOARD_FILE, JSON.stringify(obj, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[STARBOARD SAVE WARN]', err.message);
    }
  }, 500);
}

loadStarboard();

function buildStarboardPayload(message, count, emoji) {
  const starColor = count >= 10 ? '#F59E0B' : count >= 5 ? '#FBBF24' : '#FDE047';
  const contentText = message.content?.trim()
    ? message.content.substring(0, 1800)
    : '_[Pesan tanpa teks — lihat lampiran]_';

  const embed = new EmbedBuilder()
    .setColor(starColor)
    .setAuthor({
      name: message.author?.displayName || message.author?.username || 'Member',
      iconURL: message.author?.displayAvatarURL?.({ dynamic: true }) || undefined,
    })
    .setDescription(contentText)
    .addFields(
      { name: 'Saluran', value: `<#${message.channel.id}>`, inline: true },
      { name: 'Penulis', value: `${message.author}`, inline: true }
    )
    .setFooter({ text: `ID Pesan: ${message.id}` })
    .setTimestamp(message.createdAt || new Date());

  // Lampirkan gambar pertama jika ada
  const firstImage = message.attachments?.find?.((att) =>
    att.contentType?.startsWith('image/') || /\.(png|jpe?g|gif|webp)$/i.test(att.url || '')
  );
  if (firstImage?.url) {
    embed.setImage(firstImage.url);
  } else if (message.embeds?.[0]?.image?.url) {
    embed.setImage(message.embeds[0].image.url);
  }

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setLabel('Lompat ke Pesan Asli')
      .setStyle(ButtonStyle.Link)
      .setURL(message.url)
      .setEmoji('🔗')
  );

  return {
    content: `${emoji} **${count}** | <#${message.channel.id}>`,
    embeds: [embed],
    components: [row],
  };
}

/**
 * Menangani penambahan / penghapusan reaksi untuk fitur Starboard
 * @param {import('discord.js').MessageReaction} reaction
 * @param {import('discord.js').User} user
 */
async function handleStarReaction(reaction, user) {
  if (!reaction || !user || user.bot) return { handled: false };

  const guild = reaction.message?.guild;
  if (!guild) return { handled: false };

  const serverConfig = getServerConfig(guild.id);
  if (!serverConfig.starboardEnabled || !serverConfig.starboardChannel) {
    return { handled: false };
  }

  const targetEmoji = serverConfig.starboardEmoji || '⭐';
  if (reaction.emoji?.name !== targetEmoji && reaction.emoji?.toString?.() !== targetEmoji) {
    return { handled: false };
  }

  if (reaction.partial) {
    try {
      await reaction.fetch();
    } catch (_) {
      return { handled: false };
    }
  }

  const message = reaction.message?.partial
    ? await reaction.message.fetch().catch(() => null)
    : reaction.message;

  if (!message || !message.author || message.author.bot) return { handled: false };
  if (message.channel.id === serverConfig.starboardChannel) return { handled: false };

  const starboardChan = guild.channels.cache.get(serverConfig.starboardChannel);
  if (!starboardChan) return { handled: false };

  // Hitung jumlah star valid (kecualikan self-star jika tidak diizinkan)
  let starCount = reaction.count || 0;
  if (!serverConfig.starboardSelfStar) {
    try {
      const users = await reaction.users.fetch();
      starCount = users.filter((u) => !u.bot && u.id !== message.author.id).size;
    } catch (_) {
      if (user.id === message.author.id && starCount > 0) {
        starCount -= 1;
      }
    }
  }

  const threshold = Math.max(1, Number(serverConfig.starboardThreshold) || 3);
  const existing = starMap.get(message.id);

  if (starCount >= threshold) {
    const payload = buildStarboardPayload(message, starCount, targetEmoji);

    if (existing?.starboardMessageId) {
      const starMsg = await starboardChan.messages.fetch(existing.starboardMessageId).catch(() => null);
      if (starMsg) {
        await starMsg.edit(payload).catch(() => {});
        starMap.set(message.id, { ...existing, count: starCount });
        scheduleSave();
        return { handled: true, action: 'updated', count: starCount };
      }
    }

    const posted = await starboardChan.send(payload).catch(() => null);
    if (posted) {
      starMap.set(message.id, {
        starboardMessageId: posted.id,
        guildId: guild.id,
        channelId: message.channel.id,
        count: starCount,
      });
      scheduleSave();
      return { handled: true, action: 'posted', count: starCount };
    }
  } else if (existing?.starboardMessageId) {
    const starMsg = await starboardChan.messages.fetch(existing.starboardMessageId).catch(() => null);
    if (starCount === 0) {
      if (starMsg) await starMsg.delete().catch(() => {});
      starMap.delete(message.id);
      scheduleSave();
      return { handled: true, action: 'deleted', count: 0 };
    } else if (starMsg) {
      await starMsg.edit(buildStarboardPayload(message, starCount, targetEmoji)).catch(() => {});
      starMap.set(message.id, { ...existing, count: starCount });
      scheduleSave();
      return { handled: true, action: 'updated', count: starCount };
    }
  }

  return { handled: false, count: starCount };
}

module.exports = {
  handleStarReaction,
  buildStarboardPayload,
};
