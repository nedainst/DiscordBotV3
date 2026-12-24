const fs = require('fs');
const path = require('path');
const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  AttachmentBuilder,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const { detectPhishingLink, detectBadword } = require('./security/autoModEngine.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const CONFESSIONS_FILE = path.join(DATA_DIR, 'confessions.json');

// 6 Kategori Menfess dengan warna, emoji & deskripsi menarik
const CONFESSION_CATEGORIES = {
  curhat: { key: 'curhat', label: 'Curhat & Cerita', emoji: '💭', color: '#6366F1', desc: 'Luapkan isi hati, keluh kesah, atau cerita harimu' },
  crush: { key: 'crush', label: 'Crush / Pengagum Rahasia', emoji: '💌', color: '#EC4899', desc: 'Kirim pesan manis ke seseorang secara anonim' },
  rahasia: { key: 'rahasia', label: 'Rahasia / Pengakuan', emoji: '🤫', color: '#8B5CF6', desc: 'Bagikan rahasia atau pengakuan jujur tanpa ketahuan' },
  apresiasi: { key: 'apresiasi', label: 'Apresiasi & Terima Kasih', emoji: '🌟', color: '#10B981', desc: 'Berikan pujian atau terima kasih ke member/staf' },
  humor: { key: 'humor', label: 'Receh & Humor', emoji: '😂', color: '#F97316', desc: 'Candaan ringan, tebak-tebakan, atau meme seru' },
  random: { key: 'random', label: 'Random / Bebas', emoji: '🎲', color: '#F59E0B', desc: 'Topik santai apa saja sesuai aturan server' },
};

let store = { counters: {}, entries: {} };
let saveTimer = null;
const cooldownMap = new Map();

function loadStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(CONFESSIONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFESSIONS_FILE, 'utf-8') || '{}');
      store = {
        counters: parsed.counters || {},
        entries: parsed.entries || {},
      };
    }
  } catch (err) {
    console.warn('[CONFESSION LOAD WARN]', err.message);
    store = { counters: {}, entries: {} };
  }
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) await fs.promises.mkdir(DATA_DIR, { recursive: true });
      await fs.promises.writeFile(CONFESSIONS_FILE, JSON.stringify(store, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[CONFESSION SAVE WARN]', err.message);
    }
  }, 400);
}

loadStore();

function validateSubmission(guildId, userId, rawText, serverConfig) {
  if (!serverConfig?.confessionEnabled || !serverConfig.confessionChannel) {
    return {
      ok: false,
      error: 'Fitur Menfess/Confession belum diaktifkan di server ini. Hubungi admin untuk menjalankan `/setup confession`.',
    };
  }

  const banned = Array.isArray(serverConfig.confessionBannedUsers) ? serverConfig.confessionBannedUsers : [];
  if (banned.includes(userId)) {
    return { ok: false, error: '⛔ Anda sedang diblokir dari fitur Menfess oleh staf server.' };
  }

  const text = String(rawText || '').trim();
  if (text.length < 3) return { ok: false, error: 'Pesan menfess terlalu pendek (minimal 3 karakter).' };
  if (text.length > 1800) return { ok: false, error: 'Pesan menfess terlalu panjang (maksimal 1800 karakter).' };

  const cooldownSec = Math.max(5, Number(serverConfig.confessionCooldownSec) || 60);
  const cdKey = `${guildId}:${userId}`;
  const lastAt = cooldownMap.get(cdKey) || 0;
  const elapsedSec = Math.floor((Date.now() - lastAt) / 1000);
  if (elapsedSec < cooldownSec) {
    return {
      ok: false,
      error: `⏳ Harap tunggu **${cooldownSec - elapsedSec} detik** lagi sebelum mengirim menfess berikutnya.`,
    };
  }

  const phish = detectPhishingLink(text);
  if (phish.matched) {
    return { ok: false, error: '🚨 Pesan ditolak karena mengandung tautan mencurigakan/phishing.' };
  }

  if (serverConfig.antiBadwords) {
    const bad = detectBadword(text, serverConfig.badwordsList);
    if (bad.matched) {
      return { ok: false, error: '🚫 Pesan ditolak karena mengandung kata yang dilarang di server ini.' };
    }
  }

  const sanitized = text
    .replace(/@everyone/gi, '@\u200beveryone')
    .replace(/@here/gi, '@\u200bhere');

  return { ok: true, text: sanitized };
}

