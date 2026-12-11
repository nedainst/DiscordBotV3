/**
 * Safe Placeholder Engine
 * Menggantikan variabel placeholder dinamis dalam template pesan dan embed tanpa eval()/Function() (Anti-RCE).
 * Dilengkapi dengan proteksi Anti-Mass-Mention (@everyone & @here sanitization).
 */

/**
 * Sanitasi string pengguna agar tidak memicu @everyone atau @here tanpa sengaja
 * @param {string} text
 * @returns {string}
 */
function sanitizeInput(text) {
  if (typeof text !== 'string') return text == null ? '' : String(text);
  return text
    .replace(/@everyone/gi, '@\u200beveryone')
    .replace(/@here/gi, '@\u200bhere');
}

/**
 * Ekstrak kamus variabel flat dari context Discord (member, user, guild, channel, mod, etc.)
 * @param {Object} context
 * @returns {Record<string, string>}
 */
function buildVariableMap(context = {}) {
  const map = {};

  // 1. Current Time & Timestamp
  const nowSec = Math.floor(Date.now() / 1000);
  map['timestamp'] = `<t:${nowSec}:f>`;
  map['timestamp_relative'] = `<t:${nowSec}:R>`;

  // 2. User / Member Context
  const member = context.member || null;
  const user = context.user || member?.user || null;

  if (user || member) {
    const uid = user?.id || member?.id || '0';
    const uname = user?.username || member?.displayName || 'Pengguna';
    const tag = user?.tag || uname;
    const avatar = (typeof user?.displayAvatarURL === 'function')
      ? user.displayAvatarURL({ dynamic: true, size: 512 })
      : (typeof member?.displayAvatarURL === 'function' ? member.displayAvatarURL({ dynamic: true, size: 512 }) : '');

    map['user'] = `<@${uid}>`;
    map['username'] = sanitizeInput(uname);
    map['tag'] = sanitizeInput(tag);
    map['userId'] = uid;
    map['id'] = uid;
    map['userAvatar'] = avatar || '';

    const createdTime = user?.createdTimestamp ? Math.floor(user.createdTimestamp / 1000) : nowSec;
    map['userCreatedTimestamp'] = `<t:${createdTime}:R>`;
    map['createdTimestamp'] = `<t:${createdTime}:R>`;

    const joinedTime = member?.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : nowSec;
    map['userJoinedTimestamp'] = `<t:${joinedTime}:R>`;
    map['joinedTimestamp'] = `<t:${joinedTime}:R>`;
  }

  // 3. Guild / Server Context
  const guild = context.guild || member?.guild || null;
  if (guild) {
    const gid = guild.id || '0';
    const gname = guild.name || 'Server';
    const mCount = guild.memberCount ? String(guild.memberCount) : '1';
    const icon = (typeof guild.iconURL === 'function') ? guild.iconURL({ dynamic: true, size: 512 }) : '';

    map['server'] = sanitizeInput(gname);
    map['serverName'] = sanitizeInput(gname);
    map['serverId'] = gid;
    map['memberCount'] = mCount;
    map['serverIcon'] = icon || '';
  }

  // 4. Channel Context
  const channel = context.channel || null;
  if (channel) {
    const cid = channel.id || '0';
    const cname = channel.name || 'channel';
    map['channel'] = `<#${cid}>`;
    map['channelName'] = sanitizeInput(cname);
    map['channelId'] = cid;
  }

  // 5. Moderator & Moderation Case Context
  const moderator = context.moderator || null;
  if (moderator) {
    const mid = moderator.id || '0';
    const mname = moderator.tag || moderator.username || 'Moderator';
    map['moderator'] = `<@${mid}>`;
    map['moderatorTag'] = sanitizeInput(mname);
    map['moderatorId'] = mid;
  }

  if (context.reason != null) {
    map['reason'] = sanitizeInput(String(context.reason));
  }
  if (context.duration != null) {
    map['duration'] = sanitizeInput(String(context.duration));
  }
  if (context.caseId != null) {
    map['caseId'] = String(context.caseId);
    map['caseNumber'] = String(context.caseId);
  }

  // 6. Ticket Context
  if (context.ticketId != null) {
    map['ticketId'] = String(context.ticketId);
  }
  if (context.ticketType != null) {
    map['ticketType'] = sanitizeInput(String(context.ticketType));
  }
  if (context.ticketCategory != null) {
    map['ticketCategory'] = sanitizeInput(String(context.ticketCategory));
  }
  if (context.closedBy != null) {
    map['closedBy'] = context.closedBy?.id ? `<@${context.closedBy.id}>` : sanitizeInput(String(context.closedBy));
  }
  if (context.transcriptUrl != null) {
    map['transcriptUrl'] = sanitizeInput(String(context.transcriptUrl));
  }
  if (context.rating != null) {
    map['rating'] = String(context.rating);
  }

  // 7. Leveling & Economy Context
  if (context.level != null) map['level'] = String(context.level);
  if (context.xp != null) map['xp'] = String(context.xp);
  if (context.xpNeeded != null) map['xpNeeded'] = String(context.xpNeeded);
  if (context.currentXp != null) map['currentXp'] = String(context.currentXp);
  if (context.requiredXp != null) map['requiredXp'] = String(context.requiredXp);
  if (context.percentage != null) map['percentage'] = String(context.percentage);
  if (context.rank != null) map['rank'] = String(context.rank);
  if (context.tierName != null) map['tierName'] = sanitizeInput(String(context.tierName));
  if (context.tierEmoji != null) map['tierEmoji'] = sanitizeInput(String(context.tierEmoji));
  if (context.role != null) map['role'] = sanitizeInput(String(context.role));

  if (context.balance != null) map['balance'] = String(context.balance);
  if (context.wallet != null) map['wallet'] = String(context.wallet);
  if (context.bank != null) map['bank'] = String(context.bank);
  if (context.totalWealth != null) map['totalWealth'] = String(context.totalWealth);
  if (context.amount != null) map['amount'] = String(context.amount);
  if (context.item != null) map['item'] = sanitizeInput(String(context.item));
  if (context.price != null) map['price'] = String(context.price);
  if (context.job != null) map['job'] = sanitizeInput(String(context.job));
  if (context.streak != null) map['streak'] = String(context.streak);

  // 8. Games & RPG / Crafting / Quests Context
  if (context.game != null) map['game'] = sanitizeInput(String(context.game));
  if (context.bet != null) map['bet'] = String(context.bet);
  if (context.profit != null) map['profit'] = String(context.profit);
  if (context.payout != null) map['payout'] = String(context.payout);
  if (context.userChoice != null) map['userChoice'] = sanitizeInput(String(context.userChoice));
  if (context.flipResult != null) map['flipResult'] = sanitizeInput(String(context.flipResult));
  if (context.reels != null) map['reels'] = sanitizeInput(String(context.reels));
  if (context.word != null) map['word'] = sanitizeInput(String(context.word));
  if (context.hint != null) map['hint'] = sanitizeInput(String(context.hint));
  if (context.scrambled != null) map['scrambled'] = sanitizeInput(String(context.scrambled));
  if (context.attempts != null) map['attempts'] = String(context.attempts);
  if (context.recipe != null) map['recipe'] = sanitizeInput(String(context.recipe));
  if (context.cost != null) map['cost'] = String(context.cost);
  if (context.questTitle != null) map['questTitle'] = sanitizeInput(String(context.questTitle));
  if (context.questProgress != null) map['questProgress'] = String(context.questProgress);

  if (context.action != null) {
    map['action'] = sanitizeInput(String(context.action));
  }

  // 8. Giveaway & Event Context
  if (context.prize != null) map['prize'] = sanitizeInput(String(context.prize));
  if (context.winner != null) {
    map['winner'] = sanitizeInput(String(context.winner));
    map['winners'] = sanitizeInput(String(context.winner));
  }
  if (context.winnersCount != null) map['winnersCount'] = String(context.winnersCount);
  if (context.eventName != null) map['eventName'] = sanitizeInput(String(context.eventName));
  if (context.eventTime != null) map['eventTime'] = sanitizeInput(String(context.eventTime));
  if (context.endsAt != null) map['endsAt'] = String(context.endsAt);
  if (context.rsvpCount != null) map['rsvpCount'] = String(context.rsvpCount);
  if (context.eventDescription != null) map['eventDescription'] = sanitizeInput(String(context.eventDescription));
  if (context.eventReminderMinutes != null) map['eventReminderMinutes'] = String(context.eventReminderMinutes);

  // 9. Community: Suggestions, Polls & Auto-Response
  if (context.suggestionId != null) map['suggestionId'] = String(context.suggestionId);
  if (context.suggestionTitle != null) map['suggestionTitle'] = sanitizeInput(String(context.suggestionTitle));
  if (context.suggestionDescription != null) map['suggestionDescription'] = sanitizeInput(String(context.suggestionDescription));
  if (context.suggestionStatus != null) map['suggestionStatus'] = sanitizeInput(String(context.suggestionStatus));
  if (context.suggestionCategory != null) map['suggestionCategory'] = sanitizeInput(String(context.suggestionCategory));
  if (context.pollQuestion != null) map['pollQuestion'] = sanitizeInput(String(context.pollQuestion));
  if (context.pollTotalVotes != null) map['pollTotalVotes'] = String(context.pollTotalVotes);
  if (context.pollResults != null) map['pollResults'] = sanitizeInput(String(context.pollResults));
  if (context.trigger != null) map['trigger'] = sanitizeInput(String(context.trigger));
  if (context.reply != null) map['reply'] = sanitizeInput(String(context.reply));

  // 10. Bot Info
  const botClient = context.client || null;
  if (botClient?.user) {
    map['botName'] = sanitizeInput(botClient.user.username || 'Bot');
    map['botAvatar'] = (typeof botClient.user.displayAvatarURL === 'function')
      ? botClient.user.displayAvatarURL({ dynamic: true, size: 512 })
      : '';
    map['botPing'] = botClient.ws?.ping != null ? String(botClient.ws.ping) : '0';
  }

  // 11. Webhook & Integrations Context
  if (context.repoName != null) map['repoName'] = sanitizeInput(String(context.repoName));
  if (context.branch != null) map['branch'] = sanitizeInput(String(context.branch));
  if (context.commitMsg != null) map['commitMsg'] = sanitizeInput(String(context.commitMsg));
  if (context.commitAuthor != null) map['commitAuthor'] = sanitizeInput(String(context.commitAuthor));
  if (context.prTitle != null) map['prTitle'] = sanitizeInput(String(context.prTitle));
  if (context.prNumber != null) map['prNumber'] = String(context.prNumber);
  if (context.issueTitle != null) map['issueTitle'] = sanitizeInput(String(context.issueTitle));
  if (context.issueNumber != null) map['issueNumber'] = String(context.issueNumber);
  if (context.paymentAmount != null) map['paymentAmount'] = String(context.paymentAmount);
  if (context.paymentCurrency != null) map['paymentCurrency'] = sanitizeInput(String(context.paymentCurrency));
  if (context.customerName != null) map['customerName'] = sanitizeInput(String(context.customerName));
  if (context.service != null) map['service'] = sanitizeInput(String(context.service));
  if (context.details != null) map['details'] = sanitizeInput(String(context.details));
  if (context.summary != null) map['summary'] = sanitizeInput(String(context.summary));

  // 12. FAQ & Knowledge Base Context
  if (context.faqQuestion != null) map['faqQuestion'] = sanitizeInput(String(context.faqQuestion));
  if (context.faqAnswer != null) map['faqAnswer'] = sanitizeInput(String(context.faqAnswer));
  if (context.faqCategory != null) map['faqCategory'] = sanitizeInput(String(context.faqCategory));
  if (context.faqMatchesCount != null) map['faqMatchesCount'] = String(context.faqMatchesCount);
  if (context.faqList != null) map['faqList'] = sanitizeInput(String(context.faqList));

  // 13. Voice & Dynamic Rooms Context
  if (context.voiceChannel != null) {
    map['voiceChannel'] = sanitizeInput(String(context.voiceChannel));
  }
  if (context.voiceLimit != null) {
    map['voiceLimit'] = String(context.voiceLimit);
  }
  if (context.voiceBitrate != null) {
    map['voiceBitrate'] = String(context.voiceBitrate);
  }
  if (context.voiceMembersCount != null) {
    map['voiceMembersCount'] = String(context.voiceMembersCount);
  }
  if (context.oldOwner != null) {
    map['oldOwner'] = context.oldOwner?.id ? `<@${context.oldOwner.id}>` : sanitizeInput(String(context.oldOwner));
  }
  if (context.newOwner != null) {
    map['newOwner'] = context.newOwner?.id ? `<@${context.newOwner.id}>` : sanitizeInput(String(context.newOwner));
  }

  // 14. Automation Context
  if (context.ruleName != null) map['ruleName'] = sanitizeInput(String(context.ruleName));
  if (context.triggerEvent != null) map['triggerEvent'] = sanitizeInput(String(context.triggerEvent));
  if (context.actionCount != null) map['actionCount'] = String(context.actionCount);
  if (context.content != null && !map['content']) map['content'] = sanitizeInput(String(context.content));

  // 15. Direct / Custom Key Overrides
  if (context.extra && typeof context.extra === 'object') {
    for (const [k, v] of Object.entries(context.extra)) {
      if (v != null) {
        map[k] = sanitizeInput(String(v));
      }
    }
  }

  map.__isFlatMap = true;
  return map;
}

