const fs = require('fs');
const path = require('path');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../config.json');
const { getServerConfig } = require('../config/database');

const DATA_DIR = path.join(__dirname, '..', 'data');
const REPORTS_FILE = path.join(DATA_DIR, 'reports.json');
const REPORTS_BAK = path.join(DATA_DIR, 'reports.json.bak');

let reportsCache = null;
let reportSaveTimeout = null;
const reporterCooldowns = new Map();

function checkReportCooldown(guildId, reporterId, cooldownSec = 60) {
  const key = `${guildId}:${reporterId}`;
  const lastAt = reporterCooldowns.get(key) || 0;
  const elapsed = Math.floor((Date.now() - lastAt) / 1000);
  if (elapsed < cooldownSec) {
    return { allowed: false, remainingSec: cooldownSec - elapsed };
  }
  return { allowed: true, remainingSec: 0 };
}

function recordReportCooldown(guildId, reporterId) {
  reporterCooldowns.set(`${guildId}:${reporterId}`, Date.now());
}

function hasOpenDuplicateReport(guildId, reporterId, targetId) {
  if (!targetId || targetId === 'unknown') return false;
  const store = loadReports();
  return Object.values(store.list).some(
    (r) =>
      r.guildId === guildId &&
      r.reporterId === reporterId &&
      r.targetId === targetId &&
      (r.status === 'pending' || r.status === 'investigating')
  );
}

function getRecentTargetReportCount(guildId, targetId, hours = 24) {
  if (!targetId || targetId === 'unknown') return 0;
  const store = loadReports();
  const cutoff = Date.now() - hours * 60 * 60 * 1000;
  return Object.values(store.list).filter(
    (r) =>
      r.guildId === guildId &&
      r.targetId === targetId &&
      new Date(r.createdAt).getTime() >= cutoff
  ).length;
}

function buildPublicReportPanel(guild) {
  const guildIcon = typeof guild?.iconURL === 'function' ? guild.iconURL({ dynamic: true }) : null;
  const embed = new EmbedBuilder()
    .setColor('#EF4444')
    .setTitle('🚨 Pusat Pengaduan & Keamanan Server')
    .setDescription(
      `Menemukan pelanggaran aturan, spammer, penipuan, atau perilaku toksik di **${guild.name}**?\n` +
      'Laporkan secara **aman dan rahasia** langsung ke tim Moderator/Staf.\n\n' +
      '**📌 Cara Melaporkan:**\n' +
      '• Klik tombol **🚨 Buat Laporan Baru** di bawah untuk melapor lewat formulir interaktif.\n' +
      '• Atau ketik **`/report`** (bisa langsung lampirkan screenshot bukti!).\n' +
      '• Atau **Klik Kanan Pesan/User → Apps → Report Message / Laporkan Member**.\n\n' +
      '> 🔒 *Identitas pelapor dirahasiakan dari pihak terlapor. Penyalahgunaan laporan palsu dapat dikenakan sanksi.*'
    )
    .setThumbnail(guildIcon)
    .setFooter({ text: `${guild.name} • Silhouette Report System 2.0`, iconURL: guildIcon || undefined })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('report_open_flow')
      .setLabel('Buat Laporan Baru')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🚨'),
    new ButtonBuilder()
      .setCustomId('btn_report_my_status')
      .setLabel('Status Laporan Saya')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('📋')
  );

  return { embed, components: [row] };
}

const REPORT_CATEGORIES = {
  spam: { key: 'spam', label: 'Spam & Promosi DM', emoji: '📢', color: '#F59E0B' },
  harassment: { key: 'harassment', label: 'Pelecehan & Toxic', emoji: '🤬', color: '#EF4444' },
  scam: { key: 'scam', label: 'Penipuan & Phishing', emoji: '🚨', color: '#DC2626' },
  nsfw: { key: 'nsfw', label: 'Konten NSFW / SARA', emoji: '🔞', color: '#B91C1C' },
  rules: { key: 'rules', label: 'Pelanggaran Aturan Server', emoji: '📜', color: '#FB923C' },
  other: { key: 'other', label: 'Pelanggaran Lainnya', emoji: '❓', color: '#94A3B8' },
};

