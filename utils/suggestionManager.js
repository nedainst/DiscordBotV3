const fs = require('fs');
const path = require('path');
const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const SUGGESTIONS_FILE = path.join(DATA_DIR, 'suggestions.json');
const SUGGESTIONS_BAK = path.join(DATA_DIR, 'suggestions.json.bak');

let suggestionsCache = null;

const SafeLRUCache = require('./safeLRUCache.js');

// In-memory Cooldown Tracker: Bounded LRU (maksimal 500 entri, TTL 60 detik - Anti Memory Leak)
const suggestionCooldowns = new SafeLRUCache({ maxSize: 500, ttlMs: 60000 });

function checkSuggestionCooldown(guildId, userId, cooldownSec = 30) {
  if (!cooldownSec || cooldownSec <= 0) return { onCooldown: false, remainingSec: 0 };
  const key = `${guildId}:${userId}`;
  const lastTime = suggestionCooldowns.get(key);
  if (!lastTime) return { onCooldown: false, remainingSec: 0 };

  const elapsedSec = (Date.now() - lastTime) / 1000;
  if (elapsedSec < cooldownSec) {
    return {
      onCooldown: true,
      remainingSec: Math.ceil(cooldownSec - elapsedSec),
    };
  }
  return { onCooldown: false, remainingSec: 0 };
}

function setSuggestionCooldown(guildId, userId) {
  const key = `${guildId}:${userId}`;
  suggestionCooldowns.set(key, Date.now());
}

// Helper: Fetch Channel Aman dengan Fallback Cache & Fetch
async function getGuildChannel(guild, channelId) {
  if (!guild || !channelId) return null;
  return (
    guild.channels.cache.get(channelId) ||
    (await guild.channels.fetch(channelId).catch(() => null))
  );
}

// Helper: Fetch Message Aman
async function fetchChannelMessage(channel, messageId) {
  if (!channel || !messageId) return null;
  try {
    return (
      channel.messages.cache.get(messageId) ||
      (await channel.messages.fetch(messageId).catch(() => null))
    );
  } catch {
    return null;
  }
}

// Helper: Validasi URL Gambar
function isValidImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/\s/.test(trimmed)) return false;
  return true;
}

function loadSuggestions() {
  if (suggestionsCache !== null) return suggestionsCache;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(SUGGESTIONS_FILE)) {
      fs.writeFileSync(SUGGESTIONS_FILE, JSON.stringify({ counter: 0, list: {} }, null, 2), 'utf-8');
      suggestionsCache = { counter: 0, list: {} };
    } else {
      const raw = fs.readFileSync(SUGGESTIONS_FILE, 'utf-8');
      if (!raw.trim() && fs.existsSync(SUGGESTIONS_BAK)) {
        suggestionsCache = JSON.parse(fs.readFileSync(SUGGESTIONS_BAK, 'utf-8') || '{"counter":0,"list":{}}');
      } else {
        suggestionsCache = JSON.parse(raw || '{"counter":0,"list":{}}');
      }
      if (!suggestionsCache.counter) suggestionsCache.counter = 0;
      if (!suggestionsCache.list) suggestionsCache.list = {};

      // Normalisasi setiap entri agar kompatibel dan aman dari tabrakan counter
      let maxId = suggestionsCache.counter;
      for (const id in suggestionsCache.list) {
        const item = suggestionsCache.list[id];
        if (!Array.isArray(item.upvotes)) item.upvotes = [];
        if (!Array.isArray(item.downvotes)) item.downvotes = [];
        if (item.status === 'pending') item.status = 'review';
        if (item.isAnonymous === undefined) item.isAnonymous = false;
        if (item.imageUrl === undefined) item.imageUrl = null;
        if (item.threadId === undefined) item.threadId = null;
        if (item.staffThreadId === undefined) item.staffThreadId = null;

        const numId = parseInt(id, 10);
        if (!isNaN(numId) && numId > maxId) {
          maxId = numId;
        }
      }
      suggestionsCache.counter = maxId;
    }
  } catch (err) {
    console.error('[SUGGESTION STORAGE ERROR]', err);
    if (fs.existsSync(SUGGESTIONS_BAK)) {
      try {
        suggestionsCache = JSON.parse(fs.readFileSync(SUGGESTIONS_BAK, 'utf-8') || '{"counter":0,"list":{}}');
      } catch (_) {
        suggestionsCache = { counter: 0, list: {} };
      }
    } else {
      suggestionsCache = { counter: 0, list: {} };
    }
  }
  return suggestionsCache;
}

let suggestionSaveTimeout = null;

function scheduleSaveSuggestions() {
  if (suggestionSaveTimeout) clearTimeout(suggestionSaveTimeout);
  suggestionSaveTimeout = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
      }
      const dataStr = JSON.stringify(suggestionsCache || { counter: 0, list: {} }, null, 2);
      await fs.promises.writeFile(SUGGESTIONS_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(SUGGESTIONS_BAK, dataStr, 'utf-8').catch(() => {});
    } catch (err) {
      console.error('[ASYNC SAVE SUGGESTIONS ERROR]', err);
    }
  }, 150);
}