/**
 * Menggantikan token {variable} dalam string menggunakan map variabel
 * @param {string} text
 * @param {Record<string, string> | Object} contextOrMap
 * @returns {string}
 */
function resolve(text, contextOrMap = {}) {
  if (!text || typeof text !== 'string') return '';

  // Jika contextOrMap sudah flat map, pakai langsung; jika belum, bangun lewat buildVariableMap
  const varMap = contextOrMap && contextOrMap.__isFlatMap
    ? contextOrMap
    : buildVariableMap(contextOrMap);

  // Regex replacement murni (Anti-RCE)
  return text.replace(/{([a-zA-Z0-9_]+)}/g, (match, key) => {
    if (Object.prototype.hasOwnProperty.call(varMap, key)) {
      return varMap[key] != null ? String(varMap[key]) : '';
    }
    return match; // Biarkan utuh jika key tidak dikenali
  });
}

/**
 * Resolusi rekursif untuk string dalam object / embed / field list
 * @param {*} target
 * @param {Record<string, string> | Object} contextOrMap
 * @returns {*}
 */
function resolveObject(target, contextOrMap = {}) {
  if (!target) return target;

  const varMap = contextOrMap && contextOrMap.__isFlatMap
    ? contextOrMap
    : buildVariableMap(contextOrMap);

  if (typeof target === 'string') {
    return resolve(target, varMap);
  }

  if (Array.isArray(target)) {
    return target.map((item) => resolveObject(item, varMap));
  }

  if (typeof target === 'object') {
    const resolved = {};
    for (const [key, value] of Object.entries(target)) {
      resolved[key] = resolveObject(value, varMap);
    }
    return resolved;
  }

  return target;
}

