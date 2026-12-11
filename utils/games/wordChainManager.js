const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const CHAIN_FILE = path.join(DATA_DIR, 'wordChain.json');

const STARTER_WORDS = [
  'NUSANTARA',
  'KOMPUTER',
  'SAMUDERA',
  'PELANGI',
  'ANGKLUNG',
  'MATAHARI',
  'HARIMAU',
  'BINTANG',
  'GARUDA',
  'KREATIF',
  'SAHABAT',
  'PERAHU',
  'GUNUNG',
  'MENTARI',
  'SENJA',
];

// State in-memory:
// sessions: channelId -> { guildId, channelId, currentWord, lastUserId, streak, usedWords: Set, startedAt }
// records: guildId -> { bestStreak, totalWords, topPlayers: { userId -> count } }
const sessions = new Map();
let records = {};
let saveTimer = null;

function loadStorage() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(CHAIN_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CHAIN_FILE, 'utf-8') || '{}');
      records = parsed.records || {};
      sessions.clear();
      if (parsed.sessions) {
        for (const [chId, raw] of Object.entries(parsed.sessions)) {
          sessions.set(chId, {
            ...raw,
            usedWords: new Set(Array.isArray(raw.usedWords) ? raw.usedWords : []),
          });
        }
      }
    }
  } catch (err) {
    console.warn('[WORDCHAIN LOAD WARN]', err.message);
  }
}

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) await fs.promises.mkdir(DATA_DIR, { recursive: true });
      const serializedSessions = {};
      for (const [chId, s] of sessions.entries()) {
        serializedSessions[chId] = {
          ...s,
          usedWords: Array.from(s.usedWords).slice(-500),
        };
      }
      await fs.promises.writeFile(
        CHAIN_FILE,
        JSON.stringify({ sessions: serializedSessions, records }, null, 2),
        'utf-8'
      );
    } catch (err) {
      console.warn('[WORDCHAIN SAVE WARN]', err.message);
    }
  }, 500);
}

loadStorage();

function startChain(guildId, channelId, customStartWord = null) {
  if (sessions.has(channelId)) {
    return {
      success: false,
      reason: 'ALREADY_ACTIVE',
      session: sessions.get(channelId),
    };
  }

  let startWord = STARTER_WORDS[crypto.randomInt(0, STARTER_WORDS.length)];
  if (customStartWord && /^[a-zA-Z]{3,20}$/.test(customStartWord.trim())) {
    startWord = customStartWord.trim().toUpperCase();
  }

  const session = {
    guildId,
    channelId,
    currentWord: startWord,
    lastUserId: null,
    streak: 0,
    usedWords: new Set([startWord]),
    startedAt: Date.now(),
  };

  sessions.set(channelId, session);
  scheduleSave();

  return {
    success: true,
    session,
    nextLetter: startWord[startWord.length - 1],
  };
}

function stopChain(channelId) {
  const session = sessions.get(channelId);
  if (!session) return null;
  sessions.delete(channelId);
  scheduleSave();
  return session;
}

function getSession(channelId) {
  return sessions.get(channelId) || null;
}