function saveSuggestions() {
  scheduleSaveSuggestions();
}

function flushSuggestionsSync() {
  if (suggestionSaveTimeout) {
    clearTimeout(suggestionSaveTimeout);
    suggestionSaveTimeout = null;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const dataStr = JSON.stringify(suggestionsCache || { counter: 0, list: {} }, null, 2);
    fs.writeFileSync(SUGGESTIONS_FILE, dataStr, 'utf-8');
    fs.writeFileSync(SUGGESTIONS_BAK, dataStr, 'utf-8');
  } catch (err) {
    console.error('[FLUSH SUGGESTIONS ERROR]', err);
  }
}

function createSuggestion(data) {
  const store = loadSuggestions();
  store.counter += 1;
  const sugId = String(store.counter);

  const cleanImageUrl = isValidImageUrl(data.imageUrl) ? data.imageUrl.trim() : null;

  store.list[sugId] = {
    id: sugId,
    messageId: data.messageId || null,
    channelId: data.channelId || null,
    staffMessageId: data.staffMessageId || null,
    staffChannelId: data.staffChannelId || null,
    threadId: data.threadId || null,
    staffThreadId: data.staffThreadId || null,
    guildId: data.guildId,
    authorId: data.authorId,
    authorTag: data.authorTag || 'User',
    authorAvatar: data.authorAvatar || null,
    isAnonymous: Boolean(data.isAnonymous),
    title: (data.title || '').trim().slice(0, 100),
    description: (data.description || '').trim().slice(0, 2000),
    category: data.category || 'Umum',
    priority: data.priority || 'normal', // 'normal', 'important', 'urgent'
    imageUrl: cleanImageUrl,
    upvotes: [],
    downvotes: [],
    status: data.status || 'review', // 'review', 'voting', 'considered', 'accepted', 'implemented', 'rejected', 'duplicate'
    moderatorNote: null,
    moderatorId: null,
    reviewedBy: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  saveSuggestions();
  return store.list[sugId];
}

function getSuggestion(sugId) {
  const store = loadSuggestions();
  return store.list[String(sugId)] || null;
}

function updateSuggestion(sugId, updates) {
  const store = loadSuggestions();
  const idStr = String(sugId);
  if (!store.list[idStr]) return null;

  if (updates.imageUrl !== undefined && !isValidImageUrl(updates.imageUrl)) {
    updates.imageUrl = null;
  }

  store.list[idStr] = {
    ...store.list[idStr],
    ...updates,
    updatedAt: Date.now(),
  };

  saveSuggestions();
  return store.list[idStr];
}

function deleteSuggestion(sugId) {
  const store = loadSuggestions();
  const idStr = String(sugId);
  if (!store.list[idStr]) return false;
  delete store.list[idStr];
  saveSuggestions();
  return true;
}

function voteSuggestion(sugId, userId, type, options = {}) {
  const sug = getSuggestion(sugId);
  if (!sug) return null;

  // Proteksi: Voting hanya diizinkan saat status 'voting'
  if (['accepted', 'rejected', 'implemented', 'duplicate'].includes(sug.status)) {
    return { error: 'closed', status: sug.status, sug };
  }
  if (sug.status === 'review') {
    return { error: 'review', status: sug.status, sug };
  }

  // Proteksi: Cegah author vote diri sendiri jika diaktifkan
  if (options.preventSelfVote && sug.authorId === userId) {
    return { error: 'self_vote', sug };
  }

  if (!Array.isArray(sug.upvotes)) sug.upvotes = [];
  if (!Array.isArray(sug.downvotes)) sug.downvotes = [];

  let resultAction = 'none';

  if (type === 'up') {
    const hadDown = sug.downvotes.includes(userId);
    sug.downvotes = sug.downvotes.filter((id) => id !== userId);

    if (sug.upvotes.includes(userId)) {
      // Batalkan upvote
      sug.upvotes = sug.upvotes.filter((id) => id !== userId);
      resultAction = 'unvoted_up';
    } else {
      // Berikan upvote
      sug.upvotes.push(userId);
      resultAction = hadDown ? 'switched_to_up' : 'upvoted';
    }
  } else if (type === 'down') {
    const hadUp = sug.upvotes.includes(userId);
    sug.upvotes = sug.upvotes.filter((id) => id !== userId);

    if (sug.downvotes.includes(userId)) {
      // Batalkan downvote
      sug.downvotes = sug.downvotes.filter((id) => id !== userId);
      resultAction = 'unvoted_down';
    } else {
      // Berikan downvote
      sug.downvotes.push(userId);
      resultAction = hadUp ? 'switched_to_down' : 'downvoted';
    }
  }

  saveSuggestions();
  sug._lastAction = resultAction;
  return sug;
}

function getVotersBreakdown(sugId) {
  const sug = getSuggestion(sugId);
  if (!sug) return null;

  const upvotes = Array.isArray(sug.upvotes) ? sug.upvotes : [];
  const downvotes = Array.isArray(sug.downvotes) ? sug.downvotes : [];
  const total = upvotes.length + downvotes.length;
  const score = upvotes.length - downvotes.length;
  const upPercent = total > 0 ? Math.round((upvotes.length / total) * 100) : 0;
  const downPercent = total > 0 ? 100 - upPercent : 0;

  return {
    upvotes,
    downvotes,
    total,
    score,
    upPercent,
    downPercent,
  };
}

function getSuggestionsByGuild(guildId, options = {}) {
  const store = loadSuggestions();
  let list = Object.values(store.list).filter((s) => s.guildId === guildId);

  if (options.status) {
    list = list.filter((s) => s.status === options.status);
  }
  if (options.category) {
    list = list.filter((s) => s.category?.toLowerCase() === options.category.toLowerCase());
  }
  if (options.authorId) {
    list = list.filter((s) => s.authorId === options.authorId);
  }

  // Default urutan terbaru di atas
  list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  if (options.limit && typeof options.limit === 'number') {
    const page = options.page || 1;
    const start = (page - 1) * options.limit;
    return list.slice(start, start + options.limit);
  }

  return list;
}

function getSuggestionsByUser(guildId, userId) {
  return getSuggestionsByGuild(guildId, { authorId: userId });
}

function getSuggestionStats(guildId) {
  const all = getSuggestionsByGuild(guildId);
  const total = all.length;

  let reviewCount = 0;
  let votingCount = 0;
  let acceptedCount = 0;
  let implementedCount = 0;
  let rejectedCount = 0;
  let consideredCount = 0;
  let duplicateCount = 0;

  const categoryMap = {};

  for (const s of all) {
    if (s.status === 'review' || s.status === 'pending') reviewCount++;
    else if (s.status === 'voting') votingCount++;
    else if (s.status === 'accepted') acceptedCount++;
    else if (s.status === 'implemented') implementedCount++;
    else if (s.status === 'rejected') rejectedCount++;
    else if (s.status === 'considered') consideredCount++;
    else if (s.status === 'duplicate') duplicateCount++;

    const cat = s.category || 'Umum';
    categoryMap[cat] = (categoryMap[cat] || 0) + 1;
  }

  // Top 5 Most Upvoted
  const topUpvoted = [...all]
    .sort((a, b) => ((b.upvotes?.length || 0) - (b.downvotes?.length || 0)) - ((a.upvotes?.length || 0) - (a.downvotes?.length || 0)))
    .slice(0, 5);

  return {
    total,
    reviewCount,
    votingCount,
    acceptedCount,
    implementedCount,
    rejectedCount,
    consideredCount,
    duplicateCount,
    categoryMap,
    topUpvoted,
  };
}

function buildProgressBar(upCount, downCount, threshold = 5) {
  const total = upCount + downCount;
  const netScore = upCount - downCount;
  const scorePrefix = netScore > 0 ? `+${netScore}` : `${netScore}`;

  const targetHint =
    threshold > 0
      ? upCount >= threshold
        ? '⭐ **POPULER**'
        : `🎯 \`${upCount}/${threshold}\` menuju Populer`
      : '';

  if (total === 0) {
    return `⬛⬛⬛⬛⬛⬛⬛⬛⬛⬛ **0%** *(Belum ada suara)*${targetHint ? `\n${targetHint}` : ''}`;
  }

  const percentage = Math.round((upCount / total) * 100);
  const filledBlocks = Math.min(10, Math.max(0, Math.round((percentage / 100) * 10)));
  const emptyBlocks = 10 - filledBlocks;

  const filledStr = '🟩'.repeat(filledBlocks);
  const emptyStr = '🟥'.repeat(emptyBlocks);

  return `${filledStr}${emptyStr} **${percentage}%** *(👍 ${upCount} • 👎 ${downCount} | Skor: \`${scorePrefix}\`)*${targetHint ? `\n${targetHint}` : ''}`;
}

function getCategoryEmoji(category) {
  switch (category) {
    case 'Fitur Bot':
      return '🤖';
    case 'Event':
      return '🎉';
    case 'Server':
      return '📁';
    case 'Kritik & Keluhan':
      return '⚠️';
    case 'Website & Sosmed':
      return '🌐';
    default:
      return '💡';
  }
}

function generateSuggestionEmbed(sug, options = {}) {
  const viewerIsStaff = Boolean(options.viewerIsStaff);
  const threshold = options.threshold !== undefined ? Number(options.threshold) : 5;

  const upCount = Array.isArray(sug.upvotes) ? sug.upvotes.length : 0;
  const downCount = Array.isArray(sug.downvotes) ? sug.downvotes.length : 0;

  let statusLabel = '🗳️ Sedang Berlangsung (Voting Publik)';
  let embedColor = '#38BDF8'; // Sky Blue

  if (sug.status === 'review' || sug.status === 'pending') {
    statusLabel = '⏳ Menunggu Tinjauan Staf';
    embedColor = '#8B5CF6'; // Violet
  } else if (sug.status === 'accepted') {
    statusLabel = '🟢 Disetujui & Diterima';
    embedColor = '#10B981'; // Emerald
  } else if (sug.status === 'implemented') {
    statusLabel = '🚀 Selesai Diimplementasikan (Rilis)';
    embedColor = '#06B6D4'; // Cyan
  } else if (sug.status === 'rejected') {
    statusLabel = '🔴 Ditolak';
    embedColor = '#EF4444'; // Red
  } else if (sug.status === 'considered') {
    statusLabel = '🟡 Sedang Dipertimbangkan';
    embedColor = '#F59E0B'; // Amber
  } else if (sug.status === 'duplicate') {
    statusLabel = '📑 Duplikat Ide Sebelumnya';
    embedColor = '#6B7280'; // Gray
  }

  const progressBar = buildProgressBar(upCount, downCount, threshold);
  const isPopular = threshold > 0 && upCount >= threshold;

  // Format author info with anonymity respect
  let authorFieldText = `<@${sug.authorId}> (\`${sug.authorTag || 'User'}\`)`;
  let authorHeaderName = sug.authorTag || 'Anggota Server';
  let authorHeaderIcon = sug.authorAvatar || undefined;

  if (sug.isAnonymous) {
    if (viewerIsStaff) {
      authorFieldText = `<@${sug.authorId}> (\`${sug.authorTag || 'User'}\`) *(🕵️ Mode Anonim)*`;
      authorHeaderName = `${sug.authorTag || 'User'} (Mode Anonim)`;
    } else {
      authorFieldText = '🕵️ *Anggota Anonim* *(Disamarkan demi privasi)*';
      authorHeaderName = 'Anggota Anonim';
      authorHeaderIcon = undefined;
    }
  }

  const catEmoji = getCategoryEmoji(sug.category);
  const priorityMap = {
    normal: '🟢 Ringan',
    important: '🟡 Penting',
    urgent: '🔴 Mendesak',
  };
  const priorityBadge = priorityMap[sug.priority] || null;
  const titleStar = isPopular ? ' ⭐' : '';
  const safeDesc = String(sug.description || '')
    .replace(/@everyone/gi, '@\u200beveryone')
    .replace(/@here/gi, '@\u200bhere');

  const embed = new EmbedBuilder()
    .setColor(embedColor)
    .setAuthor({
      name: `Saran & Kritik #${sug.id} • ${authorHeaderName}`,
      iconURL: authorHeaderIcon,
    })
    .setTitle(`${catEmoji} ${sug.title}${titleStar}`)
    .setDescription(`>>> ${safeDesc}`)
    .addFields(
      { name: '👤 Pengusul', value: authorFieldText, inline: true },
      {
        name: '🏷️ Kategori',
        value: `${catEmoji} \`${sug.category || 'Umum'}\`${priorityBadge ? ` • ${priorityBadge}` : ''}`,
        inline: true,
      },
      { name: '📌 Status', value: `**${statusLabel}**`, inline: true },
      {
        name: isPopular ? '🌟 Dukungan Komunitas (Populer!)' : '📊 Dukungan Komunitas',
        value: `${progressBar}`,
        inline: false,
      }
    )
    .setTimestamp(sug.createdAt);

  if (sug.threadId) {
    embed.addFields({
      name: '💬 Ruang Diskusi',
      value: `Diskusikan ide ini bersama member lain di <#${sug.threadId}>`,
      inline: false,
    });
  }

  if (sug.moderatorNote) {
    const modWho = sug.moderatorId ? `<@${sug.moderatorId}>` : 'Staf Server';
    const decidedText = sug.decidedAt ? ` • <t:${Math.floor(sug.decidedAt / 1000)}:R>` : '';
    embed.addFields({
      name: '📝 Tanggapan Resmi Staf',
      value: `> ${sug.moderatorNote.split('\n').join('\n> ')}\n└ *Oleh ${modWho}${decidedText}*`,
      inline: false,
    });
  }

  // Footer text
  if (sug.status === 'accepted' || sug.status === 'implemented') {
    embed.setFooter({ text: '🎉 Usulan ini telah resmi diterima! Pemungutan suara ditutup.' });
  } else if (sug.status === 'rejected' || sug.status === 'duplicate') {
    embed.setFooter({ text: '🔒 Usulan ini telah ditutup oleh tim staf.' });
  } else if (sug.status === 'considered') {
    embed.setFooter({ text: '🟡 Usulan sedang dalam kajian lebih lanjut oleh manajemen server.' });
  } else {
    embed.setFooter({ text: 'Klik 👍 Setuju atau 👎 Menolak di bawah (Klik lagi untuk membatalkan suara).' });
  }

  // Thumbnail handling
  if (!sug.isAnonymous && sug.authorAvatar) {
    embed.setThumbnail(sug.authorAvatar);
  }

  // Image attachment
  if (sug.imageUrl && isValidImageUrl(sug.imageUrl)) {
    embed.setImage(sug.imageUrl);
  }

  return embed;
}

function generateSuggestionButtons(sugId, status = 'voting', upCount = 0, downCount = 0) {
  const isClosed = status === 'accepted' || status === 'implemented' || status === 'rejected' || status === 'duplicate';

  let statusBtnLabel = 'Keputusan Staf';
  let statusBtnEmoji = '⚖️';
  let statusBtnStyle = ButtonStyle.Secondary;

  if (status === 'accepted') {
    statusBtnLabel = 'Diterima';
    statusBtnEmoji = '🟢';
    statusBtnStyle = ButtonStyle.Success;
  } else if (status === 'implemented') {
    statusBtnLabel = 'Dirilis';
    statusBtnEmoji = '🚀';
    statusBtnStyle = ButtonStyle.Success;
  } else if (status === 'rejected') {
    statusBtnLabel = 'Ditolak';
    statusBtnEmoji = '🔴';
    statusBtnStyle = ButtonStyle.Danger;
  } else if (status === 'considered') {
    statusBtnLabel = 'Dipertimbangkan';
    statusBtnEmoji = '🟡';
    statusBtnStyle = ButtonStyle.Primary;
  } else if (status === 'duplicate') {
    statusBtnLabel = 'Duplikat';
    statusBtnEmoji = '📑';
    statusBtnStyle = ButtonStyle.Secondary;
  }

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`btn_sug_vote|${sugId}|up`)
      .setLabel(`Setuju (${upCount})`)
      .setStyle(ButtonStyle.Success)
      .setEmoji('👍')
      .setDisabled(isClosed),
    new ButtonBuilder()
      .setCustomId(`btn_sug_vote|${sugId}|down`)
      .setLabel(`Menolak (${downCount})`)
      .setStyle(ButtonStyle.Danger)
      .setEmoji('👎')
      .setDisabled(isClosed),
    new ButtonBuilder()
      .setCustomId(`btn_sug_voters|${sugId}`)
      .setLabel('Pemilih')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('👥'),
    new ButtonBuilder()
      .setCustomId(`btn_sug_decision|${sugId}`)
      .setLabel(statusBtnLabel)
      .setStyle(statusBtnStyle)
      .setEmoji(statusBtnEmoji)
  );

  return [row];
}