const DIRECT_IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|avif)$/i;
const DIRECT_IMAGE_HOSTS = new Set([
  'cdn.discordapp.com',
  'media.discordapp.net',
  'media.tenor.com',
  'c.tenor.com',
  'media1.tenor.com',
  'i.imgur.com',
  'i.redd.it',
  'media.giphy.com',
  'i.giphy.com',
]);

function isValidDirectImageUrl(rawUrl) {
  if (!rawUrl) return false;
  try {
    const u = new URL(String(rawUrl).trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    if (DIRECT_IMAGE_EXT_RE.test(u.pathname)) return true;
    if (DIRECT_IMAGE_HOSTS.has(u.hostname.toLowerCase())) return true;
    return false;
  } catch {
    return false;
  }
}

const MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

function isBlockedHost(hostname) {
  const h = hostname.toLowerCase();
  return (
    h === 'localhost' ||
    h === '::1' ||
    h === '[::1]' ||
    h.startsWith('127.') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    h.startsWith('0.')
  );
}

/**
 * Mengunduh gambar dari attachment slash command (ephemeral) atau link langsung,
 * memverifikasi bahwa file benar-benar gambar valid, lalu membungkusnya sebagai
 * AttachmentBuilder agar permanen & tidak pernah muncul "Image failed to load."
 */
async function fetchImageAttachment(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { ok: true, attachment: null, fileName: null };

  let parsed;
  try {
    parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: '🖼️ Link gambar harus diawali dengan `https://` atau `http://`.' };
    }
    if (isBlockedHost(parsed.hostname)) {
      return { ok: false, error: '🖼️ Link gambar tidak diizinkan.' };
    }
  } catch {
    return { ok: false, error: '🖼️ Format link gambar tidak valid.' };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(parsed.href, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DiscordBot/2.0)' },
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        ok: false,
        error:
          `🖼️ Gambar gagal dimuat dari tautan tersebut (HTTP ${res.status}).\n` +
          '💡 *Gunakan command `/confess` lalu upload langsung lewat opsi `gambar`, atau pakai link gambar langsung (Copy Image Address).*',
      };
    }

    const contentType = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const ext = MIME_TO_EXT[contentType];
    if (!ext) {
      return {
        ok: false,
        error:
          '🖼️ Tautan tersebut bukan file gambar langsung (`.png`, `.jpg`, `.gif`, `.webp`).\n' +
          '💡 *Tips: Klik kanan gambar → **Copy Image Address**, atau upload langsung lewat `/confess` opsi `gambar`.*',
      };
    }

    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    if (buf.length === 0 || buf.length > 8 * 1024 * 1024) {
      return {
        ok: false,
        error: '🖼️ Ukuran gambar terlalu besar (maksimal 8 MB) atau file kosong.',
      };
    }

    const fileName = `menfess-media.${ext}`;
    return {
      ok: true,
      attachment: new AttachmentBuilder(buf, { name: fileName }),
      fileName,
    };
  } catch {
    return {
      ok: false,
      error:
        '🖼️ Gagal mengunduh gambar dari tautan tersebut (timeout atau diblokir host).\n' +
        '💡 *Tips: Gunakan command `/confess` lalu upload gambar langsung lewat opsi `gambar`.*',
    };
  }
}

function buildConfessionEmbed(entry) {
  const cat = CONFESSION_CATEGORIES[entry.categoryKey] || CONFESSION_CATEGORIES.random;
  const likesCount = Array.isArray(entry.likes) ? entry.likes.length : 0;
  const replyCount = entry.replyCount || 0;

  const embed = new EmbedBuilder()
    .setColor(cat.color)
    .setAuthor({ name: `${cat.emoji} ${cat.label} • Menfess #${entry.number}` })
    .setDescription(`>>> ${entry.content}`)
    .setFooter({ text: `Menfess #${entry.number} • ❤️ ${likesCount} Suka • 💬 ${replyCount} Balasan • Identitas Dirahasiakan` })
    .setTimestamp(entry.createdAt || Date.now());

  if (entry.recipient) {
    embed.addFields({ name: '🎯 Untuk', value: `**${entry.recipient}**`, inline: true });
  }

  if (entry.imageAttachmentName) {
    embed.setImage(`attachment://${entry.imageAttachmentName}`);
  } else if (isValidDirectImageUrl(entry.imageUrl)) {
    embed.setImage(entry.imageUrl);
  }

  return embed;
}

