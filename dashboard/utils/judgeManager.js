const fs = require('fs');
const path = require('path');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const SESSIONS_FILE = path.join(DATA_DIR, 'judgeSessions.json');
const SESSIONS_BAK = path.join(DATA_DIR, 'judgeSessions.json.bak');

let sessionsCache = null;
let saveTimeout = null;

// Kategori Perkara Sidang
const JUDGE_CATEGORIES = {
  criminal: {
    key: 'criminal',
    label: 'Kejahatan & Pelanggaran Berat',
    emoji: '🚨',
    color: '#ED4245',
    desc: 'Kasus berat seperti penipuan, SARA, doxxing, raiding, atau pelecehan'
  },
  rules: {
    key: 'rules',
    label: 'Pelanggaran Aturan Server',
    emoji: '📜',
    color: '#F59E0B',
    desc: 'Pelanggaran tata tertib, spam, NSFW liar, atau perilaku tidak pantas'
  },
  civil: {
    key: 'civil',
    label: 'Sengketa Perdata & Ekonomi',
    emoji: '💰',
    color: '#5865F2',
    desc: 'Perselisihan utang koin, taruhan game, atau sengketa transaksi komunitas'
  },
  drama: {
    key: 'drama',
    label: 'Sidang Rakyat & Humor',
    emoji: '🎭',
    color: '#E040FB',
    desc: 'Pengadilan santai, drama antar anggota, atau candaan komunitas'
  }
};

function ensureStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(SESSIONS_FILE)) {
    const defaultData = { sessions: {}, records: {} };
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(defaultData, null, 2), 'utf-8');
  }
}

function loadStorage() {
  if (sessionsCache !== null) return sessionsCache;
  ensureStorage();

  try {
    const raw = fs.readFileSync(SESSIONS_FILE, 'utf-8');
    sessionsCache = JSON.parse(raw || '{"sessions":{},"records":{}}');
  } catch (err) {
    if (fs.existsSync(SESSIONS_BAK)) {
      try {
        sessionsCache = JSON.parse(fs.readFileSync(SESSIONS_BAK, 'utf-8') || '{"sessions":{},"records":{}}');
      } catch (_) {
        sessionsCache = { sessions: {}, records: {} };
      }
    } else {
      sessionsCache = { sessions: {}, records: {} };
    }
  }

  if (!sessionsCache.sessions) sessionsCache.sessions = {};
  if (!sessionsCache.records) sessionsCache.records = {};

  return sessionsCache;
}