const REPORT_STATUSES = {
  pending: {
    key: 'pending',
    label: 'Menunggu Peninjauan',
    badge: '🔴 Belum Ditangani',
    color: '#EF4444',
  },
  investigating: {
    key: 'investigating',
    label: 'Sedang Diinvestigasi',
    badge: '🟡 Sedang Diinvestigasi',
    color: '#F59E0B',
  },
  resolved: {
    key: 'resolved',
    label: 'Selesai Ditangani',
    badge: '🟢 Selesai Ditangani',
    color: '#10B981',
  },
  dismissed: {
    key: 'dismissed',
    label: 'Laporan Ditolak',
    badge: '⚪ Ditolak / Tidak Terbukti',
    color: '#64748B',
  },
};

function ensureStorage() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(REPORTS_FILE)) {
    fs.writeFileSync(REPORTS_FILE, JSON.stringify({ counter: 1000, list: {} }, null, 2), 'utf-8');
  }
}

function loadReports() {
  if (reportsCache !== null) return reportsCache;
  ensureStorage();

  try {
    const raw = fs.readFileSync(REPORTS_FILE, 'utf-8');
    if (!raw.trim() && fs.existsSync(REPORTS_BAK)) {
      reportsCache = JSON.parse(fs.readFileSync(REPORTS_BAK, 'utf-8') || '{"counter":1000,"list":{}}');
    } else {
      reportsCache = JSON.parse(raw || '{"counter":1000,"list":{}}');
    }
  } catch (err) {
    console.error('[REPORT STORAGE READ ERROR]', err);
    if (fs.existsSync(REPORTS_BAK)) {
      try {
        reportsCache = JSON.parse(fs.readFileSync(REPORTS_BAK, 'utf-8') || '{"counter":1000,"list":{}}');
      } catch (_) {
        reportsCache = { counter: 1000, list: {} };
      }
    } else {
      reportsCache = { counter: 1000, list: {} };
    }
  }

  if (typeof reportsCache.counter !== 'number') reportsCache.counter = 1000;
  if (!reportsCache.list || typeof reportsCache.list !== 'object') reportsCache.list = {};

  return reportsCache;
}

function scheduleSaveReports() {
  if (reportSaveTimeout) clearTimeout(reportSaveTimeout);
  reportSaveTimeout = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
      }
      const dataStr = JSON.stringify(reportsCache || { counter: 1000, list: {} }, null, 2);
      await fs.promises.writeFile(REPORTS_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(REPORTS_BAK, dataStr, 'utf-8').catch(() => {});
    } catch (err) {
      console.error('[ASYNC SAVE REPORTS ERROR]', err);
    }
  }, 200);
}

function saveReports() {
  scheduleSaveReports();
}

function flushReportsSync() {
  if (reportSaveTimeout) {
    clearTimeout(reportSaveTimeout);
    reportSaveTimeout = null;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const dataStr = JSON.stringify(reportsCache || { counter: 1000, list: {} }, null, 2);
    fs.writeFileSync(REPORTS_FILE, dataStr, 'utf-8');
    fs.writeFileSync(REPORTS_BAK, dataStr, 'utf-8');
  } catch (err) {
    console.error('[FLUSH REPORTS ERROR]', err);
  }
}

/**
 * Buat entri laporan baru
 */
