const fs = require('fs');
const path = require('path');

const SUGGESTIONS_FILE = path.join(__dirname, '..', 'data', 'suggestions.json');
const SUGGESTIONS_BAK = path.join(__dirname, '..', 'data', 'suggestions.json.bak');

let suggestionsCache = null;

function loadSuggestions() {
  if (suggestionsCache !== null) return suggestionsCache;
  try {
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
      // Normalisasi setiap entri
      for (const id in suggestionsCache.list) {
        const item = suggestionsCache.list[id];
        if (!Array.isArray(item.upvotes)) item.upvotes = [];
        if (!Array.isArray(item.downvotes)) item.downvotes = [];
        if (item.status === 'pending') item.status = 'review';
      }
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

function saveSuggestions() {
  try {
    const dataStr = JSON.stringify(suggestionsCache, null, 2);
    fs.writeFileSync(SUGGESTIONS_FILE, dataStr, 'utf-8');
    fs.writeFileSync(SUGGESTIONS_BAK, dataStr, 'utf-8');
  } catch (err) {
    console.error('[SAVE SUGGESTIONS ERROR]', err);
  }
}

function createSuggestion(data) {
  const store = loadSuggestions();
  store.counter += 1;
  const sugId = String(store.counter);

  store.list[sugId] = {
    id: sugId,
    messageId: data.messageId || null,
    channelId: data.channelId || null,
    staffMessageId: data.staffMessageId || null,
    staffChannelId: data.staffChannelId || null,
    guildId: data.guildId,
    authorId: data.authorId,
    authorTag: data.authorTag,
    authorAvatar: data.authorAvatar,
    title: data.title,
    description: data.description,
    category: data.category || 'Umum',
    upvotes: [],
    downvotes: [],
    status: data.status || 'review', // 'review', 'voting', 'accepted', 'rejected', 'considered'
    moderatorNote: null,
    moderatorId: null,
    reviewedBy: null,
    createdAt: Date.now(),
  };

  saveSuggestions();
  return store.list[sugId];
}

function getSuggestion(sugId) {
  const store = loadSuggestions();
  return store.list[sugId] || null;
}

function updateSuggestion(sugId, updates) {
  const store = loadSuggestions();
  if (!store.list[sugId]) return null;
  store.list[sugId] = { ...store.list[sugId], ...updates };
  saveSuggestions();
  return store.list[sugId];
}

function voteSuggestion(sugId, userId, type) {
  const sug = getSuggestion(sugId);
  if (!sug) return null;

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

function getSuggestionsByGuild(guildId) {
  const store = loadSuggestions();
  return Object.values(store.list).filter((s) => s.guildId === guildId).reverse();
}

const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

function buildProgressBar(upCount, downCount) {
  const total = upCount + downCount;
  if (total === 0) return '⬜⬜⬜⬜⬜⬜⬜⬜⬜⬜ **0%** *(Belum ada suara)*';

  const percentage = Math.round((upCount / total) * 100);
  const filledBlocks = Math.round((percentage / 100) * 10);
  const emptyBlocks = 10 - filledBlocks;

  const filledStr = '🟩'.repeat(filledBlocks);
  const emptyStr = '🟥'.repeat(emptyBlocks);

  return `${filledStr}${emptyStr} **${percentage}% Setuju** *(👍 ${upCount} • 👎 ${downCount})*`;
}

function generateSuggestionEmbed(sug) {
  const upCount = Array.isArray(sug.upvotes) ? sug.upvotes.length : 0;
  const downCount = Array.isArray(sug.downvotes) ? sug.downvotes.length : 0;

  let statusLabel = '🗳️ Sedang Berlangsung (Voting Publik)';
  let embedColor = '#38BDF8';

  if (sug.status === 'review' || sug.status === 'pending') {
    statusLabel = '⏳ Menunggu Tinjauan Staff';
    embedColor = '#8B5CF6';
  } else if (sug.status === 'accepted') {
    statusLabel = '🟢 Disetujui & Diterima';
    embedColor = '#10B981';
  } else if (sug.status === 'rejected') {
    statusLabel = '🔴 Ditolak';
    embedColor = '#EF4444';
  } else if (sug.status === 'considered') {
    statusLabel = '🟡 Sedang Dipertimbangkan';
    embedColor = '#F59E0B';
  }

  const progressBar = buildProgressBar(upCount, downCount);

  const embed = new EmbedBuilder()
    .setColor(embedColor)
    .setTitle(`💡 IDE #${sug.id}: ${sug.title}`)
    .setDescription(`> ${sug.description.split('\n').join('\n> ')}`)
    .addFields(
      { name: '👤 Pengusul', value: `<@${sug.authorId}> (\`${sug.authorTag || 'Unknown'}\`)`, inline: true },
      { name: '🏷️ Kategori', value: `\`${sug.category || 'Umum'}\``, inline: true },
      { name: '⏳ Status', value: `**${statusLabel}**`, inline: true },
      { name: '📊 Dukungan Komunitas', value: `${progressBar}`, inline: false }
    )
    .setFooter({
      text:
        sug.status === 'accepted' || sug.status === 'rejected'
          ? 'Pemungutan suara telah ditutup untuk usulan ini.'
          : 'Klik tombol di bawah untuk memberikan dukungan atau menolak ide ini (Klik lagi untuk batal).',
    })
    .setTimestamp(sug.createdAt);

  if (sug.authorAvatar) {
    embed.setThumbnail(sug.authorAvatar);
  }

  if (sug.moderatorNote) {
    embed.addFields({
      name: '📝 Catatan Moderator / Staff',
      value: `${sug.moderatorNote} — *(oleh <@${sug.moderatorId}>)*`,
      inline: false,
    });
  }

  return embed;
}

function generateSuggestionButtons(sugId, status = 'voting', upCount = 0, downCount = 0) {
  const isClosed = status === 'accepted' || status === 'rejected';

  let statusBtnLabel = 'Keputusan Staff';
  let statusBtnStyle = ButtonStyle.Secondary;
  let statusEmoji = '⚖️';

  if (status === 'accepted') {
    statusBtnLabel = 'Status: Disetujui';
    statusBtnStyle = ButtonStyle.Success;
    statusEmoji = '🟢';
  } else if (status === 'rejected') {
    statusBtnLabel = 'Status: Ditolak';
    statusBtnStyle = ButtonStyle.Danger;
    statusEmoji = '🔴';
  } else if (status === 'considered') {
    statusBtnLabel = 'Dipertimbangkan';
    statusBtnStyle = ButtonStyle.Primary;
    statusEmoji = '🟡';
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
      .setCustomId(`btn_sug_decision|${sugId}`)
      .setLabel(statusBtnLabel)
      .setStyle(statusBtnStyle)
      .setEmoji(statusEmoji)
      .setDisabled(isClosed)
  );

  return [row];
}

function generateStaffReviewEmbed(sug) {
  let statusBadge = '⏳ Menunggu Tinjauan Staff';
  let embedColor = '#8B5CF6';

  if (sug.status === 'voting') {
    statusBadge = `🗳️ Telah Dibuka Voting Publik di <#${sug.channelId}>`;
    embedColor = '#38BDF8';
  } else if (sug.status === 'accepted') {
    statusBadge = `🟢 Diterima Langsung oleh <@${sug.moderatorId}>`;
    embedColor = '#10B981';
  } else if (sug.status === 'rejected') {
    statusBadge = `🔴 Ditolak oleh <@${sug.moderatorId}>`;
    embedColor = '#EF4444';
  } else if (sug.status === 'considered') {
    statusBadge = `🟡 Dipertimbangkan oleh <@${sug.moderatorId}>`;
    embedColor = '#F59E0B';
  }

  const embed = new EmbedBuilder()
    .setColor(embedColor)
    .setTitle(`🛡️ [REVIEW STAFF] Usulan / Kritik #${sug.id}`)
    .setDescription(`**${sug.title}**\n\n> ${sug.description.split('\n').join('\n> ')}`)
    .addFields(
      { name: '👤 Pengusul', value: `<@${sug.authorId}> (\`${sug.authorTag || sug.authorId}\`)`, inline: true },
      { name: '🏷️ Kategori', value: `\`${sug.category || 'Umum'}\``, inline: true },
      { name: '📊 Status Review', value: `**${statusBadge}**`, inline: true },
      { name: '📅 Waktu Masuk', value: `<t:${Math.floor(sug.createdAt / 1000)}:F> (<t:${Math.floor(sug.createdAt / 1000)}:R>)`, inline: false }
    )
    .setFooter({ text: 'Tentukan apakah usulan/kritik ini dibuka voting publik atau diputuskan langsung.' })
    .setTimestamp(sug.createdAt);

  if (sug.authorAvatar) {
    embed.setThumbnail(sug.authorAvatar);
  }

  if (sug.moderatorNote) {
    embed.addFields({
      name: '📝 Catatan / Tindak Lanjut Staff',
      value: `${sug.moderatorNote} — *(oleh <@${sug.moderatorId}>)*`,
      inline: false,
    });
  }

  return embed;
}

function generateStaffReviewButtons(sugId, currentStatus = 'review') {
  const isPendingReview = currentStatus === 'review';
  const isFinalDecision = currentStatus === 'accepted' || currentStatus === 'rejected';

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`btn_sug_staff_action|${sugId}|vote`)
      .setLabel('Buka Voting Publik')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🗳️')
      .setDisabled(!isPendingReview),
    new ButtonBuilder()
      .setCustomId(`btn_sug_staff_action|${sugId}|accept`)
      .setLabel('Terima Langsung')
      .setStyle(ButtonStyle.Success)
      .setEmoji('✅')
      .setDisabled(isFinalDecision),
    new ButtonBuilder()
      .setCustomId(`btn_sug_staff_action|${sugId}|reject`)
      .setLabel('Tolak Langsung')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('❌')
      .setDisabled(isFinalDecision)
  );

  return [row];
}

module.exports = {
  createSuggestion,
  getSuggestion,
  updateSuggestion,
  voteSuggestion,
  getSuggestionsByGuild,
  generateSuggestionEmbed,
  generateSuggestionButtons,
  generateStaffReviewEmbed,
  generateStaffReviewButtons,
};