function scheduleSave() {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(async () => {
    try {
      const dataStr = JSON.stringify(sessionsCache || { sessions: {}, records: {} }, null, 2);
      await fs.promises.writeFile(SESSIONS_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(SESSIONS_BAK, dataStr, 'utf-8').catch(() => {});
    } catch (err) {
      console.error('[JUDGE SESSIONS SAVE ERROR]', err);
    }
  }, 250);
}

/**
 * Format session object agar Sets kompatibel dengan serialisasi JSON
 */
function normalizeSessionFromStorage(raw) {
  if (!raw) return null;
  return {
    ...raw,
    guilty: new Set(Array.isArray(raw.guilty) ? raw.guilty : Object.keys(raw.guilty || {})),
    innocent: new Set(Array.isArray(raw.innocent) ? raw.innocent : Object.keys(raw.innocent || {})),
    witnesses: Array.isArray(raw.witnesses) ? raw.witnesses : [],
    juryOpinions: raw.juryOpinions || {},
    executiveActions: Array.isArray(raw.executiveActions) ? raw.executiveActions : []
  };
}

/**
 * Buat atau daftarkan sesi persidangan baru
 */
function createSession(sessionId, data) {
  const store = loadStorage();

  const sessionData = {
    sessionId,
    guildId: data.guildId,
    channelId: data.channelId || null,
    messageId: data.messageId || null,
    judgeId: data.judgeId,
    targetId: data.targetId,
    targetTag: data.targetTag || 'Terdakwa',
    prosecutorId: data.prosecutorId || data.judgeId,
    lawyerId: data.lawyerId || null,
    allegation: data.allegation || 'Tidak disebutkan',
    category: data.category && JUDGE_CATEGORIES[data.category] ? data.category : 'rules',
    evidence: data.evidence || null,
    fineAmount: Number(data.fineAmount) || 0,
    durationMinutes: Number(data.durationMinutes) || 0,
    expiresAt: data.durationMinutes ? Date.now() + (Number(data.durationMinutes) * 60 * 1000) : null,
    guilty: [],
    innocent: [],
    juryOpinions: {},
    defense: null,
    counterEvidence: null,
    defenseTime: null,
    witnesses: [],
    closed: false,
    closedAt: null,
    closedBy: null,
    verdict: null,
    executiveActions: [],
    createdAt: Date.now()
  };

  store.sessions[sessionId] = sessionData;
  scheduleSave();

  return normalizeSessionFromStorage(sessionData);
}

/**
 * Ambil data sesi berdasarkan ID sidang
 */
function getSession(sessionId) {
  const store = loadStorage();
  const raw = store.sessions[sessionId];
  if (!raw) return null;
  return normalizeSessionFromStorage(raw);
}

/**
 * Simpan pembaruan sesi ke penyimpanan persisten
 */
function updateSession(sessionId, updates) {
  const store = loadStorage();
  if (!store.sessions[sessionId]) return null;

  const current = store.sessions[sessionId];

  // Serialisasikan Set jika ada
  if (updates.guilty instanceof Set) {
    updates.guilty = Array.from(updates.guilty);
  }
  if (updates.innocent instanceof Set) {
    updates.innocent = Array.from(updates.innocent);
  }

  Object.assign(current, updates);
  scheduleSave();

  return normalizeSessionFromStorage(current);
}

/**
 * Hapus sesi
 */
function deleteSession(sessionId) {
  const store = loadStorage();
  if (store.sessions[sessionId]) {
    delete store.sessions[sessionId];
    scheduleSave();
    return true;
  }
  return false;
}

/**
 * Tutup sesi dan catat rekam jejak kriminal terdakwa
 */
function closeSession(sessionId, verdict, closedBy) {
  const store = loadStorage();
  const raw = store.sessions[sessionId];
  if (!raw) return null;

  raw.closed = true;
  raw.closedAt = Date.now();
  raw.closedBy = closedBy;
  raw.verdict = verdict;

  // Catat ke buku rekam jejak kriminal (Criminal Record)
  const recordKey = `${raw.guildId}_${raw.targetId}`;
  if (!store.records[recordKey]) {
    store.records[recordKey] = {
      guildId: raw.guildId,
      targetId: raw.targetId,
      totalTrials: 0,
      guiltyCount: 0,
      innocentCount: 0,
      totalFinesPaid: 0,
      history: []
    };
  }

  const rec = store.records[recordKey];
  rec.totalTrials += 1;
  if (verdict === 'guilty') {
    rec.guiltyCount += 1;
  } else if (verdict === 'innocent') {
    rec.innocentCount += 1;
  }
  rec.history.unshift({
    sessionId,
    allegation: raw.allegation,
    verdict,
    category: raw.category,
    fineAmount: raw.fineAmount,
    date: Date.now()
  });

  // Batasi history maksimal 20 kasus terakhir per member
  if (rec.history.length > 20) {
    rec.history = rec.history.slice(0, 20);
  }

  scheduleSave();
  return normalizeSessionFromStorage(raw);
}

/**
 * Catat pembayaran denda ke buku rekam jejak
 */
function recordFinePaid(guildId, targetId, amount) {
  const store = loadStorage();
  const recordKey = `${guildId}_${targetId}`;
  if (!store.records[recordKey]) return;
  store.records[recordKey].totalFinesPaid = (store.records[recordKey].totalFinesPaid || 0) + Number(amount);
  scheduleSave();
}

/**
 * Ambil rekam jejak kriminal seseorang
 */
function getUserRecord(guildId, targetId) {
  const store = loadStorage();
  const recordKey = `${guildId}_${targetId}`;
  const rec = store.records[recordKey] || {
    guildId,
    targetId,
    totalTrials: 0,
    guiltyCount: 0,
    innocentCount: 0,
    totalFinesPaid: 0,
    history: []
  };

  let statusLabel = '🌟 Warga Bersih & Bebas Kasus';
  if (rec.guiltyCount >= 4) {
    statusLabel = '💀 Residivis Kelas Kakap (Buronan)';
  } else if (rec.guiltyCount >= 2) {
    statusLabel = '🚨 Pelanggar Kambuhan';
  } else if (rec.guiltyCount === 1) {
    statusLabel = '⚠️ Pernah Terpidana 1x';
  } else if (rec.totalTrials > 0 && rec.guiltyCount === 0) {
    statusLabel = '🕊️ Terbukti Selalu Tidak Bersalah';
  }

  return { ...rec, statusLabel };
}

/**
 * Ambil daftar sesi aktif di suatu server
 */
function getActiveSessions(guildId) {
  const store = loadStorage();
  return Object.values(store.sessions)
    .filter(s => s.guildId === guildId && !s.closed)
    .map(normalizeSessionFromStorage);
}

/**
 * Buat visual progress bar voting yang estetik & proporsional
 */
function generateProgressBar(guiltyCount, innocentCount, totalSlots = 14) {
  const total = guiltyCount + innocentCount;
  if (total === 0) {
    return '`[ ────── NETRAL ────── ]` *(Belum ada suara juri yang masuk)*';
  }

  const guiltyRatio = guiltyCount / total;
  const guiltySlots = Math.round(guiltyRatio * totalSlots);
  const innocentSlots = Math.max(0, totalSlots - guiltySlots);

  const bar = '🟥'.repeat(guiltySlots) + '🟦'.repeat(innocentSlots);
  const guiltyPercent = Math.round(guiltyRatio * 100);
  const innocentPercent = 100 - guiltyPercent;

  return `${bar}\n🟥 **${guiltyPercent}%** Bersalah (${guiltyCount}) • 🟦 **${innocentPercent}%** Bebas (${innocentCount})`;
}

/**
 * Format embed sidang yang dramatis, profesional, dan kaya informasi
 */
function buildJudgeEmbed(session, guild, targetUser, judgeUser) {
  const guiltyCount = session.guilty.size;
  const innocentCount = session.innocent.size;
  const totalVotes = guiltyCount + innocentCount;
  const cat = JUDGE_CATEGORIES[session.category] || JUDGE_CATEGORIES.rules;

  let statusVonis = '⚖️ **Sidang Terbuka Sedang Berlangsung**';
  let embedColor = '#2F3136'; // Dark slate
  let statusBadge = '🔴 SIDANG DIBUKA • MUSYAWARAH DEWAN JURI';

  if (session.closed) {
    if (session.verdict === 'cancelled') {
      statusVonis = '❌ **SIDANG DIBATALKAN / SP3**\nPerkara resmi dihentikan oleh pimpinan sidang.';
      statusBadge = '⚪ DIHENTIKAN / SP3';
      embedColor = '#64748B';
    } else if (guiltyCount > innocentCount || session.verdict === 'guilty') {
      statusVonis = '🚨 **TERDAKWA TERBUKTI BERSALAH**\nMayoritas dewan juri memutuskan terdakwa terbukti secara sah dan meyakinkan bersalah.';
      statusBadge = '🚨 VONIS BERSALAH (INKRACHT)';
      embedColor = '#ED4245';
    } else if (innocentCount > guiltyCount || session.verdict === 'innocent') {
      statusVonis = '🕊️ **TERDAKWA DINYATAKAN TIDAK BERSALAH (BEBAS)**\nDewan juri membebaskan terdakwa dari segala tuntutan perkara.';
      statusBadge = '🕊️ VONIS BEBAS (REHABILITASI)';
      embedColor = '#57F287';
    } else {
      statusVonis = '⚖️ **PUTUSAN IMBANG / GANTUNG**\nSuara berimbang. Kebijakan hukuman atau perdamaian diserahkan ke kebijaksanaan Hakim.';
      statusBadge = '⚖️ PUTUSAN GANTUNG';
      embedColor = '#FEE75C';
    }
  }

  const embed = new EmbedBuilder()
    .setColor(embedColor)
    .setAuthor({
      name: `TRIBUNAL MAHKAMAH KOMUNITAS • ${guild?.name || 'PENGADILAN'}`,
      iconURL: guild?.iconURL({ dynamic: true }) || undefined
    })
    .setTitle(session.closed ? '⚖️ HASIL SIDANG: PUTUSAN KETOK PALU' : '⚖️ SIDANG TERBUKA PENGADILAN KOMUNITAS')
    .setThumbnail(targetUser?.displayAvatarURL({ dynamic: true }) || null);

  let desc = `### ${statusBadge}\n` +
    `Perkara disidangkan secara terbuka di hadapan dewan juri masyarakat.\n\n` +
    `👨‍⚖️ **Hakim Pemimpin:** <@${session.judgeId}>\n` +
    `🏛️ **Penuntut Umum (Jaksa):** <@${session.prosecutorId || session.judgeId}>\n` +
    `🎯 **Terdakwa:** <@${session.targetId}>` +
    (session.lawyerId ? `\n💼 **Pengacara Pembela:** <@${session.lawyerId}>` : '') + `\n` +
    `🏷️ **Kategori Kasus:** ${cat.emoji} **${cat.label}**\n`;

  if (session.expiresAt && !session.closed) {
    const isExpired = Date.now() > session.expiresAt;
    desc += `⏳ **Batas Waktu Sidang:** ${isExpired ? '⚠️ *Waktu musyawarah habis (Menunggu ketok palu)*' : `<t:${Math.floor(session.expiresAt / 1000)}:R>`}\n`;
  }

  desc += `\n📌 **Tuduhan & Perkara:**\n>>> ${session.allegation}`;

  embed.setDescription(desc);

  // Field Barang Bukti
  if (session.evidence) {
    embed.addFields({
      name: '🔍 Barang Bukti Terlampir',
      value: session.evidence.startsWith('http') ? `[Lihat Tautan Barang Bukti](${session.evidence})` : session.evidence,
      inline: false
    });
  }

  // Field Tuntutan Denda
  if (session.fineAmount > 0) {
    embed.addFields({
      name: '💰 Tuntutan Denda Kompensasi',
      value: `**${session.fineAmount.toLocaleString('id-ID')}** Koin *(Disita jika terbukti bersalah)*`,
      inline: true
    });
  }

  // Field Nota Pembelaan (Pledoi)
  if (session.defense) {
    let defenseVal = `>>> *"${session.defense}"*`;
    if (session.counterEvidence) {
      defenseVal += `\n🔗 **Bukti Tandingan:** [Tautan Bukti Pembela](${session.counterEvidence})`;
    }
    defenseVal += `\n*(Disampaikan <t:${Math.floor((session.defenseTime || Date.now()) / 1000)}:R>)*`;

    embed.addFields({
      name: '📜 Nota Pembelaan (Pledoi) Terdakwa',
      value: defenseVal,
      inline: false
    });
  } else if (!session.closed) {
    embed.addFields({
      name: '📜 Nota Pembelaan (Pledoi) Terdakwa',
      value: `*Belum disampaikan. Terdakwa (<@${session.targetId}>)${session.lawyerId ? ` atau Pembela (<@${session.lawyerId}>)` : ''} dapat menekan tombol **📜 Sampaikan Pledoi**.*`,
      inline: false
    });
  }

  // Field Kesaksian Saksi (Witnesses)
  if (session.witnesses && session.witnesses.length > 0) {
    const witnessList = session.witnesses.slice(0, 4).map((w, i) => {
      const stanceEmoji = w.stance === 'memberatkan' ? '🟥' : '🟦';
      return `**${i + 1}.** ${stanceEmoji} <@${w.userId}>: *"${w.testimony.substring(0, 100)}${w.testimony.length > 100 ? '...' : ''}"*`;
    }).join('\n');
    const extraWitness = session.witnesses.length > 4 ? `\n*(dan ${session.witnesses.length - 4} kesaksian lainnya)*` : '';

    embed.addFields({
      name: `🗣️ Kesaksian Saksi di Muka Sidang (${session.witnesses.length})`,
      value: witnessList + extraWitness,
      inline: false
    });
  }

  // Field Status Suara Juri & Progress Bar
  const progressBar = generateProgressBar(guiltyCount, innocentCount);
  const opinionCount = Object.keys(session.juryOpinions || {}).length;
  embed.addFields({
    name: '📊 Rekapitulasi Suara Dewan Juri',
    value:
      `🟥 Suara Bersalah: **${guiltyCount}**\n` +
      `🟦 Suara Bebas: **${innocentCount}**\n` +
      `👥 Total Juri Berpartisipasi: **${totalVotes}**` +
      (opinionCount > 0 ? ` • *(💬 ${opinionCount} opini terlampir)*` : '') + `\n\n` +
      `${progressBar}`,
    inline: false
  });

  if (session.closed) {
    let actionSummary = '';
    if (session.executiveActions && session.executiveActions.length > 0) {
      actionSummary = `\n\n⚙️ **Tindakan Eksekutif Terlaksana:**\n` + session.executiveActions.map(a => `• ${a}`).join('\n');
    }

    embed.addFields({
      name: '🔨 Putusan Akhir Mahkamah',
      value: `${statusVonis}${actionSummary}`,
      inline: false
    });
  }

  embed.setFooter({
    text: `ID Perkara: ${session.sessionId} • Tribunal Mahkamah Keadilan`,
    iconURL: judgeUser?.displayAvatarURL({ dynamic: true }) || undefined
  });
  embed.setTimestamp(session.createdAt);

  return embed;
}

/**
 * Buat action rows tombol persidangan
 */
function buildJudgeComponents(session) {
  const isClosed = Boolean(session.closed);

  const rowVotes = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`judge_vote_guilty|${session.sessionId}|${session.targetId}`)
      .setLabel('Bersalah')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🟥')
      .setDisabled(isClosed),
    new ButtonBuilder()
      .setCustomId(`judge_vote_innocent|${session.sessionId}|${session.targetId}`)
      .setLabel('Tidak Bersalah')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🟦')
      .setDisabled(isClosed),
    new ButtonBuilder()
      .setCustomId(`judge_defense|${session.sessionId}|${session.targetId}`)
      .setLabel('Sampaikan Pledoi')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('📜')
      .setDisabled(isClosed),
    new ButtonBuilder()
      .setCustomId(`judge_witness|${session.sessionId}|${session.targetId}`)
      .setLabel('Beri Kesaksian')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🗣️')
      .setDisabled(isClosed)
  );

  const rowControls = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`judge_view_votes|${session.sessionId}|${session.targetId}`)
      .setLabel('Transparansi Juri')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('👥'),
    new ButtonBuilder()
      .setCustomId(`judge_jury_opinion|${session.sessionId}|${session.targetId}`)
      .setLabel('Opini Suara')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('💬')
      .setDisabled(isClosed),
    new ButtonBuilder()
      .setCustomId(`judge_close|${session.sessionId}|${session.targetId}`)
      .setLabel('Ketok Palu (Hakim)')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🔨')
      .setDisabled(isClosed),
    new ButtonBuilder()
      .setCustomId(`judge_cancel|${session.sessionId}|${session.targetId}`)
      .setLabel('SP3 / Batalkan')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🛑')
      .setDisabled(isClosed)
  );

  return [rowVotes, rowControls];
}

module.exports = {
  JUDGE_CATEGORIES,
  createSession,
  getSession,
  updateSession,
  deleteSession,
  closeSession,
  recordFinePaid,
  getUserRecord,
  getActiveSessions,
  generateProgressBar,
  buildJudgeEmbed,
  buildJudgeComponents
};