function createReport(data) {
  const store = loadReports();
  store.counter += 1;
  const reportId = `RPT-${store.counter}`;

  const newReport = {
    id: reportId,
    guildId: data.guildId,
    type: data.type || 'user', // 'user' | 'message'
    reporterId: data.reporterId,
    reporterTag: data.reporterTag || 'Unknown',
    reporterAvatar: data.reporterAvatar || null,
    targetId: data.targetId || 'unknown',
    targetTag: data.targetTag || 'Unknown',
    targetAvatar: data.targetAvatar || null,
    category: data.category || 'other',
    reason: data.reason || 'Tidak ada alasan yang diberikan',
    proofUrl: data.proofUrl || null,
    proofAttachment: data.proofAttachment || null,
    messageId: data.messageId || null,
    channelId: data.channelId || null,
    messageContent: data.messageContent || null,
    messageUrl: data.messageUrl || null,
    status: 'pending', // 'pending' | 'investigating' | 'resolved' | 'dismissed'
    actionTaken: null,
    staffNotes: null,
    handledById: null,
    handledByTag: null,
    handledAt: null,
    threadId: null,
    logChannelId: data.logChannelId || null,
    logMessageId: data.logMessageId || null,
    createdAt: new Date().toISOString(),
  };

  store.list[reportId] = newReport;
  saveReports();
  return newReport;
}

function getReport(reportId) {
  const store = loadReports();
  return store.list[reportId] || null;
}

function updateReport(reportId, updates) {
  const store = loadReports();
  if (!store.list[reportId]) return null;

  store.list[reportId] = {
    ...store.list[reportId],
    ...updates,
    updatedAt: new Date().toISOString(),
  };

  saveReports();
  return store.list[reportId];
}

function getReportsByGuild(guildId, options = {}) {
  const store = loadReports();
  let reports = Object.values(store.list).filter((r) => r.guildId === guildId);

  if (options.status && options.status !== 'all') {
    reports = reports.filter((r) => r.status === options.status);
  }
  if (options.targetId) {
    reports = reports.filter((r) => r.targetId === options.targetId);
  }
  if (options.reporterId) {
    reports = reports.filter((r) => r.reporterId === options.reporterId);
  }

  // Urutkan dari yang terbaru
  reports.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const page = Math.max(1, options.page || 1);
  const limit = Math.max(1, options.limit || 10);
  const total = reports.length;
  const totalPages = Math.ceil(total / limit) || 1;
  const paginated = reports.slice((page - 1) * limit, page * limit);

  return {
    reports: paginated,
    total,
    page,
    totalPages,
  };
}

function getReportStats(guildId) {
  const store = loadReports();
  const reports = Object.values(store.list).filter((r) => r.guildId === guildId);

  const stats = {
    total: reports.length,
    pending: 0,
    investigating: 0,
    resolved: 0,
    dismissed: 0,
    byCategory: {},
  };

  for (const r of reports) {
    if (stats[r.status] !== undefined) {
      stats[r.status] += 1;
    }
    const cat = r.category || 'other';
    stats.byCategory[cat] = (stats.byCategory[cat] || 0) + 1;
  }

  return stats;
}

/**
 * Buat Embed Kaya untuk Saluran Moderator Staff
 */