function generateStaffReviewEmbed(sug) {
  let statusBadge = '⏳ Menunggu Tinjauan Staf';
  let embedColor = '#8B5CF6';

  if (sug.status === 'voting') {
    statusBadge = `🗳️ Sedang Voting Publik di <#${sug.channelId || 'Saluran Voting'}>`;
    embedColor = '#38BDF8';
  } else if (sug.status === 'accepted') {
    statusBadge = `🟢 Diterima oleh <@${sug.moderatorId || sug.reviewedBy || 'Staf'}>`;
    embedColor = '#10B981';
  } else if (sug.status === 'implemented') {
    statusBadge = `🚀 Diimplementasikan oleh <@${sug.moderatorId || sug.reviewedBy || 'Staf'}>`;
    embedColor = '#06B6D4';
  } else if (sug.status === 'rejected') {
    statusBadge = `🔴 Ditolak oleh <@${sug.moderatorId || sug.reviewedBy || 'Staf'}>`;
    embedColor = '#EF4444';
  } else if (sug.status === 'considered') {
    statusBadge = `🟡 Dipertimbangkan oleh <@${sug.moderatorId || sug.reviewedBy || 'Staf'}>`;
    embedColor = '#F59E0B';
  } else if (sug.status === 'duplicate') {
    statusBadge = `📑 Duplikat oleh <@${sug.moderatorId || sug.reviewedBy || 'Staf'}>`;
    embedColor = '#6B7280';
  }

  const upCount = Array.isArray(sug.upvotes) ? sug.upvotes.length : 0;
  const downCount = Array.isArray(sug.downvotes) ? sug.downvotes.length : 0;
  const authorIdentity = `<@${sug.authorId}> (\`${sug.authorTag || sug.authorId}\`)${sug.isAnonymous ? ' — 🕵️ *(Pengusul minta mode anonim publik)*' : ''}`;
  const catEmoji = getCategoryEmoji(sug.category);

  const embed = new EmbedBuilder()
    .setColor(embedColor)
    .setTitle(`🛡️ [REVIEW STAF] Usulan / Kritik #${sug.id}`)
    .setDescription(`**${sug.title}**\n\n> ${sug.description.split('\n').join('\n> ')}`)
    .addFields(
      { name: '👤 Identitas Pengusul', value: authorIdentity, inline: false },
      { name: '🏷️ Kategori', value: `${catEmoji} \`${sug.category || 'Umum'}\``, inline: true },
      { name: '📊 Status Review', value: `**${statusBadge}**`, inline: true },
      { name: '📅 Waktu Masuk', value: `<t:${Math.floor(sug.createdAt / 1000)}:F> (<t:${Math.floor(sug.createdAt / 1000)}:R>)`, inline: false }
    )
    .setFooter({ text: 'Silhouette Suggestions Moderation • Pilih tindakan di bawah' })
    .setTimestamp(sug.createdAt);

  if (sug.status === 'voting' || sug.status === 'accepted' || sug.status === 'implemented') {
    embed.addFields({
      name: '📈 Suara Masuk Saat Ini',
      value: `👍 Setuju: **${upCount}** | 👎 Menolak: **${downCount}** (Skor: \`${upCount - downCount}\`)`,
      inline: false,
    });
  }

  if (sug.channelId && sug.messageId) {
    embed.addFields({
      name: '🔗 Tautan Pesan Publik',
      value: `[Buka Pesan di Saluran Voting](https://discord.com/channels/${sug.guildId}/${sug.channelId}/${sug.messageId})`,
      inline: false,
    });
  }

  if (sug.staffThreadId) {
    embed.addFields({
      name: '🧵 Thread Diskusi Staf',
      value: `<#${sug.staffThreadId}>`,
      inline: true,
    });
  }

  if (sug.authorAvatar) {
    embed.setThumbnail(sug.authorAvatar);
  }

  if (sug.imageUrl && isValidImageUrl(sug.imageUrl)) {
    embed.setImage(sug.imageUrl);
  }

  if (sug.moderatorNote) {
    embed.addFields({
      name: '📝 Catatan Tindak Lanjut Staf',
      value: `${sug.moderatorNote} — *(oleh <@${sug.moderatorId}>)*`,
      inline: false,
    });
  }

  return embed;
}

