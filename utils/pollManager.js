const fs = require('fs');
const path = require('path');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const POLLS_FILE = path.join(__dirname, '..', 'data', 'polls.json');
const POLLS_BAK = path.join(__dirname, '..', 'data', 'polls.json.bak');

let pollsCache = null;

function loadPolls() {
  if (pollsCache !== null) return pollsCache;
  try {
    if (!fs.existsSync(POLLS_FILE)) {
      const initial = { polls: {} };
      fs.writeFileSync(POLLS_FILE, JSON.stringify(initial, null, 2), 'utf-8');
      pollsCache = initial;
    } else {
      const raw = fs.readFileSync(POLLS_FILE, 'utf-8');
      if (!raw.trim() && fs.existsSync(POLLS_BAK)) {
        pollsCache = JSON.parse(fs.readFileSync(POLLS_BAK, 'utf-8') || '{"polls":{}}');
      } else {
        pollsCache = JSON.parse(raw || '{"polls":{}}');
      }
      if (!pollsCache.polls) pollsCache.polls = {};
    }
  } catch (err) {
    console.error('[POLL STORAGE ERROR]', err);
    if (fs.existsSync(POLLS_BAK)) {
      try {
        pollsCache = JSON.parse(fs.readFileSync(POLLS_BAK, 'utf-8') || '{"polls":{}}');
      } catch (_) {
        pollsCache = { polls: {} };
      }
    } else {
      pollsCache = { polls: {} };
    }
  }
  return pollsCache;
}

function savePolls() {
  try {
    const dataStr = JSON.stringify(pollsCache, null, 2);
    fs.writeFileSync(POLLS_FILE, dataStr, 'utf-8');
    fs.writeFileSync(POLLS_BAK, dataStr, 'utf-8');
  } catch (err) {
    console.error('[SAVE POLLS ERROR]', err);
  }
}

function getPoll(pollId) {
  const store = loadPolls();
  return store.polls[pollId] || null;
}

function registerPoll(pollId, pollData) {
  const store = loadPolls();
  store.polls[pollId] = {
    ...pollData,
    id: pollId,
  };
  savePolls();
  return store.polls[pollId];
}