function buildReportStaffEmbed(report, targetMember = null, guild = null) {
  const cat = REPORT_CATEGORIES[report.category] || REPORT_CATEGORIES.other;
  const statusInfo = REPORT_STATUSES[report.status] || REPORT_STATUSES.pending;
  const serverConfig = report.guildId ? getServerConfig(report.guildId) : null;

  const titleTemplate = serverConfig?.reportTitle || '🚨 [{id}] Laporan Pelanggaran: {category}';
  const descTemplate = serverConfig?.reportDesc || 'Sebuah pengaduan pelanggaran telah diajukan dan membutuhkan penanganan staf moderator.';
  const footerTemplate = serverConfig?.reportFooter || (guild ? '{guild} • Kasus #{id}' : 'Silhouette Moderation • Kasus #{id}');

  const finalTitle = titleTemplate.replace(/\{id\}/g, report.id).replace(/\{category\}/g, cat.label);
  const recentCount = report.guildId && report.targetId
    ? getRecentTargetReportCount(report.guildId, report.targetId, 24)
    : 0;
  const escalationBanner = recentCount >= 3
    ? `🔥 **PRIORITAS TINGGI:** Target ini sudah dilaporkan **${recentCount} kali** dalam 24 jam terakhir!\n\n`
    : '';
  const finalDesc = escalationBanner + descTemplate.replace(/\{id\}/g, report.id).replace(/\{category\}/g, cat.label);
  const finalFooter = footerTemplate.replace(/\{id\}/g, report.id).replace(/\{guild\}/g, guild?.name || '');
  const embedColor = serverConfig?.reportColor || statusInfo.color;

  const embed = new EmbedBuilder()
    .setColor(embedColor)
    .setTitle(finalTitle)
    .setDescription(finalDesc)
    .setTimestamp(new Date(report.createdAt));

  if (report.targetAvatar) {
    embed.setThumbnail(report.targetAvatar);
  }

  const fields = [
    {
      name: '👤 Pelapor',
      value: `<@${report.reporterId}>\n\`${report.reporterTag}\` (\`${report.reporterId}\`)`,
      inline: true,
    },
    {
      name: '🎯 Terlapor',
      value: `<@${report.targetId}>\n\`${report.targetTag}\` (\`${report.targetId}\`)`,
      inline: true,
    },
    {
      name: '⚖️ Kategori',
      value: `${cat.emoji} **${cat.label}**`,
      inline: true,
    },
    {
      name: '⏳ Status Kasus',
      value: `**${statusInfo.badge}**`,
      inline: true,
    },
    {
      name: '🛡️ Ditangani Oleh',
      value: report.handledByTag ? `**${report.handledByTag}**` : '_Belum Ada_',
      inline: true,
    },
    {
      name: '📅 Waktu Laporan',
      value: `<t:${Math.floor(new Date(report.createdAt).getTime() / 1000)}:R>`,
      inline: true,
    },
  ];

  // Tambahkan info akun jika targetMember ada
  if (targetMember) {
    const joinedTs = targetMember.joinedTimestamp
      ? Math.floor(targetMember.joinedTimestamp / 1000)
      : null;
    const createdTs = targetMember.user?.createdTimestamp
      ? Math.floor(targetMember.user.createdTimestamp / 1000)
      : null;

    let memberMeta = '';
    if (createdTs) memberMeta += `• Akun dibuat: <t:${createdTs}:d>\n`;
    if (joinedTs) memberMeta += `• Masuk server: <t:${joinedTs}:R>`;

    if (memberMeta) {
      fields.push({
        name: 'ℹ️ Info Akun Terlapor',
        value: memberMeta,
        inline: false,
      });
    }
  }

  // Pesan / Konten yang dilaporkan
  if (report.type === 'message' || report.messageContent) {
    let msgVal = '';
    if (report.messageUrl) {
      msgVal += `🔗 **[Klik untuk Menuju Pesan Asli](${report.messageUrl})**\n`;
    }
    if (report.messageContent) {
      const truncated =
        report.messageContent.length > 500
          ? report.messageContent.slice(0, 497) + '...'
          : report.messageContent;
      msgVal += `>>> ${truncated}`;
    }
    fields.push({
      name: '💬 Pesan yang Dilaporkan',
      value: msgVal || '_Tidak ada kutipan pesan_',
      inline: false,
    });
  }

  // Kronologi & Detail
  fields.push({
    name: '📝 Detail Kronologi & Alasan',
    value: report.reason ? `>>> ${report.reason}` : '_Tidak ada detail_',
    inline: false,
  });

  // Bukti Tautan
  if (report.proofUrl) {
    fields.push({
      name: '🔗 Tautan Bukti Tambahan',
      value: report.proofUrl,
      inline: false,
    });
  }

  // Jika ada tindakan yang diambil
  if (report.actionTaken) {
    fields.push({
      name: '🔨 Tindakan Yang Dieksekusi',
      value: `\`${report.actionTaken}\` oleh <@${report.handledById || report.handledByTag}>`,
      inline: false,
    });
  }

  // Catatan Staf
  if (report.staffNotes) {
    fields.push({
      name: '📋 Catatan Tim Moderator',
      value: `> ${report.staffNotes}`,
      inline: false,
    });
  }

  embed.addFields(fields);

  // Gambar lampiran bukti jika ada
  if (report.proofAttachment) {
    embed.setImage(report.proofAttachment);
  }

  embed.setFooter({
    text: finalFooter,
    iconURL: guild?.iconURL({ dynamic: true }) || undefined,
  });

  return embed;
}