function generateStaffReviewButtons(sugId, currentStatus = 'review') {
  const isPendingReview = currentStatus === 'review';

  // Baris 1: Eksekusi Utama
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`btn_sug_staff_action|${sugId}|vote`)
      .setLabel('Buka Voting Publik')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🗳️')
      .setDisabled(!isPendingReview),
    new ButtonBuilder()
      .setCustomId(`btn_sug_staff_action|${sugId}|accept`)
      .setLabel('Terima')
      .setStyle(ButtonStyle.Success)
      .setEmoji('✅'),
    new ButtonBuilder()
      .setCustomId(`btn_sug_staff_action|${sugId}|reject`)
      .setLabel('Tolak')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('❌'),
    new ButtonBuilder()
      .setCustomId(`btn_sug_staff_action|${sugId}|consider`)
      .setLabel('Pertimbangkan')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🟡')
  );

  // Baris 2: Aksi Lanjutan & Utilitas
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`btn_sug_staff_action|${sugId}|implement`)
      .setLabel('Implementasi')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🚀'),
    new ButtonBuilder()
      .setCustomId(`btn_sug_staff_action|${sugId}|thread`)
      .setLabel('Thread Staf')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🧵'),
    new ButtonBuilder()
      .setCustomId(`btn_sug_staff_action|${sugId}|author`)
      .setLabel('Dossier Pengusul')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('👤'),
    new ButtonBuilder()
      .setCustomId(`btn_sug_staff_action|${sugId}|delete`)
      .setLabel('Hapus')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🗑️')
  );

  return [row1, row2];
}

