const fs = require('fs');
const path = require('path');
const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  UserSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  AttachmentBuilder,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../config/database.js');
const { detectPhishingLink, detectBadword } = require('./security/autoModEngine.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const CONFESSIONS_FILE = path.join(DATA_DIR, 'confessions.json');

const CONFESSION_CATEGORIES = {
  curhat: { key: 'curhat', label: 'Curhat & Cerita', emoji: '💭', color: '#6366F1', desc: 'Luapkan isi hati, keluh kesah, atau cerita harimu' },
  crush: { key: 'crush', label: 'Crush / Pengagum Rahasia', emoji: '💌', color: '#EC4899', desc: 'Kirim pesan manis ke seseorang secara anonim' },
  rahasia: { key: 'rahasia', label: 'Rahasia / Pengakuan', emoji: '🤫', color: '#8B5CF6', desc: 'Bagikan rahasia atau pengakuan jujur tanpa ketahuan' },
  apresiasi: { key: 'apresiasi', label: 'Apresiasi & Terima Kasih', emoji: '🌟', color: '#10B981', desc: 'Berikan pujian atau terima kasih ke member/staf' },
  musik: { key: 'musik', label: 'Titip Lagu / Rekomendasi', emoji: '🎵', color: '#1DB954', desc: 'Kirim lagu yang menggambarkan perasaanmu untuk seseorang' },
  tanya: { key: 'tanya', label: 'Tanya Anonim (Q&A)', emoji: '❓', color: '#0EA5E9', desc: 'Ajukan pertanyaan seru atau minta saran ke server' },
  humor: { key: 'humor', label: 'Receh & Humor', emoji: '😂', color: '#F97316', desc: 'Candaan ringan, tebak-tebakan, atau meme seru' },
  random: { key: 'random', label: 'Random / Bebas', emoji: '🎲', color: '#F59E0B', desc: 'Topik santai apa saja sesuai aturan server' },
};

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

const MIME_TO_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

let store = { counters: {}, entries: {} };
let saveTimer = null;
const cooldownMap = new Map();
const draftMap = new Map();
const DRAFT_TTL_MS = 15 * 60 * 1000;

setInterval(() => {
  const now = Date.now();
  for (const [key, draft] of draftMap.entries()) {
    if (now - draft.updatedAt > DRAFT_TTL_MS) draftMap.delete(key);
  }
}, 5 * 60 * 1000).unref();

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

function flushConfessionsSync() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(CONFESSIONS_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[CONFESSION FLUSH WARN]', err.message);
  }
}

loadStore();

// ==========================================
// DRAFT COMPOSER STATE (Ephemeral per User)
// ==========================================
function draftKey(guildId, userId) {
  return `${guildId}:${userId}`;
}

function getOrCreateDraft(guildId, userId, initialCategory = null) {
  const key = draftKey(guildId, userId);
  const existing = draftMap.get(key);
  if (existing && Date.now() - existing.updatedAt <= DRAFT_TTL_MS) {
    if (initialCategory && CONFESSION_CATEGORIES[initialCategory]) {
      existing.categoryKey = initialCategory;
    }
    existing.updatedAt = Date.now();
    return existing;
  }
  const fresh = {
    categoryKey: initialCategory && CONFESSION_CATEGORIES[initialCategory] ? initialCategory : 'random',
    taggedUserIds: [],
    pingTagged: true,
    anonymous: true,
    spoiler: false,
    updatedAt: Date.now(),
  };
  draftMap.set(key, fresh);
  return fresh;
}

function getDraft(guildId, userId) {
  const draft = draftMap.get(draftKey(guildId, userId));
  if (!draft) return null;
  if (Date.now() - draft.updatedAt > DRAFT_TTL_MS) {
    draftMap.delete(draftKey(guildId, userId));
    return null;
  }
  return draft;
}

function updateDraft(guildId, userId, patch) {
  const draft = getOrCreateDraft(guildId, userId);
  Object.assign(draft, patch, { updatedAt: Date.now() });
  return draft;
}

function clearDraft(guildId, userId) {
  draftMap.delete(draftKey(guildId, userId));
}