/**
 * Buat Komponen Tombol Tindakan Moderator
 */
function buildReportStaffComponents(report) {
  const isClosed = report.status === 'resolved' || report.status === 'dismissed';

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`btn_report_warn|${report.id}`)
      .setLabel('Warn')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('⚠️')
      .setDisabled(isClosed),
    new ButtonBuilder()
      .setCustomId(`btn_report_timeout|${report.id}`)
      .setLabel('Timeout')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔇')
      .setDisabled(isClosed),
    new ButtonBuilder()
      .setCustomId(`btn_report_kick|${report.id}`)
      .setLabel('Kick')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('👢')
      .setDisabled(isClosed),
    new ButtonBuilder()
      .setCustomId(`btn_report_ban|${report.id}`)
      .setLabel('Ban')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🔨')
      .setDisabled(isClosed),
    new ButtonBuilder()
      .setCustomId(`btn_report_history|${report.id}`)
      .setLabel('Riwayat')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('📜')
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`btn_report_investigate|${report.id}`)
      .setLabel('Investigasi')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🟡')
      .setDisabled(report.status === 'investigating' || isClosed),
    new ButtonBuilder()
      .setCustomId(`btn_report_thread|${report.id}`)
      .setLabel('Thread Diskusi')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🧵')
      .setDisabled(Boolean(report.threadId)),
    new ButtonBuilder()
      .setCustomId(`btn_report_resolve|${report.id}`)
      .setLabel('Selesaikan')
      .setStyle(ButtonStyle.Success)
      .setEmoji('✅')
      .setDisabled(report.status === 'resolved'),
    new ButtonBuilder()
      .setCustomId(`btn_report_dismiss|${report.id}`)
      .setLabel('Tolak Laporan')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('❌')
      .setDisabled(report.status === 'dismissed')
  );

  return [row1, row2];
}

/**
 * Kirimkan notifikasi pembaruan ke DM pelapor secara elegan
 */
async function notifyReporter(client, report, statusTitle, detailMessage) {
  try {
    const user = await client.users.fetch(report.reporterId).catch(() => null);
    if (!user) return;

    const dmEmbed = new EmbedBuilder()
      .setColor(report.status === 'resolved' ? '#10B981' : report.status === 'dismissed' ? '#64748B' : '#5865F2')
      .setTitle(`📬 Pembaruan Laporan: [${report.id}]`)
      .setDescription(
        `Halo **${report.reporterTag}**, laporan pengaduan Anda telah diperbarui oleh Tim Moderator.\n\n**Status:** ${statusTitle}\n${detailMessage}`
      )
      .addFields(
        { name: '🎯 Terlapor', value: `<@${report.targetId}> (\`${report.targetTag}\`)`, inline: true },
        { name: '📂 Kategori', value: `${REPORT_CATEGORIES[report.category]?.label || report.category}`, inline: true }
      )
      .setFooter({ text: 'Terima kasih telah membantu menjaga komunitas kita tetap aman dan nyaman!' })
      .setTimestamp();

    await user.send({ embeds: [dmEmbed] }).catch(() => {});
  } catch (err) {
    // Abaikan jika DM ditutup pengguna
  }
}

module.exports = {
  REPORT_CATEGORIES,
  REPORT_STATUSES,
  loadReports,
  saveReports,
  flushReportsSync,
  createReport,
  getReport,
  updateReport,
  getReportsByGuild,
  getReportStats,
  buildReportStaffEmbed,
  buildReportStaffComponents,
  notifyReporter,
  checkReportCooldown,
  recordReportCooldown,
  hasOpenDuplicateReport,
  getRecentTargetReportCount,
  buildPublicReportPanel,
};
