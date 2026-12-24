const fs = require('fs');
const path = require('path');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const { detectPhishingLink, detectBadword } = require('./security/autoModEngine.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const CONFESSIONS_FILE = path.join(DATA_DIR, 'confessions.json');

// Kategori menfess dengan warna & emoji khusus
const CONFESSION_CATEGORIES = {
  curhat: { label: 'Curhat', emoji: '💭', color: '#6366F1' },
  rahasia: { label: 'Rahasia', emoji: '🤫', color: '#8B5CF6' },
  crush: { label: 'Crush / Romansa', emoji: '💌', color: '#EC4899' },
  apresiasi: { label: 'Apresiasi', emoji: '🌟', color: '#10B981' },
  random: { label: 'Random / Santai', emoji: '🎲', color: '#F59E0B' },
};

// State tersimpan: { counters: { guildId: number }, entries: { `${guildId}:${num}`: { ... } } }
let store = { counters: {}, entries: {} };
let saveTimer = null;
// Cooldown per user: `${guildId}:${userId}` -> timestamp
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

/**
 * Validasi keamanan & kelayakan sebelum mengirim menfess/balasan
 */
function validateSubmission(guildId, userId, rawText, serverConfig) {
  if (!serverConfig?.confessionEnabled || !serverConfig.confessionChannel) {
    return {
      ok: false,
      error: 'Fitur Menfess/Confession belum diaktifkan di server ini. Hubungi admin untuk menjalankan `/setup confession aksi:set`.',
    };
  }

  const banned = Array.isArray(serverConfig.confessionBannedUsers) ? serverConfig.confessionBannedUsers : [];
  if (banned.includes(userId)) {
    return {
      ok: false,
      error: '⛔ Anda sedang diblokir dari fitur Menfess oleh staf server.',
    };
  }

  const text = String(rawText || '').trim();
  if (text.length < 3) {
    return { ok: false, error: 'Pesan menfess terlalu pendek (minimal 3 karakter).' };
  }
  if (text.length > 1800) {
    return { ok: false, error: 'Pesan menfess terlalu panjang (maksimal 1800 karakter).' };
  }

  // Cek cooldown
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

  // Filter phishing/scam
  const phish = detectPhishingLink(text);
  if (phish.matched) {
    return { ok: false, error: '🚨 Pesan ditolak karena mengandung tautan mencurigakan/phishing.' };
  }

  // Filter badwords jika aktif di server
  if (serverConfig.antiBadwords) {
    const bad = detectBadword(text, serverConfig.badwordsList);
    if (bad.matched) {
      return { ok: false, error: '🚫 Pesan ditolak karena mengandung kata yang dilarang di server ini.' };
    }
  }

  // Sanitasi mention berbahaya (@everyone / @here)
  const sanitized = text
    .replace(/@everyone/gi, '@\u200beveryone')
    .replace(/@here/gi, '@\u200bhere');

  return { ok: true, text: sanitized };
}

/**
 * Mengirim log rahasia ke channel staf untuk keamanan & anti-abuse
 */
async function sendStaffAuditLog(guild, serverConfig, { type, confessionNumber, author, content, messageUrl, categoryLabel }) {
  if (!serverConfig?.confessionLogChannel) return;
  const logChan = guild.channels.cache.get(serverConfig.confessionLogChannel);
  if (!logChan) return;

  const isReply = type === 'REPLY';
  const embed = new EmbedBuilder()
    .setColor(isReply ? '#3B82F6' : '#EC4899')
    .setTitle(isReply ? `🕵️ Log Balasan Menfess #${confessionNumber}` : `🕵️ Log Pengirim Menfess #${confessionNumber}`)
    .setDescription(content.substring(0, 1500))
    .addFields(
      { name: '👤 Pengirim Asli (Rahasia Staf)', value: `${author} (\`${author.tag}\`)\nID: \`${author.id}\``, inline: true },
      { name: '🏷️ Kategori', value: categoryLabel || 'Menfess', inline: true },
      { name: '🔗 Tautan', value: messageUrl ? `[Lihat Pesan](${messageUrl})` : '-', inline: true }
    )
    .setFooter({ text: 'Log Moderasi Rahasia • Jangan disebarkan ke publik kecuali kasus pelanggaran' })
    .setTimestamp();

  await logChan.send({ embeds: [embed] }).catch(() => {});
}

/**
 * Membangun panel tombol utama untuk ditaruh di channel menfess
 */
function buildConfessionPanel() {
  const embed = new EmbedBuilder()
    .setColor('#EC4899')
    .setTitle('💌 Kotak Menfess & Confession Anonim')
    .setDescription(
      'Ingin curhat, kirim salam, atau menyampaikan sesuatu secara **100% anonim**?\n' +
      'Klik tombol di bawah atau gunakan perintah `/confess`!\n\n' +
      '• 🔒 Identitas pengirim disembunyikan sepenuhnya dari publik.\n' +
      '• 💬 Member lain bisa membalas secara anonim lewat tombol **Balas Anonim**.\n' +
      '• 🛡️ Tetap patuhi aturan server (anti-SARA, anti-doxxing, anti-phishing).'
    )
    .setFooter({ text: 'Klik tombol di bawah untuk mulai menulis menfess' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('confess_btn_new')
      .setLabel('Kirim Menfess Anonim')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('💌')
  );

  return { embed, components: [row] };
}

/**
 * Mempublikasikan menfess baru secara anonim
 */
async function postConfession({ guild, author, content, categoryKey = 'random', imageUrl = null }) {
  const serverConfig = getServerConfig(guild.id);
  const check = validateSubmission(guild.id, author.id, content, serverConfig);
  if (!check.ok) return { success: false, error: check.error };

  const targetChannel =
    guild.channels.cache.get(serverConfig.confessionChannel) ||
    (await guild.channels.fetch(serverConfig.confessionChannel).catch(() => null));

  if (!targetChannel) {
    return { success: false, error: 'Channel Menfess tidak ditemukan atau bot tidak memiliki akses.' };
  }

  const nextNum = (store.counters[guild.id] || 0) + 1;
  store.counters[guild.id] = nextNum;

  const cat = CONFESSION_CATEGORIES[categoryKey] || CONFESSION_CATEGORIES.random;

  const embed = new EmbedBuilder()
    .setColor(cat.color)
    .setTitle(`${cat.emoji} Menfess Anonim #${nextNum}`)
    .setDescription(check.text)
    .addFields({ name: 'Kategori', value: `${cat.emoji} ${cat.label}`, inline: true })
    .setFooter({ text: `Menfess #${nextNum} • Identitas dirahasiakan` })
    .setTimestamp();

  if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
    embed.setImage(imageUrl);
  }

  const buttons = [
    new ButtonBuilder()
      .setCustomId('confess_btn_new')
      .setLabel('Kirim Menfess')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('💌'),
  ];

  if (serverConfig.confessionAllowReplies !== false) {
    buttons.push(
      new ButtonBuilder()
        .setCustomId(`confess_btn_reply|${nextNum}`)
        .setLabel('Balas Anonim')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('💬')
    );
  }

  const row = new ActionRowBuilder().addComponents(buttons);

  const sent = await targetChannel.send({
    embeds: [embed],
    components: [row],
    allowedMentions: { parse: [] },
  }).catch(() => null);

  if (!sent) {
    return { success: false, error: 'Gagal mengirim pesan ke channel Menfess. Periksa izin bot.' };
  }

  cooldownMap.set(`${guild.id}:${author.id}`, Date.now());

  store.entries[`${guild.id}:${nextNum}`] = {
    number: nextNum,
    guildId: guild.id,
    channelId: targetChannel.id,
    messageId: sent.id,
    threadId: null,
    authorId: author.id,
    category: cat.label,
    createdAt: Date.now(),
  };

  // Jaga ukuran cache entries maksimal 500 terbaru
  const keys = Object.keys(store.entries);
  if (keys.length > 500) {
    delete store.entries[keys[0]];
  }
  scheduleSave();

  await sendStaffAuditLog(guild, serverConfig, {
    type: 'CONFESSION',
    confessionNumber: nextNum,
    author,
    content: check.text,
    messageUrl: sent.url,
    categoryLabel: cat.label,
  });

  return { success: true, number: nextNum, messageUrl: sent.url };
}

/**
 * Mempublikasikan balasan anonim untuk menfess tertentu (otomatis di Thread jika didukung)
 */
async function postConfessionReply({ guild, author, confessionNumber, content }) {
  const serverConfig = getServerConfig(guild.id);
  if (serverConfig.confessionAllowReplies === false) {
    return { success: false, error: 'Fitur balasan anonim sedang dinonaktifkan di server ini.' };
  }

  const check = validateSubmission(guild.id, author.id, content, serverConfig);
  if (!check.ok) return { success: false, error: check.error };

  const entryKey = `${guild.id}:${confessionNumber}`;
  const entry = store.entries[entryKey];
  if (!entry) {
    return { success: false, error: `Menfess #${confessionNumber} tidak ditemukan atau sudah terlalu lama.` };
  }

  const baseChannel =
    guild.channels.cache.get(entry.channelId) ||
    (await guild.channels.fetch(entry.channelId).catch(() => null));
  if (!baseChannel) {
    return { success: false, error: 'Channel asal Menfess sudah tidak tersedia.' };
  }

  const replyEmbed = new EmbedBuilder()
    .setColor('#38BDF8')
    .setTitle(`💬 Balasan Anonim • Menfess #${confessionNumber}`)
    .setDescription(check.text)
    .setFooter({ text: 'Identitas pembalas dirahasiakan' })
    .setTimestamp();

  const replyRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`confess_btn_reply|${confessionNumber}`)
      .setLabel('Balas Anonim Lagi')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('💬')
  );

  let sent = null;

  // Coba kirim ke Thread milik menfess agar channel utama tetap rapi
  try {
    let thread = entry.threadId
      ? guild.channels.cache.get(entry.threadId) || (await guild.channels.fetch(entry.threadId).catch(() => null))
      : null;

    if (!thread) {
      const parentMsg = await baseChannel.messages.fetch(entry.messageId).catch(() => null);
      if (parentMsg && typeof parentMsg.startThread === 'function') {
        thread = parentMsg.thread || (await parentMsg.startThread({
          name: `💬 Diskusi Menfess #${confessionNumber}`,
          autoArchiveDuration: 1440,
        }).catch(() => null));
        if (thread) {
          entry.threadId = thread.id;
          scheduleSave();
        }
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

  // Fallback jika thread tidak bisa dibuat: kirim reply biasa ke channel
  if (!sent) {
    sent = await baseChannel.send({
      embeds: [replyEmbed],
      components: [replyRow],
      reply: { messageReference: entry.messageId, failIfNotExists: false },
      allowedMentions: { parse: [] },
    }).catch(() => null);
  }

  if (!sent) {
    return { success: false, error: 'Gagal mengirim balasan anonim.' };
  }

  cooldownMap.set(`${guild.id}:${author.id}`, Date.now());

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

function clearCooldown(guildId, userId) {
  cooldownMap.delete(`${guildId}:${userId}`);
}

module.exports = {
  CONFESSION_CATEGORIES,
  validateSubmission,
  buildConfessionPanel,
  postConfession,
  postConfessionReply,
  clearCooldown,
};