function buildConfessionComposer(guildId, userId, draftOverride = null) {
  const cfg = getServerConfig(guildId);
  const draft = draftOverride || getOrCreateDraft(guildId, userId);
  const cat = CONFESSION_CATEGORIES[draft.categoryKey] || CONFESSION_CATEGORIES.random;
  const serverAllowPing = cfg.confessionAllowPing !== false;

  const taggedDisplay =
    draft.taggedUserIds.length > 0
      ? draft.taggedUserIds.map((id) => `<@${id}>`).join(', ')
      : '`Belum memilih target (opsional)`';

  const pingStatus = !serverAllowPing
    ? '🔇 Dinonaktifkan Admin (Silent)'
    : draft.pingTagged
      ? '🔔 Aktif (Member akan mendapat notif ping)'
      : '🔕 Senyap (Tag tampil tanpa ping)';

  const embed = new EmbedBuilder()
    .setColor(cat.color)
    .setTitle('✨ Studio Menfess — Atur Target & Gaya Pesan')
    .setDescription(
      'Pilih siapa yang ingin kamu **tag**, tentukan **kategori**, dan atur opsi privasi sebelum menulis pesanmu!\n' +
      '_Panel ini bersifat privat (hanya kamu yang bisa melihatnya)._'
    )
    .addFields(
      { name: '🏷️ Kategori', value: `${cat.emoji} **${cat.label}**`, inline: true },
      { name: '🎭 Identitas', value: draft.anonymous ? '🕵️ **100% Anonim**' : '👤 **Tampilkan Nama**', inline: true },
      { name: '🙈 Spoiler', value: draft.spoiler ? '✅ **Aktif (`||pesan||`)**' : '❌ Nonaktif', inline: true },
      { name: '🎯 Tag Member (Maks 3)', value: taggedDisplay, inline: false },
      { name: '🔔 Mode Notifikasi Tag', value: pingStatus, inline: false }
    )
    .setFooter({ text: 'Setelah siap, klik "✍️ Tulis & Kirim Pesan" di bawah!' });

  const userSelect = new UserSelectMenuBuilder()
    .setCustomId('confess_draft_tag')
    .setPlaceholder('🎯 Pilih 1–3 member server yang ingin kamu tag (opsional)...')
    .setMinValues(0)
    .setMaxValues(3);

  const catSelect = new StringSelectMenuBuilder()
    .setCustomId('confess_draft_cat')
    .setPlaceholder(`🏷️ Kategori: ${cat.label} (klik untuk ganti)...`)
    .addOptions(
      Object.values(CONFESSION_CATEGORIES).map((c) =>
        new StringSelectMenuOptionBuilder()
          .setLabel(c.label)
          .setValue(c.key)
          .setDescription(c.desc.substring(0, 95))
          .setEmoji(c.emoji)
          .setDefault(c.key === cat.key)
      )
    );

  const rowToggles = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('confess_draft_write')
      .setLabel('Tulis & Kirim Pesan')
      .setStyle(ButtonStyle.Success)
      .setEmoji('✍️'),
    new ButtonBuilder()
      .setCustomId('confess_draft_ping')
      .setLabel(draft.pingTagged && serverAllowPing ? 'Ping: ON' : 'Ping: OFF')
      .setStyle(draft.pingTagged && serverAllowPing ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji(draft.pingTagged && serverAllowPing ? '🔔' : '🔕')
      .setDisabled(!serverAllowPing),
    new ButtonBuilder()
      .setCustomId('confess_draft_anon')
      .setLabel(draft.anonymous ? 'Anonim' : 'Tampil Nama')
      .setStyle(draft.anonymous ? ButtonStyle.Secondary : ButtonStyle.Primary)
      .setEmoji(draft.anonymous ? '🕵️' : '👤'),
    new ButtonBuilder()
      .setCustomId('confess_draft_spoiler')
      .setLabel(draft.spoiler ? 'Spoiler: ON' : 'Spoiler: OFF')
      .setStyle(draft.spoiler ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🙈'),
    new ButtonBuilder()
      .setCustomId('confess_draft_clear')
      .setLabel('Reset Tag')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🧹')
      .setDisabled(draft.taggedUserIds.length === 0)
  );

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(userSelect),
      new ActionRowBuilder().addComponents(catSelect),
      rowToggles,
    ],
  };
}