function buildConfessionButtons(entry, allowReplies = true) {
  const likesCount = Array.isArray(entry.likes) ? entry.likes.length : 0;
  const replyCount = entry.replyCount || 0;

  const buttons = [
    new ButtonBuilder()
      .setCustomId(`confess_btn_like|${entry.number}`)
      .setLabel(`Suka (${likesCount})`)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('❤️'),
  ];

  if (allowReplies) {
    buttons.push(
      new ButtonBuilder()
        .setCustomId(`confess_btn_reply|${entry.number}`)
        .setLabel(`Balas (${replyCount})`)
        .setStyle(ButtonStyle.Primary)
        .setEmoji('💬')
    );
  }

  buttons.push(
    new ButtonBuilder()
      .setCustomId('confess_btn_new')
      .setLabel('Kirim Menfess')
      .setStyle(ButtonStyle.Success)
      .setEmoji('💌'),
    new ButtonBuilder()
      .setCustomId(`confess_btn_report|${entry.number}`)
      .setLabel('Laporkan')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🚩')
  );

  return [new ActionRowBuilder().addComponents(buttons)];
}

/**
 * Panel utama Menfess dengan Dropdown Pilih Kategori + Tombol Kirim Cepat
 */
function buildConfessionPanel() {
  const embed = new EmbedBuilder()
    .setColor('#EC4899')
    .setTitle('💌 Kotak Menfess & Confession Anonim')
    .setDescription(
      'Punya curhatan, pesan untuk crush, pengakuan rahasia, atau apresiasi ke teman? Kirim secara **100% anonim** di sini!\n\n' +
      '**✨ Cara Pakai:**\n' +
      '• Pilih kategori lewat **menu dropdown di bawah** untuk langsung menulis menfess.\n' +
      '• Atau klik tombol **💌 Kirim Menfess Cepat** / ketik `/confess`.\n' +
      '• Kamu bisa memberi **❤️ Suka**, **💬 Balas Anonim** di Thread, atau **🚩 Laporkan** jika ada pesan melanggar aturan.'
    )
    .setFooter({ text: 'Identitas pengirim 100% tersembunyi dari publik • Tetap jaga kesopanan' });

  const catSelect = new StringSelectMenuBuilder()
    .setCustomId('confess_select_cat')
    .setPlaceholder('💌 Pilih kategori untuk menulis Menfess Anonim...')
    .addOptions(
      Object.values(CONFESSION_CATEGORIES).map((c) =>
        new StringSelectMenuOptionBuilder()
          .setLabel(c.label)
          .setValue(c.key)
          .setDescription(c.desc.substring(0, 95))
          .setEmoji(c.emoji)
      )
    );

  const rowSelect = new ActionRowBuilder().addComponents(catSelect);
  const rowBtn = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('confess_btn_new')
      .setLabel('Kirim Menfess Cepat')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('💌')
  );

  return { embed, components: [rowSelect, rowBtn] };
}

async function sendStaffAuditLog(guild, serverConfig, { type, confessionNumber, author, content, messageUrl, categoryLabel, reporter }) {
  if (!serverConfig?.confessionLogChannel) return;
  const logChan = guild.channels.cache.get(serverConfig.confessionLogChannel);
  if (!logChan) return;

  const isReport = type === 'REPORT';
  const isReply = type === 'REPLY';
  const color = isReport ? '#EF4444' : isReply ? '#3B82F6' : '#EC4899';
  const title = isReport
    ? `🚩 LAPORAN MENFESS #${confessionNumber}`
    : isReply
      ? `🕵️ Log Balasan Menfess #${confessionNumber}`
      : `🕵️ Log Pengirim Menfess #${confessionNumber}`;

  const fields = [
    {
      name: '👤 Pengirim Asli (Rahasia Staf)',
      value: author ? `${author} (\`${author.tag || author.id}\`)\nID: \`${author.id}\`` : 'Tidak diketahui',
      inline: true,
    },
    { name: '🏷️ Kategori', value: categoryLabel || 'Menfess', inline: true },
    { name: '🔗 Tautan', value: messageUrl ? `[Lihat Pesan](${messageUrl})` : '-', inline: true },
  ];

  if (reporter) {
    fields.push({ name: '🚩 Dilaporkan Oleh', value: `${reporter} (\`${reporter.tag}\`)`, inline: false });
  }

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(String(content || '').substring(0, 1500))
    .addFields(fields)
    .setFooter({ text: 'Log Moderasi Rahasia • Gunakan /setup confession aksi:ban untuk memblokir pelaku' })
    .setTimestamp();

  await logChan.send({ embeds: [embed] }).catch(() => {});
}