/**
 * Render kartu saran member menggunakan Universal Message Engine (dengan fallback)
 */
async function renderSuggestionMessage(guildId, sug, options = {}) {
  try {
    const { messageRenderer } = require('./messages/messageRenderer.js');
    const rendered = await messageRenderer.render(guildId, 'COMMUNITY_SUGGESTION_NEW', {
      user: sug.isAnonymous ? 'Anggota Anonim' : `<@${sug.authorId}>`,
      username: sug.isAnonymous ? 'Anonim' : (sug.authorTag || 'User'),
      userId: sug.authorId,
      suggestionId: sug.id,
      suggestionTitle: sug.title,
      suggestionDescription: sug.description,
      suggestionStatus: sug.status,
      suggestionCategory: sug.category || 'Umum',
    });

    if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
      return rendered;
    }
  } catch (_) {}

  return { embeds: [generateSuggestionEmbed(sug, options)] };
}

/**
 * Render notifikasi pembaruan keputusan saran
 */
async function renderSuggestionStatusUpdate(guildId, sug, moderator, note = '') {
  try {
    const { messageRenderer } = require('./messages/messageRenderer.js');
    const rendered = await messageRenderer.render(guildId, 'COMMUNITY_SUGGESTION_STATUS', {
      suggestionId: sug.id,
      suggestionTitle: sug.title,
      suggestionStatus: sug.status,
      moderator: moderator ? (moderator.id ? `<@${moderator.id}>` : moderator) : 'Manajemen Server',
      reason: note || 'Tidak ada catatan staf tambahan',
    });

    if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
      return rendered;
    }
  } catch (_) {}

  const embed = new EmbedBuilder()
    .setColor('#5865F2')
    .setTitle(`📢 Pembaruan Saran #${sug.id}`)
    .setDescription(`Status usulan **"${sug.title}"** telah diperbarui menjadi **${sug.status.toUpperCase()}**.`)
    .addFields(
      { name: 'Staf / Moderator', value: moderator ? `${moderator}` : 'Manajemen Server', inline: true },
      { name: 'Catatan', value: note || 'Tidak ada catatan', inline: false }
    );

  return { embeds: [embed] };
}