/**
 * Daftar metadata placeholder per kategori untuk UI Studio & Dokumentasi
 */
const PLACEHOLDER_METADATA = {
  GENERAL: [
    { tag: '{server}', desc: 'Nama server Discord saat ini' },
    { tag: '{serverId}', desc: 'ID Snowflake server' },
    { tag: '{serverIcon}', desc: 'URL icon server' },
    { tag: '{memberCount}', desc: 'Total jumlah anggota server' },
    { tag: '{timestamp}', desc: 'Waktu saat ini (format panjang Discord)' },
    { tag: '{botName}', desc: 'Nama bot Discord' },
    { tag: '{botPing}', desc: 'Latensi websocket bot (ms)' },
  ],
  WELCOME: [
    { tag: '{user}', desc: 'Mention pengguna (<@ID>)' },
    { tag: '{username}', desc: 'Nama pengguna (username / display name)' },
    { tag: '{tag}', desc: 'Tag lengkap pengguna' },
    { tag: '{userId}', desc: 'ID Snowflake pengguna' },
    { tag: '{userAvatar}', desc: 'URL foto profil pengguna' },
    { tag: '{createdTimestamp}', desc: 'Waktu pembuatan akun (<t:timestamp:R>)' },
    { tag: '{joinedTimestamp}', desc: 'Waktu bergabung ke server (<t:timestamp:R>)' },
    { tag: '{server}', desc: 'Nama server' },
    { tag: '{memberCount}', desc: 'Jumlah total member' },
  ],
  MODERATION: [
    { tag: '{user}', desc: 'Mention member target' },
    { tag: '{username}', desc: 'Username member target' },
    { tag: '{userId}', desc: 'ID Snowflake member target' },
    { tag: '{moderator}', desc: 'Mention moderator yang bertindak' },
    { tag: '{moderatorTag}', desc: 'Tag/username moderator' },
    { tag: '{reason}', desc: 'Alasan sanksi moderasi' },
    { tag: '{duration}', desc: 'Durasi timeout/sanksi (jika ada)' },
    { tag: '{caseId}', desc: 'Nomor kasus moderasi (#ID)' },
    { tag: '{action}', desc: 'Jenis tindakan moderasi (BAN, KICK, TIMEOUT, WARN, dll)' },
    { tag: '{server}', desc: 'Nama server' },
  ],
  COMMUNITY: [
    { tag: '{user}', desc: 'Pengusul saran atau pembuat konten' },
    { tag: '{username}', desc: 'Username pengusul' },
    { tag: '{suggestionId}', desc: 'Nomor ID saran' },
    { tag: '{suggestionTitle}', desc: 'Judul saran' },
    { tag: '{suggestionDescription}', desc: 'Isi penjelasan saran' },
    { tag: '{suggestionStatus}', desc: 'Status saran (Review, Voting, Diterima, Ditolak)' },
    { tag: '{suggestionCategory}', desc: 'Kategori saran' },
    { tag: '{pollQuestion}', desc: 'Pertanyaan polling' },
    { tag: '{pollTotalVotes}', desc: 'Total suara pemilih polling' },
    { tag: '{trigger}', desc: 'Pemicu kata kunci auto-response' },
    { tag: '{reply}', desc: 'Balasan auto-response' },
    { tag: '{faqQuestion}', desc: 'Pertanyaan topik panduan/FAQ' },
    { tag: '{faqAnswer}', desc: 'Jawaban resmi topik panduan/FAQ' },
    { tag: '{faqCategory}', desc: 'Kategori topik FAQ' },
    { tag: '{faqMatchesCount}', desc: 'Jumlah hasil pencarian topik FAQ' },
    { tag: '{faqList}', desc: 'Daftar ringkasan topik FAQ yang cocok' },
    { tag: '{server}', desc: 'Nama server' },
  ],
  TICKETS: [
    { tag: '{user}', desc: 'Pembuat tiket' },
    { tag: '{ticketId}', desc: 'Nomor tiket' },
    { tag: '{ticketCategory}', desc: 'Kategori tiket' },
    { tag: '{ticketType}', desc: 'Jenis/topik tiket' },
    { tag: '{channel}', desc: 'Channel tiket' },
    { tag: '{closedBy}', desc: 'Staf/Pengguna yang menutup tiket' },
    { tag: '{reason}', desc: 'Alasan penutupan tiket' },
    { tag: '{transcriptUrl}', desc: 'Tautan URL transkrip tiket' },
    { tag: '{rating}', desc: 'Nilai bintang survei kepuasan (CSAT)' },
    { tag: '{server}', desc: 'Nama server' },
  ],
  LEVELING: [
    { tag: '{user}', desc: 'Mention member' },
    { tag: '{username}', desc: 'Nama member' },
    { tag: '{level}', desc: 'Level yang dicapai' },
    { tag: '{xp}', desc: 'Total XP' },
    { tag: '{xpNeeded}', desc: 'XP untuk level berikutnya' },
    { tag: '{currentXp}', desc: 'XP saat ini dalam level berjalan' },
    { tag: '{requiredXp}', desc: 'XP yang dibutuhkan untuk naik level' },
    { tag: '{percentage}', desc: 'Persentase progres level (%)' },
    { tag: '{rank}', desc: 'Peringkat leaderboard server' },
    { tag: '{tierName}', desc: 'Nama tier pangkat/gelar' },
    { tag: '{tierEmoji}', desc: 'Emoji tier pangkat/gelar' },
    { tag: '{role}', desc: 'Role reward kenaikan level' },
  ],
  ECONOMY: [
    { tag: '{user}', desc: 'Mention member' },
    { tag: '{balance}', desc: 'Saldo dompet saat ini' },
    { tag: '{wallet}', desc: 'Saldo uang tunai di dompet' },
    { tag: '{bank}', desc: 'Saldo tabungan di bank' },
    { tag: '{totalWealth}', desc: 'Total akumulasi kekayaan (dompet + bank)' },
    { tag: '{amount}', desc: 'Jumlah koin yang ditransfer/didapat' },
    { tag: '{item}', desc: 'Nama item toko' },
    { tag: '{price}', desc: 'Harga item di toko' },
    { tag: '{job}', desc: 'Pekerjaan yang dilakukan saat bekerja (/eco work)' },
    { tag: '{streak}', desc: 'Jumlah hari beruntun streak klaim' },
  ],
  GAMES: [
    { tag: '{user}', desc: 'Pemain game' },
    { tag: '{game}', desc: 'Nama permainan' },
    { tag: '{bet}', desc: 'Nominal koin taruhan' },
    { tag: '{profit}', desc: 'Keuntungan koin yang diperoleh' },
    { tag: '{payout}', desc: 'Total pembayaran koin yang dimenangkan' },
    { tag: '{userChoice}', desc: 'Pilihan tebakan pemain' },
    { tag: '{flipResult}', desc: 'Hasil lemparan koin (heads/tails)' },
    { tag: '{reels}', desc: 'Kombinasi gulungan mesin slot' },
    { tag: '{word}', desc: 'Kata jawaban tebak kata' },
    { tag: '{hint}', desc: 'Petunjuk tebak kata' },
    { tag: '{scrambled}', desc: 'Kata acak anagram' },
    { tag: '{attempts}', desc: 'Jumlah percobaan tebakan' },
    { tag: '{recipe}', desc: 'Nama item/resep crafting' },
    { tag: '{cost}', desc: 'Biaya crafting koin' },
    { tag: '{questTitle}', desc: 'Judul misi/quest' },
    { tag: '{questProgress}', desc: 'Progres misi yang diselesaikan' },
  ],
  GIVEAWAYS: [
    { tag: '{prize}', desc: 'Hadiah giveaway' },
    { tag: '{winner}', desc: 'Pemenang giveaway' },
    { tag: '{winnersCount}', desc: 'Jumlah kuota pemenang' },
    { tag: '{endsAt}', desc: 'Waktu berakhir giveaway' },
    { tag: '{eventName}', desc: 'Nama kegiatan/acara server' },
    { tag: '{eventTime}', desc: 'Waktu pelaksanaan acara' },
    { tag: '{eventDescription}', desc: 'Deskripsi detail acara' },
    { tag: '{rsvpCount}', desc: 'Jumlah peserta yang konfirmasi hadir' },
    { tag: '{server}', desc: 'Nama server' },
  ],
  INTEGRATIONS: [
    { tag: '{repoName}', desc: 'Nama repositori (GitHub / GitLab)' },
    { tag: '{branch}', desc: 'Nama cabang git (branch)' },
    { tag: '{commitMsg}', desc: 'Pesan commit git' },
    { tag: '{commitAuthor}', desc: 'Nama pembuat commit / kontributor' },
    { tag: '{prTitle}', desc: 'Judul Pull Request' },
    { tag: '{prNumber}', desc: 'Nomor Pull Request' },
    { tag: '{issueTitle}', desc: 'Judul Issue' },
    { tag: '{issueNumber}', desc: 'Nomor Issue' },
    { tag: '{paymentAmount}', desc: 'Nominal transaksi pembayaran' },
    { tag: '{paymentCurrency}', desc: 'Mata uang pembayaran (IDR, USD, dll)' },
    { tag: '{customerName}', desc: 'Nama pelanggan / pembeli' },
    { tag: '{service}', desc: 'Nama penyedia integrasi / layanan webhook' },
    { tag: '{details}', desc: 'Rincian pesan webhook' },
    { tag: '{summary}', desc: 'Ringkasan payload webhook' },
    { tag: '{server}', desc: 'Nama server' },
  ],
  VOICE: [
    { tag: '{user}', desc: 'Pemilik atau member voice channel' },
    { tag: '{voiceChannel}', desc: 'Nama saluran voice chat' },
    { tag: '{voiceLimit}', desc: 'Batas kapasitas pengguna (limit)' },
    { tag: '{voiceBitrate}', desc: 'Kualitas bitrate suara (kbps)' },
    { tag: '{voiceMembersCount}', desc: 'Jumlah anggota yang aktif di dalam voice room' },
    { tag: '{oldOwner}', desc: 'Pemilik lama room sebelum ditransfer/diklaim' },
    { tag: '{newOwner}', desc: 'Pemilik baru room' },
    { tag: '{server}', desc: 'Nama server' },
  ],
  AUTOMATION: [
    { tag: '{user}', desc: 'Pengguna pemicu aksi otomasi' },
    { tag: '{ruleName}', desc: 'Nama aturan otomasi' },
    { tag: '{triggerEvent}', desc: 'Tipe event pemicu (MEMBER_JOIN, VOICE_JOIN, dll)' },
    { tag: '{actionCount}', desc: 'Jumlah total langkah aksi yang dieksekusi' },
    { tag: '{summary}', desc: 'Ringkasan hasil eksekusi otomasi' },
    { tag: '{server}', desc: 'Nama server' },
  ],
};

function getAvailablePlaceholders(category = 'GENERAL') {
  const cat = String(category).toUpperCase();
  const base = PLACEHOLDER_METADATA.GENERAL || [];
  const specific = PLACEHOLDER_METADATA[cat] || [];
  // Merge distinct
  const map = new Map();
  [...base, ...specific].forEach((p) => map.set(p.tag, p));
  return Array.from(map.values());
}

const placeholderEngine = {
  sanitizeInput,
  buildVariableMap,
  resolve,
  resolveObject,
  getAvailablePlaceholders,
  PLACEHOLDER_METADATA,
};

module.exports = {
  ...placeholderEngine,
  placeholderEngine,
};