async function postConfession({ guild, author, content, categoryKey = 'random', recipient = null, imageUrl = null }) {
  const serverConfig = getServerConfig(guild.id);
  const check = validateSubmission(guild.id, author.id, content, serverConfig);
  if (!check.ok) return { success: false, error: check.error };

  const targetChannel =
    guild.channels.cache.get(serverConfig.confessionChannel) ||
    (await guild.channels.fetch(serverConfig.confessionChannel).catch(() => null));

  if (!targetChannel) {
    return { success: false, error: 'Channel Menfess tidak ditemukan atau bot tidak memiliki akses.' };
  }

  const cleanCatKey = CONFESSION_CATEGORIES[categoryKey] ? categoryKey : 'random';
  const cat = CONFESSION_CATEGORIES[cleanCatKey];
  const cleanRecipient = recipient
    ? String(recipient).trim().replace(/@everyone/gi, '@\u200beveryone').replace(/@here/gi, '@\u200bhere').substring(0, 80)
    : null;

  if (cleanRecipient) {
    if (detectPhishingLink(cleanRecipient).matched) {
      return { success: false, error: '🚨 Kolom "Untuk" ditolak karena mengandung tautan mencurigakan.' };
    }
    if (serverConfig.antiBadwords && detectBadword(cleanRecipient, serverConfig.badwordsList).matched) {
      return { success: false, error: '🚫 Kolom "Untuk" ditolak karena mengandung kata yang dilarang di server ini.' };
    }
  }

  let imageAttachment = null;
  let imageAttachmentName = null;
  if (imageUrl && String(imageUrl).trim()) {
    const fetched = await fetchImageAttachment(imageUrl);
    if (!fetched.ok) {
      return { success: false, error: fetched.error };
    }
    imageAttachment = fetched.attachment;
    imageAttachmentName = fetched.fileName;
  }

  const nextNum = (store.counters[guild.id] || 0) + 1;
  store.counters[guild.id] = nextNum;

  const entry = {
    number: nextNum,
    guildId: guild.id,
    channelId: targetChannel.id,
    messageId: null,
    threadId: null,
    authorId: author.id,
    authorTag: author.tag || author.username,
    categoryKey: cleanCatKey,
    category: cat.label,
    recipient: cleanRecipient,
    content: check.text,
    imageUrl: null,
    imageAttachmentName,
    likes: [],
    replyCount: 0,
    createdAt: Date.now(),
  };

  const embed = buildConfessionEmbed(entry);
  const components = buildConfessionButtons(entry, serverConfig.confessionAllowReplies !== false);

  const sendPayload = {
    embeds: [embed],
    components,
    allowedMentions: { parse: [] },
  };
  if (imageAttachment) {
    sendPayload.files = [imageAttachment];
  }

  const sent = await targetChannel.send(sendPayload).catch(() => null);

  if (!sent) {
    return { success: false, error: 'Gagal mengirim pesan ke channel Menfess. Periksa izin bot.' };
  }

  entry.messageId = sent.id;
  cooldownMap.set(`${guild.id}:${author.id}`, Date.now());
  store.entries[`${guild.id}:${nextNum}`] = entry;

  const keys = Object.keys(store.entries);
  if (keys.length > 500) delete store.entries[keys[0]];
  scheduleSave();

  await sendStaffAuditLog(guild, serverConfig, {
    type: 'CONFESSION',
    confessionNumber: nextNum,
    author,
    content: `${cleanRecipient ? `**Untuk:** ${cleanRecipient}\n` : ''}${check.text}`,
    messageUrl: sent.url,
    categoryLabel: cat.label,
  });

  return { success: true, number: nextNum, messageUrl: sent.url };
}

function toggleLike(guildId, confessionNumber, userId) {
  const entry = store.entries[`${guildId}:${confessionNumber}`];
  if (!entry) return null;
  if (!Array.isArray(entry.likes)) entry.likes = [];

  const idx = entry.likes.indexOf(userId);
  let liked;
  if (idx >= 0) {
    entry.likes.splice(idx, 1);
    liked = false;
  } else {
    entry.likes.push(userId);
    liked = true;
  }
  scheduleSave();
  return { entry, liked, likesCount: entry.likes.length };
}