// ==========================================
// STUDIO SARAN COMPOSER (EPHEMERAL DRAFT)
// ==========================================
const SUG_CATEGORIES = [
  { value: 'Fitur Bot', label: 'Fitur Bot', emoji: '🤖', desc: 'Penambahan atau peningkatan fitur bot' },
  { value: 'Event', label: 'Event & Kegiatan', emoji: '🎉', desc: 'Ide turnamen, giveaway, atau event komunitas' },
  { value: 'Server', label: 'Saluran & Peran (Role)', emoji: '📁', desc: 'Penataan channel text/voice atau role baru' },
  { value: 'Kritik & Keluhan', label: 'Kritik & Keluhan', emoji: '⚠️', desc: 'Kritik membangun & kenyamanan server (default anonim)' },
  { value: 'Website & Sosmed', label: 'Website & Sosmed', emoji: '🌐', desc: 'Saran branding, web, atau media sosial' },
  { value: 'Umum', label: 'Saran Umum', emoji: '💡', desc: 'Ide kreatif atau masukan bebas lainnya' },
];

const SUG_PRIORITIES = {
  normal: { key: 'normal', label: 'Ringan', emoji: '🟢', next: 'important' },
  important: { key: 'important', label: 'Penting', emoji: '🟡', next: 'urgent' },
  urgent: { key: 'urgent', label: 'Mendesak', emoji: '🔴', next: 'normal' },
};