function getGuildStats(guildId) {
  const rec = records[guildId] || { bestStreak: 0, totalWords: 0, topPlayers: {} };
  const top = Object.entries(rec.topPlayers || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  return {
    bestStreak: rec.bestStreak || 0,
    totalWords: rec.totalWords || 0,
    topPlayers: top,
  };
}

/**
 * Validasi murni satu kata terhadap sesi aktif (mudah diuji secara unit)
 */
function validateAttempt(channelId, userId, rawText) {
  const session = sessions.get(channelId);
  if (!session) return { active: false };

  const text = String(rawText || '').trim();
  // Abaikan komentar chat yang diawali // atau multi-kata (kalimat obrolan)
  if (!text || text.startsWith('//') || /\s/.test(text)) {
    return { active: true, ignored: true };
  }

  // Hanya izinkan huruf alfabet (3 - 24 huruf)
  if (!/^[a-zA-Z]{3,24}$/.test(text)) {
    return {
      active: true,
      valid: false,
      reason: 'FORMAT',
      message: 'Gunakan 1 kata huruf alfabet saja (minimal 3 huruf, tanpa angka/simbol).',
      expectedLetter: session.currentWord[session.currentWord.length - 1],
    };
  }

  const word = text.toUpperCase();
  const expectedLetter = session.currentWord[session.currentWord.length - 1];

  if (session.lastUserId && session.lastUserId === userId) {
    return {
      active: true,
      valid: false,
      reason: 'DOUBLE_TURN',
      message: 'Tunggu member lain menyambung dulu sebelum kamu menjawab lagi!',
      expectedLetter,
    };
  }

  if (word[0] !== expectedLetter) {
    return {
      active: true,
      valid: false,
      reason: 'WRONG_LETTER',
      message: `Kata harus diawali huruf **${expectedLetter}** (dari kata **${session.currentWord}**).`,
      expectedLetter,
    };
  }

  if (session.usedWords.has(word)) {
    return {
      active: true,
      valid: false,
      reason: 'ALREADY_USED',
      message: `Kata **${word}** sudah pernah dipakai di ronde ini! Coba kata lain berawalan **${expectedLetter}**.`,
      expectedLetter,
    };
  }

  // VALID!
  session.currentWord = word;
  session.lastUserId = userId;
  session.streak += 1;
  session.usedWords.add(word);

  if (!records[session.guildId]) {
    records[session.guildId] = { bestStreak: 0, totalWords: 0, topPlayers: {} };
  }
  const guildRec = records[session.guildId];
  guildRec.totalWords = (guildRec.totalWords || 0) + 1;
  guildRec.topPlayers[userId] = (guildRec.topPlayers[userId] || 0) + 1;

  let isNewRecord = false;
  if (session.streak > (guildRec.bestStreak || 0)) {
    guildRec.bestStreak = session.streak;
    isNewRecord = true;
  }

  scheduleSave();

  const isMilestone = session.streak % 10 === 0;
  const rewardCoins = isMilestone ? 50 : 15;

  return {
    active: true,
    valid: true,
    word,
    nextLetter: word[word.length - 1],
    streak: session.streak,
    bestStreak: guildRec.bestStreak,
    isNewRecord,
    isMilestone,
    rewardCoins,
  };
}

/**
 * Handler pesan Discord untuk permainan Sambung Kata
 */
async function processMessage(message) {
  if (!message?.guild || !message.channel || message.author?.bot) return false;
  if (!sessions.has(message.channel.id)) return false;

  const result = validateAttempt(message.channel.id, message.author.id, message.content);
  if (!result.active || result.ignored) return false;

  if (!result.valid) {
    await message.react('❌').catch(() => {});
    const tip = await message.reply({
      content: `❌ ${result.message}`,
    }).catch(() => {});
    if (tip) setTimeout(() => tip.delete().catch(() => {}), 5000);
    return true;
  }

  // Valid! Beri reaksi & hadiah koin
  await message.react(result.isMilestone ? '🔥' : '✅').catch(() => {});

  // Berikan koin via economyService (fallback gameManager)
  let paid = false;
  try {
    const economyService = require('../economyService.js');
    await economyService.modifyBalance({
      guildId: message.guild.id,
      userId: message.author.id,
      amount: result.rewardCoins,
      type: 'GAME_REWARD',
      description: `Sambung Kata (${result.word})`,
      idempotencyKey: `wordchain_${message.id}_${message.author.id}`,
    });
    paid = true;
  } catch (_) {}

  if (!paid) {
    try {
      const { addCoins } = require('../gameManager.js');
      addCoins(message.guild.id, message.author.id, result.rewardCoins);
    } catch (_) {}
  }

  if (result.isMilestone) {
    await message.channel.send({
      content:
        `🔥 **COMBO ${result.streak}x!** ${message.author} menyambung dengan **${result.word}** (+${result.rewardCoins} Koin)!\n` +
        `➡️ Huruf berikutnya: **${result.nextLetter}**${result.isNewRecord ? ' • 🏆 **REKOR BARU SERVER!**' : ''}`,
    }).catch(() => {});
  }

  return true;
}

module.exports = {
  startChain,
  stopChain,
  getSession,
  getGuildStats,
  validateAttempt,
  processMessage,
};