async function reportConfession({ guild, confessionNumber, reporter }) {
  const serverConfig = getServerConfig(guild.id);
  const entry = store.entries[`${guild.id}:${confessionNumber}`];
  if (!entry) return { success: false, error: `Menfess #${confessionNumber} tidak ditemukan.` };
  if (!serverConfig.confessionLogChannel) {
    return { success: false, error: 'Channel log staf belum diatur oleh admin.' };
  }

  const msgUrl = entry.channelId && entry.messageId
    ? `https://discord.com/channels/${guild.id}/${entry.channelId}/${entry.messageId}`
    : null;

  await sendStaffAuditLog(guild, serverConfig, {
    type: 'REPORT',
    confessionNumber,
    author: { id: entry.authorId, tag: entry.authorTag || entry.authorId, toString: () => `<@${entry.authorId}>` },
    content: entry.content || '(Konten lama)',
    messageUrl: msgUrl,
    categoryLabel: entry.category || 'Menfess',
    reporter,
  });

  return { success: true };
}

async function postConfessionReply({ guild, author, confessionNumber, content }) {
  const serverConfig = getServerConfig(guild.id);
  if (serverConfig.confessionAllowReplies === false) {
    return { success: false, error: 'Fitur balasan anonim sedang dinonaktifkan di server ini.' };
  }

  const check = validateSubmission(guild.id, author.id, content, serverConfig);
  if (!check.ok) return { success: false, error: check.error };

  const entry = store.entries[`${guild.id}:${confessionNumber}`];
  if (!entry) {
    return { success: false, error: `Menfess #${confessionNumber} tidak ditemukan atau sudah terlalu lama.` };
  }

  const baseChannel =
    guild.channels.cache.get(entry.channelId) ||
    (await guild.channels.fetch(entry.channelId).catch(() => null));
  if (!baseChannel) return { success: false, error: 'Channel asal Menfess sudah tidak tersedia.' };

  const replyEmbed = new EmbedBuilder()
    .setColor('#38BDF8')
    .setAuthor({ name: `💬 Balasan Anonim • Menfess #${confessionNumber}` })
    .setDescription(`>>> ${check.text}`)
    .setFooter({ text: 'Identitas pembalas dirahasiakan' })
    .setTimestamp();

  const replyRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`confess_btn_reply|${confessionNumber}`)
      .setLabel('Balas Anonim Lagi')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('💬')
  );

  let sent = null;
  let parentMsg = null;

  try {
    let thread = entry.threadId
      ? guild.channels.cache.get(entry.threadId) || (await guild.channels.fetch(entry.threadId).catch(() => null))
      : null;

    parentMsg = await baseChannel.messages.fetch(entry.messageId).catch(() => null);
    if (!thread && parentMsg && typeof parentMsg.startThread === 'function') {
      thread = parentMsg.thread || (await parentMsg.startThread({
        name: `💬 Diskusi Menfess #${confessionNumber}`,
        autoArchiveDuration: 1440,
      }).catch(() => null));
      if (thread) {
        entry.threadId = thread.id;
      }
    }

    if (thread) {
      sent = await thread.send({
        embeds: [replyEmbed],
        components: [replyRow],
        allowedMentions: { parse: [] },
      }).catch(() => null);
    }
  } catch (_) {}

  if (!sent) {
    sent = await baseChannel.send({
      embeds: [replyEmbed],
      components: [replyRow],
      reply: { messageReference: entry.messageId, failIfNotExists: false },
      allowedMentions: { parse: [] },
    }).catch(() => null);
  }

  if (!sent) return { success: false, error: 'Gagal mengirim balasan anonim.' };

  entry.replyCount = (entry.replyCount || 0) + 1;
  cooldownMap.set(`${guild.id}:${author.id}`, Date.now());
  scheduleSave();

  // Perbarui counter balasan pada pesan menfess utama
  if (parentMsg) {
    await parentMsg.edit({
      embeds: [buildConfessionEmbed(entry)],
      components: buildConfessionButtons(entry, serverConfig.confessionAllowReplies !== false),
    }).catch(() => {});
  }

  await sendStaffAuditLog(guild, serverConfig, {
    type: 'REPLY',
    confessionNumber,
    author,
    content: check.text,
    messageUrl: sent.url,
    categoryLabel: `Balasan #${confessionNumber}`,
  });

  return { success: true, number: confessionNumber, messageUrl: sent.url };
}

function getEntry(guildId, confessionNumber) {
  return store.entries[`${guildId}:${confessionNumber}`] || null;
}

function clearCooldown(guildId, userId) {
  cooldownMap.delete(`${guildId}:${userId}`);
}

module.exports = {
  CONFESSION_CATEGORIES,
  validateSubmission,
  buildConfessionEmbed,
  buildConfessionButtons,
  buildConfessionPanel,
  postConfession,
  postConfessionReply,
  toggleLike,
  reportConfession,
  getEntry,
  clearCooldown,
};