const sugDrafts = new SafeLRUCache({ maxSize: 400, ttlMs: 15 * 60 * 1000 });

function getOrCreateSugDraft(guildId, userId, initialCategory = null) {
  const key = `${guildId}:${userId}`;
  const existing = sugDrafts.get(key);
  if (existing) {
    if (initialCategory) {
      existing.category = initialCategory;
      if (initialCategory === 'Kritik & Keluhan') existing.isAnonymous = true;
    }
    return existing;
  }
  const cat = initialCategory || 'Umum';
  const fresh = {
    category: cat,
    priority: 'normal',
    isAnonymous: cat === 'Kritik & Keluhan',
  };
  sugDrafts.set(key, fresh);
  return fresh;
}

function getSugDraft(guildId, userId) {
  return sugDrafts.get(`${guildId}:${userId}`) || null;
}

function updateSugDraft(guildId, userId, patch) {
  const draft = getOrCreateSugDraft(guildId, userId);
  Object.assign(draft, patch);
  sugDrafts.set(`${guildId}:${userId}`, draft);
  return draft;
}

function clearSugDraft(guildId, userId) {
  sugDrafts.delete(`${guildId}:${userId}`);
}

function buildSuggestionComposer(guildId, userId, serverConfig = {}, draftOverride = null) {
  const draft = draftOverride || getOrCreateSugDraft(guildId, userId);
  const allowAnon = serverConfig.suggestionAllowAnonymous !== false;
  const effectiveAnon = allowAnon && draft.isAnonymous;
  const prio = SUG_PRIORITIES[draft.priority] || SUG_PRIORITIES.normal;
  const catEmoji = getCategoryEmoji(draft.category);

  const embed = new EmbedBuilder()
    .setColor('#6366F1')
    .setTitle('✨ Studio Kritik & Saran — Atur Sebelum Mengirim')
    .setDescription(
      'Pilih **kategori**, **tingkat prioritas**, dan **mode identitas** cukup lewat tombol di bawah — tanpa perlu mengetik manual!\n' +
      '_Panel ini bersifat privat (hanya kamu yang melihatnya)._'
    )
    .addFields(
      { name: '🏷️ Kategori', value: `${catEmoji} **${draft.category}**`, inline: true },
      { name: '🚦 Prioritas', value: `${prio.emoji} **${prio.label}**`, inline: true },
      {
        name: '🎭 Mode Identitas',
        value: !allowAnon
          ? '👤 **Terbuka** *(Anonim dimatikan admin)*'
          : effectiveAnon
            ? '🕵️ **Anonim** *(Nama disamarkan)*'
            : '👤 **Tampilkan Nama**',
        inline: true,
      }
    )
    .setFooter({ text: 'Siap? Klik "✍️ Tulis & Kirim Usulan" di bawah!' });

  const catSelect = new StringSelectMenuBuilder()
    .setCustomId('sug_draft_cat')
    .setPlaceholder(`🏷️ Kategori: ${draft.category} (klik untuk ganti)...`)
    .addOptions(
      SUG_CATEGORIES.map((c) =>
        new StringSelectMenuOptionBuilder()
          .setLabel(c.label)
          .setValue(c.value)
          .setDescription(c.desc)
          .setEmoji(c.emoji)
          .setDefault(c.value === draft.category)
      )
    );

  const rowBtns = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sug_draft_write')
      .setLabel('Tulis & Kirim Usulan')
      .setStyle(ButtonStyle.Success)
      .setEmoji('✍️'),
    new ButtonBuilder()
      .setCustomId('sug_draft_priority')
      .setLabel(`Prioritas: ${prio.label}`)
      .setStyle(ButtonStyle.Primary)
      .setEmoji(prio.emoji),
    new ButtonBuilder()
      .setCustomId('sug_draft_anon')
      .setLabel(effectiveAnon ? 'Mode: Anonim' : 'Mode: Tampil Nama')
      .setStyle(effectiveAnon ? ButtonStyle.Secondary : ButtonStyle.Primary)
      .setEmoji(effectiveAnon ? '🕵️' : '👤')
      .setDisabled(!allowAnon)
  );

  return {
    embed,
    components: [new ActionRowBuilder().addComponents(catSelect), rowBtns],
  };
}