function buildConfessionModal(categoryKey = 'random', useDraft = false) {
  const cat = CONFESSION_CATEGORIES[categoryKey] || CONFESSION_CATEGORIES.random;
  const customId = useDraft ? `confess_modal_draft|${cat.key}` : `confess_modal_new|${cat.key}`;

  const modal = new ModalBuilder()
    .setCustomId(customId)
    .setTitle(`${cat.emoji} Menfess: ${cat.label}`.substring(0, 45));

  const recipientInput = new TextInputBuilder()
    .setCustomId('confess_recipient')
    .setLabel(useDraft ? 'Panggilan / Inisial Tambahan (Opsional)' : 'Untuk Siapa? (Opsional)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder(
      useDraft
        ? 'Member yang kamu tag sudah tersimpan! Isi jika mau tambah inisial/panggilan...'
        : 'Contoh: Seseorang di voice chat, Admin, atau kosongkan...'
    )
    .setRequired(false)
    .setMaxLength(80);

  const contentInput = new TextInputBuilder()
    .setCustomId('confess_content')
    .setLabel('Isi Pesan Menfess')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder(cat.desc)
    .setRequired(true)
    .setMinLength(3)
    .setMaxLength(1800);

  const imageInput = new TextInputBuilder()
    .setCustomId('confess_image')
    .setLabel('Link Gambar / GIF Langsung (Opsional)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('https://... (atau gunakan /confess untuk upload gambar)')
    .setRequired(false)
    .setMaxLength(300);

  modal.addComponents(
    new ActionRowBuilder().addComponents(recipientInput),
    new ActionRowBuilder().addComponents(contentInput),
    new ActionRowBuilder().addComponents(imageInput)
  );

  return modal;
}

// ==========================================
// VALIDATION & IMAGE RE-HOSTING
// ==========================================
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

function validateSubmission(guildId, userId, rawText, serverConfig, type = 'post') {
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
  if (text.length < 3) return { ok: false, error: 'Pesan terlalu pendek (minimal 3 karakter).' };
  if (text.length > 1800) return { ok: false, error: 'Pesan terlalu panjang (maksimal 1800 karakter).' };

  const isReply = type === 'reply';
  const cooldownSec = isReply
    ? Math.max(3, Number(serverConfig.confessionReplyCooldownSec) || 15)
    : Math.max(5, Number(serverConfig.confessionCooldownSec) || 60);
  const cdKey = `${guildId}:${userId}:${isReply ? 'reply' : 'post'}`;
  const lastAt = cooldownMap.get(cdKey) || 0;
  const elapsedSec = Math.floor((Date.now() - lastAt) / 1000);
  if (elapsedSec < cooldownSec) {
    return {
      ok: false,
      error: isReply
        ? `⏳ Harap tunggu **${cooldownSec - elapsedSec} detik** lagi sebelum membalas menfess lagi.`
        : `⏳ Harap tunggu **${cooldownSec - elapsedSec} detik** lagi sebelum mengirim menfess baru.`,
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

function toggleTagOptOut(guildId, userId) {
  const cfg = getServerConfig(guildId);
  const optOut = new Set(Array.isArray(cfg.confessionOptOutUsers) ? cfg.confessionOptOutUsers : []);
  let optedOut;
  if (optOut.has(userId)) {
    optOut.delete(userId);
    optedOut = false;
  } else {
    optOut.add(userId);
    optedOut = true;
  }
  updateServerConfig(guildId, { confessionOptOutUsers: Array.from(optOut) });
  return { optedOut };
}

// ==========================================
// STATS & EMBEDS
// ==========================================
function getGuildStats(guildId) {
  const guildEntries = Object.values(store.entries).filter((e) => e && e.guildId === guildId);
  const totalConfessions = store.counters[guildId] || guildEntries.length;
  let totalLikes = 0;
  let totalRelates = 0;
  let totalReplies = 0;
  for (const e of guildEntries) {
    totalLikes += Array.isArray(e.likes) ? e.likes.length : 0;
    totalRelates += Array.isArray(e.relates) ? e.relates.length : 0;
    totalReplies += e.replyCount || 0;
  }
  return { totalConfessions, totalLikes, totalRelates, totalReplies };
}

function getTopConfessions(guildId, limit = 5) {
  return Object.values(store.entries)
    .filter((e) => e && e.guildId === guildId && !e.deleted)
    .sort((a, b) => {
      const scoreA = (a.likes?.length || 0) + (a.relates?.length || 0);
      const scoreB = (b.likes?.length || 0) + (b.relates?.length || 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return (b.replyCount || 0) - (a.replyCount || 0);
    })
    .slice(0, limit);
}

function buildConfessionEmbed(entry) {
  const cat = CONFESSION_CATEGORIES[entry.categoryKey] || CONFESSION_CATEGORIES.random;
  const likesCount = Array.isArray(entry.likes) ? entry.likes.length : 0;
  const relatesCount = Array.isArray(entry.relates) ? entry.relates.length : 0;
  const replyCount = entry.replyCount || 0;

  const targetParts = [];
  if (Array.isArray(entry.taggedUserIds) && entry.taggedUserIds.length > 0) {
    targetParts.push(entry.taggedUserIds.map((id) => `<@${id}>`).join(', '));
  }
  if (entry.recipient) {
    targetParts.push(entry.recipient);
  }

  const recipientHeader = targetParts.length > 0 ? `🎯 **Untuk:** ${targetParts.join(' • ')}\n` : '';
  const senderHeader = entry.anonymous === false && entry.authorId ? `👤 **Dari:** <@${entry.authorId}>\n` : '';
  const topBlock = recipientHeader || senderHeader ? `${recipientHeader}${senderHeader}\n` : '';

  const formattedContent = entry.spoiler ? `||${entry.content}||` : entry.content;
  const body = `${topBlock}>>> ${formattedContent}`;

  const identityNote = entry.anonymous === false ? 'Pengirim Terbuka' : '100% Anonim';
  const embed = new EmbedBuilder()
    .setColor(cat.color)
    .setAuthor({ name: `${cat.emoji} ${cat.label}  •  Menfess #${entry.number}` })
    .setDescription(body)
    .setFooter({
      text: `Menfess #${entry.number} • ❤️ ${likesCount} • 🔥 ${relatesCount} • 💬 ${replyCount} • ${identityNote}`,
    })
    .setTimestamp(entry.createdAt || Date.now());

  if (entry.imageAttachmentName) {
    embed.setImage(`attachment://${entry.imageAttachmentName}`);
  } else if (isValidDirectImageUrl(entry.imageUrl)) {
    embed.setImage(entry.imageUrl);
  }

  return embed;
}

function buildConfessionButtons(entry, allowReplies = true, serverConfig = null) {
  const likesCount = Array.isArray(entry.likes) ? entry.likes.length : 0;
  const relatesCount = Array.isArray(entry.relates) ? entry.relates.length : 0;
  const replyCount = entry.replyCount || 0;

  const buttons = [
    new ButtonBuilder()
      .setCustomId(`confess_btn_like|${entry.number}`)
      .setLabel(`Suka (${likesCount})`)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('❤️'),
    new ButtonBuilder()
      .setCustomId(`confess_btn_relate|${entry.number}`)
      .setLabel(`Relate (${relatesCount})`)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔥'),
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

  const cfg = serverConfig || (entry.guildId ? getServerConfig(entry.guildId) : null);
  const hasSeparatePanel =
    cfg?.confessionPanelChannel &&
    cfg.confessionChannel &&
    cfg.confessionPanelChannel !== cfg.confessionChannel;

  if (hasSeparatePanel && entry.guildId) {
    buttons.push(
      new ButtonBuilder()
        .setLabel('Kirim')
        .setStyle(ButtonStyle.Link)
        .setEmoji('💌')
        .setURL(`https://discord.com/channels/${entry.guildId}/${cfg.confessionPanelChannel}`)
    );
  } else {
    buttons.push(
      new ButtonBuilder()
        .setCustomId('confess_btn_compose')
        .setLabel('Kirim')
        .setStyle(ButtonStyle.Success)
        .setEmoji('💌')
    );
  }

  buttons.push(
    new ButtonBuilder()
      .setCustomId(`confess_btn_report|${entry.number}`)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🚩')
  );

  return [new ActionRowBuilder().addComponents(buttons)];
}

function buildConfessionPanel(guildId = null) {
  const cfg = guildId ? getServerConfig(guildId) : {};
  const stats = guildId ? getGuildStats(guildId) : { totalConfessions: 0, totalLikes: 0, totalRelates: 0, totalReplies: 0 };
  const hasSeparateFeed =
    cfg.confessionChannel &&
    cfg.confessionPanelChannel &&
    cfg.confessionChannel !== cfg.confessionPanelChannel;

  const categoryList = Object.values(CONFESSION_CATEGORIES)
    .map((c) => `${c.emoji} **${c.label}** — ${c.desc}`)
    .join('\n');

  const embed = new EmbedBuilder()
    .setColor('#EC4899')
    .setTitle('💌 Kotak Menfess & Confession 4.0')
    .setDescription(
      'Sampaikan curhatan, pesan untuk crush, titip lagu, atau apresiasi secara **100% anonim** — sekarang bisa **pilih & tag langsung member server** dari panel!\n' +
      (hasSeparateFeed ? `Semua kiriman akan tampil rapi di <#${cfg.confessionChannel}>.\n\n` : '\n') +
      '**🏷️ 8 Pilihan Kategori:**\n' +
      `${categoryList}\n\n` +
      '**✨ Fitur Baru:**\n' +
      '• 🎯 **Pilih Tag Member:** Bisa tag 1–3 member dengan mode **Ping** atau **Senyap**.\n' +
      '• 🎭 **Mode Anonim / Terbuka** & **🙈 Spoiler** untuk pesan sensitif.\n' +
      '• 👑 **Badge Penulis Asli** otomatis saat pengirim membalas di thread menfess-nya sendiri.\n' +
      '• 🔕 **Privasi Tag:** Tidak mau di-tag orang lain? Klik tombol **Privasi Tag** di bawah!'
    )
    .addFields(
      { name: '📨 Total Menfess', value: `**${stats.totalConfessions}** pesan`, inline: true },
      { name: '❤️ & 🔥 Reaksi', value: `**${stats.totalLikes + stats.totalRelates}** reaksi`, inline: true },
      { name: '💬 Total Balasan', value: `**${stats.totalReplies}** balasan`, inline: true }
    )
    .setFooter({ text: 'Pilih kategori di dropdown untuk membuka Studio Menfess (Tag Member + Opsi) • /confess untuk upload gambar' });

  const catSelect = new StringSelectMenuBuilder()
    .setCustomId('confess_select_cat')
    .setPlaceholder('💌 Pilih kategori untuk mulai & pilih member yang mau di-tag...')
    .addOptions(
      Object.values(CONFESSION_CATEGORIES).map((c) =>
        new StringSelectMenuOptionBuilder()
          .setLabel(c.label)
          .setValue(c.key)
          .setDescription(c.desc.substring(0, 95))
          .setEmoji(c.emoji)
      )
    );

  const actionButtons = [
    new ButtonBuilder()
      .setCustomId('confess_btn_compose')
      .setLabel('Tulis & Tag Member')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🎯'),
    new ButtonBuilder()
      .setCustomId('confess_btn_new')
      .setLabel('Kirim Cepat')
      .setStyle(ButtonStyle.Success)
      .setEmoji('⚡'),
    new ButtonBuilder()
      .setCustomId('confess_btn_top')
      .setLabel('Top Menfess')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🏆'),
    new ButtonBuilder()
      .setCustomId('confess_btn_privacy')
      .setLabel('Privasi Tag')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔕'),
  ];

  if (hasSeparateFeed && guildId) {
    actionButtons.push(
      new ButtonBuilder()
        .setLabel('Baca Feed')
        .setStyle(ButtonStyle.Link)
        .setEmoji('📖')
        .setURL(`https://discord.com/channels/${guildId}/${cfg.confessionChannel}`)
    );
  }

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(catSelect),
      new ActionRowBuilder().addComponents(actionButtons),
    ],
  };
}

// ==========================================
// PANEL DEPLOY & SYNC
// ==========================================
async function deployOrRefreshPanel(guild, explicitChannel = null) {
  const cfg = getServerConfig(guild.id);
  const panelChanId = explicitChannel?.id || cfg.confessionPanelChannel || cfg.confessionChannel;
  if (!panelChanId) return { ok: false, error: 'Channel panel/feed Menfess belum dipilih.' };

  const targetChan =
    explicitChannel ||
    guild.channels.cache.get(panelChanId) ||
    (await guild.channels.fetch(panelChanId).catch(() => null));

  if (!targetChan) return { ok: false, error: 'Channel tujuan panel tidak ditemukan.' };

  if (cfg.confessionPanelMessageId) {
    const oldMsg = await targetChan.messages.fetch(cfg.confessionPanelMessageId).catch(() => null);
    if (oldMsg) {
      await oldMsg.delete().catch(() => {});
    }
  }

  const panel = buildConfessionPanel(guild.id);
  const sent = await targetChan
    .send({ embeds: [panel.embed], components: panel.components })
    .catch(() => null);

  if (!sent) return { ok: false, error: `Bot tidak memiliki izin mengirim pesan di <#${targetChan.id}>.` };

  updateServerConfig(guild.id, { confessionPanelMessageId: sent.id });
  return { ok: true, message: sent, channel: targetChan };
}

async function syncPanelAfterPost(guild) {
  const cfg = getServerConfig(guild.id);
  const panelChanId = cfg.confessionPanelChannel || cfg.confessionChannel;
  if (!panelChanId) return;

  const isSeparated = Boolean(cfg.confessionPanelChannel && cfg.confessionPanelChannel !== cfg.confessionChannel);

  if (isSeparated) {
    if (!cfg.confessionPanelMessageId) return;
    const panelChan =
      guild.channels.cache.get(panelChanId) ||
      (await guild.channels.fetch(panelChanId).catch(() => null));
    if (!panelChan) return;

    const existingMsg = await panelChan.messages.fetch(cfg.confessionPanelMessageId).catch(() => null);
    if (!existingMsg) return;

    const panel = buildConfessionPanel(guild.id);
    await existingMsg.edit({ embeds: [panel.embed], components: panel.components }).catch(() => {});
  } else if (cfg.confessionStickyPanel !== false && cfg.confessionPanelMessageId) {
    await deployOrRefreshPanel(guild).catch(() => {});
  }
}

// ==========================================
// STAFF AUDIT LOG & MODERATION
// ==========================================
async function sendStaffAuditLog(guild, serverConfig, { type, confessionNumber, author, content, messageUrl, categoryLabel, reporter }) {
  if (!serverConfig?.confessionLogChannel) return;
  const logChan =
    guild.channels.cache.get(serverConfig.confessionLogChannel) ||
    (await guild.channels.fetch(serverConfig.confessionLogChannel).catch(() => null));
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
    .setFooter({ text: 'Log Moderasi Rahasia • Gunakan tombol di bawah untuk tindakan cepat staf' })
    .setTimestamp();

  const components = [];
  if (!isReply && author?.id) {
    components.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`confess_mod_delete|${confessionNumber}`)
          .setLabel('Hapus Menfess')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('🗑️'),
        new ButtonBuilder()
          .setCustomId(`confess_mod_ban|${author.id}|${confessionNumber}`)
          .setLabel('Blokir Pengirim')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('⛔')
      )
    );
  }

  await logChan.send({ embeds: [embed], components }).catch(() => {});
}

async function deleteConfessionMessage(guild, confessionNumber) {
  const entry = store.entries[`${guild.id}:${confessionNumber}`];
  if (!entry) return { ok: false, error: `Menfess #${confessionNumber} tidak ditemukan di riwayat.` };

  const chan =
    guild.channels.cache.get(entry.channelId) ||
    (await guild.channels.fetch(entry.channelId).catch(() => null));

  if (chan && entry.messageId) {
    const msg = await chan.messages.fetch(entry.messageId).catch(() => null);
    if (msg) await msg.delete().catch(() => {});
  }

  if (entry.threadId) {
    const thread =
      guild.channels.cache.get(entry.threadId) ||
      (await guild.channels.fetch(entry.threadId).catch(() => null));
    if (thread) await thread.delete().catch(() => {});
  }

  entry.deleted = true;
  scheduleSave();
  return { ok: true };
}

// ==========================================
// POST CONFESSION, REACTIONS & REPLIES
// ==========================================
async function postConfession({
  guild,
  author,
  content,
  categoryKey = 'random',
  recipient = null,
  imageUrl = null,
  taggedUserIds = [],
  pingTagged = true,
  anonymous = true,
  spoiler = false,
}) {
  const serverConfig = getServerConfig(guild.id);
  const check = validateSubmission(guild.id, author.id, content, serverConfig, 'post');
  if (!check.ok) return { success: false, error: check.error };

  const targetChannel =
    guild.channels.cache.get(serverConfig.confessionChannel) ||
    (await guild.channels.fetch(serverConfig.confessionChannel).catch(() => null));

  if (!targetChannel) {
    return { success: false, error: 'Channel Feed Menfess tidak ditemukan atau bot tidak memiliki akses.' };
  }

  // Filter tagged users: max 3, unique, exclude bots & opt-out users
  const optOutSet = new Set(Array.isArray(serverConfig.confessionOptOutUsers) ? serverConfig.confessionOptOutUsers : []);
  const uniqueTagIds = [...new Set((Array.isArray(taggedUserIds) ? taggedUserIds : []).filter(Boolean))].slice(0, 3);
  const validTaggedIds = [];
  const skippedOptOutIds = [];

  for (const uid of uniqueTagIds) {
    if (optOutSet.has(uid)) {
      skippedOptOutIds.push(uid);
      continue;
    }
    const member = guild.members.cache.get(uid) || (await guild.members.fetch(uid).catch(() => null));
    if (member && !member.user.bot) {
      validTaggedIds.push(uid);
    }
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
    taggedUserIds: validTaggedIds,
    anonymous: anonymous !== false,
    spoiler: Boolean(spoiler),
    content: check.text,
    imageUrl: null,
    imageAttachmentName,
    likes: [],
    relates: [],
    replyCount: 0,
    deleted: false,
    createdAt: Date.now(),
  };

  const embed = buildConfessionEmbed(entry);
  const components = buildConfessionButtons(entry, serverConfig.confessionAllowReplies !== false, serverConfig);

  const shouldPing = serverConfig.confessionAllowPing !== false && pingTagged !== false && validTaggedIds.length > 0;
  const sendPayload = {
    embeds: [embed],
    components,
    allowedMentions: shouldPing ? { users: validTaggedIds } : { parse: [] },
  };
  if (shouldPing) {
    const mentions = validTaggedIds.map((id) => `<@${id}>`).join(' ');
    sendPayload.content = `💌 *Ada Menfess baru untuk ${mentions}!*`;
  }
  if (imageAttachment) {
    sendPayload.files = [imageAttachment];
  }

  const sent = await targetChannel.send(sendPayload).catch(() => null);
  if (!sent) {
    return { success: false, error: 'Gagal mengirim pesan ke channel Feed Menfess. Periksa izin bot.' };
  }

  entry.messageId = sent.id;
  cooldownMap.set(`${guild.id}:${author.id}:post`, Date.now());
  store.entries[`${guild.id}:${nextNum}`] = entry;

  const keys = Object.keys(store.entries);
  if (keys.length > 500) delete store.entries[keys[0]];
  scheduleSave();

  // Optional DM Notification to tagged members
  if (shouldPing && serverConfig.confessionDmNotify) {
    for (const uid of validTaggedIds) {
      if (uid === author.id) continue;
      const targetUser = guild.members.cache.get(uid)?.user || (await guild.client.users.fetch(uid).catch(() => null));
      if (targetUser) {
        const dmEmbed = new EmbedBuilder()
          .setColor(cat.color)
          .setTitle(`💌 Kamu Di-Tag di Menfess #${nextNum}!`)
          .setDescription(
            `Seseorang baru saja mengirim **${cat.emoji} ${cat.label}** untukmu di **${guild.name}**!\n\n` +
            `🔗 [Klik di sini untuk membaca Menfess #${nextNum}](${sent.url})`
          )
          .setFooter({ text: 'Kamu bisa mematikan tag lewat tombol "Privasi Tag" di panel Menfess server.' })
          .setTimestamp();
        targetUser.send({ embeds: [dmEmbed] }).catch(() => {});
      }
    }
  }

  const tagLogStr = validTaggedIds.length > 0 ? `**Tag:** ${validTaggedIds.map((id) => `<@${id}>`).join(', ')}\n` : '';
  await sendStaffAuditLog(guild, serverConfig, {
    type: 'CONFESSION',
    confessionNumber: nextNum,
    author,
    content: `${tagLogStr}${cleanRecipient ? `**Untuk:** ${cleanRecipient}\n` : ''}${check.text}`,
    messageUrl: sent.url,
    categoryLabel: cat.label,
  });

  syncPanelAfterPost(guild).catch(() => {});

  return {
    success: true,
    number: nextNum,
    messageUrl: sent.url,
    taggedCount: validTaggedIds.length,
    skippedOptOutIds,
  };
}

function toggleReaction(guildId, confessionNumber, userId, type = 'like') {
  const entry = store.entries[`${guildId}:${confessionNumber}`];
  if (!entry) return null;
  const field = type === 'relate' ? 'relates' : 'likes';
  if (!Array.isArray(entry[field])) entry[field] = [];

  const idx = entry[field].indexOf(userId);
  let active;
  if (idx >= 0) {
    entry[field].splice(idx, 1);
    active = false;
  } else {
    entry[field].push(userId);
    active = true;
  }
  scheduleSave();
  return { entry, active, liked: active, count: entry[field].length, likesCount: entry[field].length };
}

function toggleLike(guildId, confessionNumber, userId) {
  return toggleReaction(guildId, confessionNumber, userId, 'like');
}

async function reportConfession({ guild, confessionNumber, reporter }) {
  const serverConfig = getServerConfig(guild.id);
  const entry = store.entries[`${guild.id}:${confessionNumber}`];
  if (!entry) return { success: false, error: `Menfess #${confessionNumber} tidak ditemukan.` };
  if (!serverConfig.confessionLogChannel) {
    return { success: false, error: 'Channel log staf belum diatur oleh admin.' };
  }

  const msgUrl =
    entry.channelId && entry.messageId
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

  const check = validateSubmission(guild.id, author.id, content, serverConfig, 'reply');
  if (!check.ok) return { success: false, error: check.error };

  const entry = store.entries[`${guild.id}:${confessionNumber}`];
  if (!entry || entry.deleted) {
    return { success: false, error: `Menfess #${confessionNumber} tidak ditemukan atau sudah dihapus.` };
  }

  const baseChannel =
    guild.channels.cache.get(entry.channelId) ||
    (await guild.channels.fetch(entry.channelId).catch(() => null));
  if (!baseChannel) return { success: false, error: 'Channel asal Menfess sudah tidak tersedia.' };

  const isOriginalAuthor = entry.authorId && author.id === entry.authorId;
  const replyEmbed = new EmbedBuilder()
    .setColor(isOriginalAuthor ? '#F59E0B' : '#38BDF8')
    .setAuthor({
      name: isOriginalAuthor
        ? `👑 Penulis Asli (Anonim)  •  Menfess #${confessionNumber}`
        : `💬 Balasan Anonim  •  Menfess #${confessionNumber}`,
    })
    .setDescription(`>>> ${check.text}`)
    .setFooter({
      text: isOriginalAuthor
        ? 'Balasan dari pengirim asli Menfess ini • Identitas tetap dirahasiakan'
        : 'Identitas pembalas dirahasiakan',
    })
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
      thread =
        parentMsg.thread ||
        (await parentMsg
          .startThread({
            name: `💬 Diskusi Menfess #${confessionNumber}`,
            autoArchiveDuration: 1440,
          })
          .catch(() => null));
      if (thread) {
        entry.threadId = thread.id;
      }
    }

    if (thread) {
      sent = await thread
        .send({
          embeds: [replyEmbed],
          components: [replyRow],
          allowedMentions: { parse: [] },
        })
        .catch(() => null);
    }
  } catch (_) {}

  if (!sent) {
    sent = await baseChannel
      .send({
        embeds: [replyEmbed],
        components: [replyRow],
        reply: { messageReference: entry.messageId, failIfNotExists: false },
        allowedMentions: { parse: [] },
      })
      .catch(() => null);
  }

  if (!sent) return { success: false, error: 'Gagal mengirim balasan anonim.' };

  entry.replyCount = (entry.replyCount || 0) + 1;
  cooldownMap.set(`${guild.id}:${author.id}:reply`, Date.now());
  scheduleSave();

  if (parentMsg) {
    await parentMsg
      .edit({
        embeds: [buildConfessionEmbed(entry)],
        components: buildConfessionButtons(entry, serverConfig.confessionAllowReplies !== false, serverConfig),
      })
      .catch(() => {});
  }

  await sendStaffAuditLog(guild, serverConfig, {
    type: 'REPLY',
    confessionNumber,
    author,
    content: check.text,
    messageUrl: sent.url,
    categoryLabel: isOriginalAuthor ? `Balasan OP #${confessionNumber}` : `Balasan #${confessionNumber}`,
  });

  return { success: true, number: confessionNumber, messageUrl: sent.url };
}

function getEntry(guildId, confessionNumber) {
  return store.entries[`${guildId}:${confessionNumber}`] || null;
}

function clearCooldown(guildId, userId) {
  cooldownMap.delete(`${guildId}:${userId}:post`);
  cooldownMap.delete(`${guildId}:${userId}:reply`);
}

module.exports = {
  CONFESSION_CATEGORIES,
  getOrCreateDraft,
  getDraft,
  updateDraft,
  clearDraft,
  buildConfessionComposer,
  buildConfessionModal,
  validateSubmission,
  toggleTagOptOut,
  getGuildStats,
  getTopConfessions,
  buildConfessionEmbed,
  buildConfessionButtons,
  buildConfessionPanel,
  deployOrRefreshPanel,
  deleteConfessionMessage,
  postConfession,
  postConfessionReply,
  toggleReaction,
  toggleLike,
  reportConfession,
  getEntry,
  clearCooldown,
  flushConfessionsSync,
};