function recoverPollFromMessage(message) {
  if (!message || !message.embeds || message.embeds.length === 0) return null;
  const store = loadPolls();
  if (store.polls[message.id]) return store.polls[message.id];

  const embed = message.embeds[0];
  const desc = embed.description || '';
  const lines = desc.split('\n');

  let question = 'Pertanyaan Polling';
  const options = {};

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('**') && !trimmed.includes(':**')) {
      question = trimmed.replace(/^\*\*|\*\*$/g, '').trim();
    }
    const matchOpt = trimmed.match(/\*\*([A-D]):\*\*\s+(.+?)(?:\s+`|\s*\(|\s*$)/);
    if (matchOpt) {
      options[matchOpt[1]] = matchOpt[2].trim();
    }
  }

  // Fallback options jika tidak terbaca dari deskripsi
  if (!options.A) options.A = 'Opsi A';
  if (!options.B) options.B = 'Opsi B';

  const poll = {
    id: message.id,
    guildId: message.guildId,
    channelId: message.channelId,
    creatorId: null,
    creatorTag: 'Komunitas',
    question,
    options,
    votes: {},
    closed: false,
    createdAt: message.createdTimestamp || Date.now(),
  };

  store.polls[message.id] = poll;
  savePolls();
  return poll;
}

function votePoll(message, userId, chosenOption) {
  let poll = getPoll(message.id);
  if (!poll) {
    poll = recoverPollFromMessage(message);
  }
  if (!poll) return null;

  if (poll.closed) {
    return { error: 'closed', poll };
  }

  if (!poll.options || !poll.options[chosenOption]) {
    return { error: 'invalid_option', poll };
  }

  if (!poll.votes) poll.votes = {};

  const previousVote = poll.votes[userId];
  let action = '';

  if (previousVote === chosenOption) {
    // Toggle unvote (batalkan pilihan)
    delete poll.votes[userId];
    action = 'unvoted';
  } else if (previousVote) {
    // Ganti pilihan
    poll.votes[userId] = chosenOption;
    action = 'switched';
  } else {
    // Suara baru
    poll.votes[userId] = chosenOption;
    action = 'voted';
  }

  savePolls();

  return {
    poll,
    action,
    chosenOption,
    previousOption: previousVote || null,
  };
}

function closePoll(pollId, closedByUserId = null) {
  const store = loadPolls();
  const poll = store.polls[pollId];
  if (!poll) return null;

  poll.closed = true;
  poll.closedBy = closedByUserId;
  poll.closedAt = Date.now();
  savePolls();
  return poll;
}

const OPTION_EMOJIS = {
  A: '🅰️',
  B: '🅱️',
  C: '🇨',
  D: '🇩',
};

function buildProgressBar(count, total) {
  if (total === 0) return '⬜⬜⬜⬜⬜⬜⬜⬜⬜⬜';
  const pct = Math.round((count / total) * 100);
  const blocks = Math.round((pct / 100) * 10);
  const empty = 10 - blocks;
  return '🟩'.repeat(blocks) + '⬛'.repeat(empty);
}

function buildPollEmbed(poll) {
  const votes = poll.votes || {};
  const totalVotes = Object.keys(votes).length;

  const counts = { A: 0, B: 0, C: 0, D: 0 };
  Object.values(votes).forEach((opt) => {
    if (counts[opt] !== undefined) counts[opt]++;
  });

  const optKeys = Object.keys(poll.options || {}).sort();

  let desc = `### ${poll.question}\n\n`;

  optKeys.forEach((key) => {
    const text = poll.options[key];
    const count = counts[key] || 0;
    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
    const bar = buildProgressBar(count, totalVotes);
    const emoji = OPTION_EMOJIS[key] || '🔹';

    desc += `${emoji} **${key}:** ${text}\n`;
    desc += `${bar} \`(${count} suara • ${pct}%)\`\n\n`;
  });

  desc += `> 📊 *Total Suara: **${totalVotes} Pemilih***`;
  if (poll.closed) {
    desc += `\n> 🔒 *Pemungutan suara telah resmi ditutup.*`;
  }

  const embed = new EmbedBuilder()
    .setColor(poll.closed ? '#64748B' : '#06B6D4')
    .setTitle(poll.closed ? '📊 POLLING KOMUNITAS [DITUTUP]' : '📊 POLLING KOMUNITAS')
    .setDescription(desc)
    .setFooter({
      text: poll.closed
        ? 'Polling telah ditutup • Hasil akhir pemungutan suara'
        : 'Klik tombol di bawah untuk memilih • Klik lagi untuk membatalkan suara',
      iconURL: poll.creatorAvatar || undefined,
    })
    .setTimestamp(poll.createdAt || Date.now());

  return embed;
}

function buildPollButtons(poll) {
  const isClosed = Boolean(poll.closed);
  const optKeys = Object.keys(poll.options || {}).sort();

  const buttons = optKeys.map((key) => {
    return new ButtonBuilder()
      .setCustomId(`btn_poll_vote|${key}`)
      .setLabel(`Opsi ${key}`)
      .setStyle(ButtonStyle.Primary)
      .setEmoji(OPTION_EMOJIS[key] || '🔹')
      .setDisabled(isClosed);
  });

  // Tombol Tutup Polling
  const closeButton = new ButtonBuilder()
    .setCustomId(`btn_poll_close|${poll.id || 'current'}`)
    .setLabel(isClosed ? 'Ditutup' : 'Tutup Polling')
    .setStyle(isClosed ? ButtonStyle.Secondary : ButtonStyle.Danger)
    .setEmoji(isClosed ? '🔒' : '🛑')
    .setDisabled(isClosed);

  buttons.push(closeButton);

  return [new ActionRowBuilder().addComponents(buttons)];
}

/**
 * Render embed polling menggunakan Universal Message Engine (dengan fallback)
 */
async function renderPollEmbed(guildId, poll) {
  try {
    const { messageRenderer } = require('./messages/messageRenderer.js');
    const isClosed = Boolean(poll.closed);
    const votes = poll.votes || {};
    const totalVotes = Object.keys(votes).length;

    const templateKey = isClosed ? 'COMMUNITY_POLL_CLOSED' : 'COMMUNITY_POLL_NEW';
    const rendered = await messageRenderer.render(guildId, templateKey, {
      pollQuestion: poll.question,
      pollTotalVotes: String(totalVotes),
      creator: poll.creatorTag || 'Komunitas',
    });

    if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
      return rendered;
    }
  } catch (_) {}

  return { embeds: [buildPollEmbed(poll)] };
}

module.exports = {
  loadPolls,
  savePolls,
  getPoll,
  registerPoll,
  recoverPollFromMessage,
  votePoll,
  closePoll,
  buildPollEmbed,
  buildPollButtons,
  renderPollEmbed,
};