function buildSuggestionComposeModal(draft) {
  const category = draft?.category || 'Umum';
  const isKritik = category === 'Kritik & Keluhan';
  const anonFlag = draft?.isAnonymous ? 'true' : 'false';
  const priority = draft?.priority || 'normal';

  const modal = new ModalBuilder()
    .setCustomId(`sug_create_modal|${category}|${anonFlag}|${priority}`)
    .setTitle(isKritik ? '⚠️ Tulis Kritik & Keluhan' : `💡 Saran: ${category}`.slice(0, 45));

  const titleInput = new TextInputBuilder()
    .setCustomId('sug_title')
    .setLabel(isKritik ? 'Hal yang Ingin Diperbaiki / Dikeluhkan' : 'Judul Ide Singkat')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder(isKritik ? 'Cth: Penataan voice room, aturan chat...' : 'Cth: Tambah Event Mabar Mingguan')
    .setRequired(true)
    .setMaxLength(100);

  const descInput = new TextInputBuilder()
    .setCustomId('sug_description')
    .setLabel(isKritik ? 'Penjelasan Detail & Usulan Solusi' : 'Detail Usulan & Manfaatnya Bagi Server')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('Tuliskan penjelasan lengkap agar komunitas & staf mudah memahami usulan Anda...')
    .setRequired(true)
    .setMaxLength(1500);

  const imageInput = new TextInputBuilder()
    .setCustomId('sug_image')
    .setLabel('Link Gambar / Screenshot Pendukung (Opsional)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('https://... (kosongkan jika tidak ada)')
    .setRequired(false)
    .setMaxLength(300);

  modal.addComponents(
    new ActionRowBuilder().addComponents(titleInput),
    new ActionRowBuilder().addComponents(descInput),
    new ActionRowBuilder().addComponents(imageInput)
  );
  return modal;
}

async function syncSuggestionPanelAfterPost(guild) {
  const { getServerConfig, updateServerConfig } = require('../config/database.js');
  const { generateSuggestionPanel } = require('./suggestionDashboard.js');
  const cfg = getServerConfig(guild.id);
  const formChanId = cfg.suggestionFormChannel || cfg.suggestionChannel;
  const voteChanId = cfg.suggestionChannel || cfg.suggestionFormChannel;
  const msgId = cfg.suggestionFormMessageId || cfg.suggestionMessageId;
  if (!formChanId || !msgId) return;

  const isSeparated = Boolean(cfg.suggestionFormChannel && cfg.suggestionChannel && cfg.suggestionFormChannel !== cfg.suggestionChannel);
  const formChan = await getGuildChannel(guild, formChanId);
  if (!formChan) return;

  const panel = generateSuggestionPanel(guild.id, guild);
  if (isSeparated) {
    const existing = await fetchChannelMessage(formChan, msgId);
    if (existing) await existing.edit({ embeds: [panel.embed], components: panel.components }).catch(() => {});
  } else if (cfg.suggestionStickyPanel !== false && formChanId === voteChanId) {
    const oldMsg = await fetchChannelMessage(formChan, msgId);
    if (oldMsg) await oldMsg.delete().catch(() => {});
    const sent = await formChan.send({ embeds: [panel.embed], components: panel.components }).catch(() => null);
    if (sent) {
      updateServerConfig(guild.id, {
        suggestionFormMessageId: sent.id,
        suggestionMessageId: sent.id,
      });
    }
  }
}

module.exports = {
  SUG_CATEGORIES,
  SUG_PRIORITIES,
  getOrCreateSugDraft,
  getSugDraft,
  updateSugDraft,
  clearSugDraft,
  buildSuggestionComposer,
  buildSuggestionComposeModal,
  syncSuggestionPanelAfterPost,
  createSuggestion,
  getSuggestion,
  updateSuggestion,
  deleteSuggestion,
  voteSuggestion,
  getVotersBreakdown,
  getSuggestionsByGuild,
  getSuggestionsByUser,
  getSuggestionStats,
  buildProgressBar,
  getCategoryEmoji,
  generateSuggestionEmbed,
  generateSuggestionButtons,
  generateStaffReviewEmbed,
  generateStaffReviewButtons,
  renderSuggestionMessage,
  renderSuggestionStatusUpdate,
  checkSuggestionCooldown,
  setSuggestionCooldown,
  getGuildChannel,
  fetchChannelMessage,
  isValidImageUrl,
  flushSuggestionsSync,
};
