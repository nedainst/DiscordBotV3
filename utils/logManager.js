const {
  EmbedBuilder,
  PermissionFlagsBits,
  AuditLogEvent,
  ChannelType,
  AttachmentBuilder,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../config/database.js');
const config = require('../config.json');

// Pelacak sesi voice untuk menghitung durasi member berada di voice channel
const voiceSessionMap = new Map();

function formatDuration(ms) {
  const totalSec = Math.max(1, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const parts = [];
  if (h > 0) parts.push(`${h}j`);
  if (m > 0) parts.push(`${m}m`);
  parts.push(`${s}d`);
  return parts.join(' ');
}

/**
 * Pemetaan Channel Tujuan Berdasarkan Kategori Log
 */
const CATEGORY_CHANNEL_MAP = {
  join: 'logJoinChannel',
  leave: 'logLeaveChannel',
  verify: 'logVerifyChannel',
  mod: 'logModChannel',
  moderation: 'logModChannel',
  msg: 'logMsgChannel',
  messages: 'logMsgChannel',
  voice: 'logVoiceChannel',
  server: 'logServerChannel',
  channels: 'logServerChannel',
  roles: 'logServerChannel',
  general: 'logChannel',
};

/**
 * Label & Deskripsi Human-Friendly untuk Setiap Kategori Log
 */
const CATEGORY_META = {
  join: {
    name: 'Log Masuk (Member Join)',
    emoji: '📥',
    key: 'logJoinChannel',
    catKey: 'members',
    color: config.colors?.success || '#10B981',
  },
  leave: {
    name: 'Log Keluar & Kick/Ban (Member Leave)',
    emoji: '📤',
    key: 'logLeaveChannel',
    catKey: 'members',
    color: config.colors?.danger || '#EF4444',
  },
  verify: {
    name: 'Log Verifikasi (Member Verify)',
    emoji: '🛡️',
    key: 'logVerifyChannel',
    catKey: 'members',
    color: config.colors?.primary || '#5865F2',
  },
  mod: {
    name: 'Log Moderasi & Keamanan (Mod Actions)',
    emoji: '⚖️',
    key: 'logModChannel',
    catKey: 'moderation',
    color: config.colors?.danger || '#EF4444',
  },
  msg: {
    name: 'Log Pesan (Hapus, Edit & Purge)',
    emoji: '💬',
    key: 'logMsgChannel',
    catKey: 'messages',
    color: config.colors?.warning || '#F59E0B',
  },
  voice: {
    name: 'Log Voice Chat (Join, Pindah & Mute)',
    emoji: '🔊',
    key: 'logVoiceChannel',
    catKey: 'voice',
    color: config.colors?.info || '#3B82F6',
  },
  server: {
    name: 'Log Saluran & Peran (Server Management)',
    emoji: '⚙️',
    key: 'logServerChannel',
    catKey: 'server',
    color: '#8B5CF6',
  },
  general: {
    name: 'Saluran Log Umum (Master Fallback)',
    emoji: '📋',
    key: 'logChannel',
    catKey: null,
    color: config.colors?.primary || '#5865F2',
  },
};

/**
 * Mencari channel tujuan log yang valid dengan fallback cerdas ke logChannel (Log Umum)
 */
function resolveLogChannel(guild, categoryKey) {
  if (!guild) return null;

  const serverConfig = getServerConfig(guild.id);
  const targetConfigProp = CATEGORY_CHANNEL_MAP[categoryKey] || 'logChannel';

  // 1. Ambil channel khusus jika telah ditentukan
  let channelId = serverConfig[targetConfigProp];

  // 2. Fallback ke Saluran Log Umum jika channel khusus belum disetel
  if (!channelId && targetConfigProp !== 'logChannel') {
    channelId = serverConfig.logChannel;
  }

  if (!channelId) return null;

  const channel = guild.channels.cache.get(channelId);
  if (!channel || !channel.isTextBased()) return null;

  // 3. Verifikasi izin bot di channel tujuan
  const botMember = guild.members.me;
  if (!botMember) return null;

  const perms = channel.permissionsFor(botMember);
  if (!perms || !perms.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
    return null;
  }

  return channel;
}

/**
 * Memeriksa apakah suatu kategori log diaktifkan oleh admin server
 */
function isCategoryEnabled(guildId, catKey) {
  if (!catKey) return true;
  const serverConfig = getServerConfig(guildId);
  const categories = serverConfig.logCategories || {};
  if (catKey === 'voice') return Boolean(categories.voice);
  if (catKey === 'channels' || catKey === 'roles') {
    if (categories.server === false) return false;
    return categories[catKey] !== false;
  }
  return categories[catKey] !== false;
}

/**
 * Memeriksa apakah channel termasuk daftar diabaikan (atau channel log itu sendiri untuk anti-loop)
 */
function isChannelIgnored(guildId, channelId) {
  if (!guildId || !channelId) return false;
  const cfg = getServerConfig(guildId);
  const ignored = Array.isArray(cfg.logIgnoredChannels) ? cfg.logIgnoredChannels : [];
  if (ignored.includes(channelId)) return true;

  // Anti-loop: abaikan event pesan yang terjadi di dalam channel log sendiri
  const logChanIds = [
    cfg.logChannel,
    cfg.logJoinChannel,
    cfg.logLeaveChannel,
    cfg.logVerifyChannel,
    cfg.logModChannel,
    cfg.logMsgChannel,
    cfg.logVoiceChannel,
    cfg.logServerChannel,
  ];
  return logChanIds.includes(channelId);
}

/**
 * Membaca entry Discord Audit Log terkini secara aman dan non-blocking
 */
async function fetchAuditLog(guild, type, targetId = null, maxAgeSeconds = 8) {
  if (!guild) return null;
  try {
    const botMember = guild.members.me;
    if (!botMember || !botMember.permissions.has(PermissionFlagsBits.ViewAuditLog)) {
      return null;
    }

    const auditLogs = await guild.fetchAuditLogs({ type, limit: 5 }).catch(() => null);
    if (!auditLogs || !auditLogs.entries) return null;

    const now = Date.now();
    const entry = auditLogs.entries.find((e) => {
      const isTargetMatch = targetId ? e.targetId === targetId || e.target?.id === targetId : true;
      const isFresh = now - e.createdTimestamp < maxAgeSeconds * 1000;
      return isTargetMatch && isFresh;
    });

    return entry || null;
  } catch {
    return null;
  }
}

/**
 * Mengirimkan Embed Log ke Channel Tujuan
 */
async function sendLog(guild, categoryKey, embed, extra = {}) {
  try {
    const channel = extra.channel || resolveLogChannel(guild, categoryKey);
    if (!channel) return null;
    return await channel.send({ embeds: [embed], ...extra }).catch(() => null);
  } catch (err) {
    console.error(`[LOG MANAGER ERROR] Gagal mengirim log (${categoryKey}):`, err.message);
    return null;
  }
}

/**
 * Helper Memotong Teks agar Sesuai Batas Karakter Discord Embed
 */
function truncate(str, max = 1000) {
  if (!str) return '';
  return str.length > max ? `${str.substring(0, max - 3)}...` : str;
}

// ==========================================
// KUMPULAN METODE PENCATATAN LOG AUDIT
// ==========================================

class LogManager {
  /**
   * 1. Log Tindakan Moderasi (Ban, Kick, Timeout, Warn, Clear, Lockdown, dll.)
   */
  static async logModeration(guild, { action, moderator, target, reason, fields = [], color = null }) {
    if (!guild || !isCategoryEnabled(guild.id, 'moderation')) return;

    const targetChannel = resolveLogChannel(guild, 'mod');
    if (!targetChannel) return;

    const targetText = target ? (target.id ? `${target} (\`${target.id}\`)` : `${target}`) : 'Tidak Diketahui';
    const modText = moderator
      ? (moderator.id ? `${moderator} (\`${moderator.tag || moderator.id}\`)` : `${moderator}`)
      : 'Sistem Keamanan Bot';
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      const rendered = await messageRenderer.render(guild.id, 'MOD_LOG_EMBED', {
        action,
        moderator,
        user: target,
        reason: truncate(reason || 'Tidak ada alasan yang dicantumkan', 500),
        guild,
      });

      if (rendered && rendered.embeds?.length > 0) {
        const logEmbed = rendered.embeds[0];
        if (fields && fields.length > 0 && typeof logEmbed.addFields === 'function') {
          logEmbed.addFields(fields);
        }
        return sendLog(guild, 'mod', logEmbed, { channel: targetChannel });
      }
    } catch (_) {}

    const embed = new EmbedBuilder()
      .setColor(color || config.colors?.danger || '#EF4444')
      .setTitle(`⚖️ Tindakan Moderasi: ${action}`)
      .setAuthor({
        name: moderator?.tag || moderator?.username || 'Sistem Keamanan Bot',
        iconURL: moderator?.displayAvatarURL?.({ dynamic: true }) || guild.iconURL({ dynamic: true }),
      })
      .addFields(
        { name: 'Target Pelanggar', value: targetText, inline: true },
        { name: 'Moderator Eksekutor', value: modText, inline: true },
        { name: 'Alasan Tindakan', value: truncate(reason || 'Tidak ada alasan yang dicantumkan', 500), inline: false },
        ...fields
      )
      .setFooter({ text: `${guild.name} • Audit Log Moderasi`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'mod', embed, { channel: targetChannel });
  }

  /**
   * 2. Log Pesan Dihapus (Message Delete)
   */
  static async logMessageDelete(message) {
    if (!message?.guild || message.author?.bot) return;
    if (!isCategoryEnabled(message.guild.id, 'messages')) return;
    if (isChannelIgnored(message.guild.id, message.channelId)) return;

    // Fast-Exit Instan: Cek apakah saluran log pesan aktif sebelum fetch audit logs
    const targetChannel = resolveLogChannel(message.guild, 'msg');
    if (!targetChannel) return;

    // Cek apakah ada moderator yang menghapus pesan ini via Audit Log
    const auditEntry = await fetchAuditLog(message.guild, AuditLogEvent.MessageDelete, message.author?.id, 5);
    const executor = auditEntry?.executor;
    const deletedByText = executor && executor.id !== message.author?.id
      ? `${executor} (\`${executor.tag}\`) *(Moderator)*`
      : `${message.author} *(Penulis Sendiri / Bot)*`;

    const contentText = message.content
      ? `\`\`\`\n${truncate(message.content, 900)}\n\`\`\``
      : '_Pesan tidak memiliki teks (hanya gambar/embed/tidak tercache)_';

    const createdUnix = message.createdTimestamp ? Math.floor(message.createdTimestamp / 1000) : null;

    const embed = new EmbedBuilder()
      .setColor(config.colors?.danger || '#EF4444')
      .setTitle('🗑️ Pesan Dihapus')
      .setAuthor({
        name: message.author?.tag || 'Pengguna Tidak Dikenal',
        iconURL: message.author?.displayAvatarURL?.({ dynamic: true }),
      })
      .addFields(
        { name: '👤 Penulis Pesan', value: `${message.author} (\`${message.author?.id}\`)`, inline: true },
        { name: '📍 Saluran', value: `${message.channel}`, inline: true },
        { name: '🧹 Dihapus Oleh', value: deletedByText, inline: true },
        ...(createdUnix ? [{ name: '🕒 Dikirim Pada', value: `<t:${createdUnix}:f> (<t:${createdUnix}:R>)`, inline: true }] : []),
        ...(message.id ? [{ name: '🆔 ID Pesan', value: `\`${message.id}\``, inline: true }] : []),
        { name: '📝 Isi Pesan yang Dihapus', value: contentText, inline: false }
      )
      .setFooter({ text: `${message.guild.name} • Activity Log Pesan`, iconURL: message.guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    // Jika ada lampiran gambar/file
    if (message.attachments?.size > 0) {
      const filesList = message.attachments.map((a) => `• [${a.name || 'File'}](${a.url}) (${(a.size / 1024).toFixed(1)} KB)`).join('\n');
      embed.addFields({
        name: `📎 Lampiran File (${message.attachments.size})`,
        value: truncate(filesList, 1000),
        inline: false,
      });

      const firstImage = message.attachments.find((a) => a.contentType?.startsWith('image/'));
      if (firstImage) {
        embed.setImage(firstImage.proxyURL || firstImage.url);
      }
    }

    return sendLog(message.guild, 'msg', embed, { channel: targetChannel });
  }

  /**
   * 3. Log Pesan Diedit (Message Update)
   */
  static async logMessageUpdate(oldMessage, newMessage) {
    const guild = newMessage?.guild || oldMessage?.guild;
    const author = newMessage?.author || oldMessage?.author;
    const channelId = newMessage?.channelId || oldMessage?.channelId;
    if (!guild || author?.bot) return;
    if (!isCategoryEnabled(guild.id, 'messages')) return;
    if (isChannelIgnored(guild.id, channelId)) return;

    if (oldMessage.content === newMessage.content) return;

    const targetChannel = resolveLogChannel(guild, 'msg');
    if (!targetChannel) return;

    const oldText = oldMessage.content ? `\`\`\`diff\n- ${truncate(oldMessage.content, 440).replace(/\n/g, '\n- ')}\n\`\`\`` : '_Tidak tercache / Kosong_';
    const newText = newMessage.content ? `\`\`\`diff\n+ ${truncate(newMessage.content, 440).replace(/\n/g, '\n+ ')}\n\`\`\`` : '_Kosong_';

    const embed = new EmbedBuilder()
      .setColor(config.colors?.warning || '#F59E0B')
      .setTitle('✏️ Pesan Diedit')
      .setAuthor({
        name: author.tag || 'Pengguna Tidak Dikenal',
        iconURL: author.displayAvatarURL?.({ dynamic: true }),
      })
      .addFields(
        { name: '👤 Penulis', value: `${author} (\`${author.id}\`)`, inline: true },
        { name: '📍 Saluran', value: `${newMessage.channel || oldMessage.channel}`, inline: true },
        { name: '🔗 Tautan Cepat', value: `[Lompat ke Pesan](${newMessage.url})`, inline: true },
        { name: '🔴 Sebelum Diedit', value: oldText, inline: false },
        { name: '🟢 Setelah Diedit', value: newText, inline: false }
      )
      .setFooter({ text: `${guild.name} • Activity Log Pesan`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'msg', embed, { channel: targetChannel });
  }

  /**
   * 4. Log Hapus Pesan Massal (Bulk Message Delete / Purge) + Transkrip .txt
   */
  static async logMessageBulkDelete(messages, channel) {
    const guild = channel?.guild;
    if (!guild || !isCategoryEnabled(guild.id, 'messages')) return;
    if (isChannelIgnored(guild.id, channel.id)) return;

    const targetChannel = resolveLogChannel(guild, 'msg');
    if (!targetChannel) return;

    const auditEntry = await fetchAuditLog(guild, AuditLogEvent.MessageBulkDelete, channel.id, 8);
    const executor = auditEntry?.executor;
    const executorText = executor ? `${executor} (\`${executor.tag}\`)` : 'Tidak Diketahui (Perintah Bot)';

    // Buat transkrip .txt dari pesan yang tercache (kronologis)
    const sorted = Array.from(messages.values())
      .filter((m) => m && (m.content || m.attachments?.size > 0))
      .sort((a, b) => (a.createdTimestamp || 0) - (b.createdTimestamp || 0));

    let transcriptAttachment = null;
    if (sorted.length > 0) {
      const lines = sorted.map((m) => {
        const ts = m.createdTimestamp ? new Date(m.createdTimestamp).toISOString() : '-';
        const tag = m.author?.tag || m.author?.id || 'Unknown';
        const att = m.attachments?.size ? ` [Lampiran: ${m.attachments.map((a) => a.name).join(', ')}]` : '';
        return `[${ts}] ${tag}: ${m.content || ''}${att}`;
      });
      const header = `=== TRANSKRIP PURGE #${channel.name} (${guild.name}) ===\nTotal: ${messages.size} pesan | Tercache: ${sorted.length} pesan\n\n`;
      transcriptAttachment = new AttachmentBuilder(Buffer.from(header + lines.join('\n'), 'utf-8'), {
        name: `purge-${channel.name}-${Date.now()}.txt`,
      });
    }

    const embed = new EmbedBuilder()
      .setColor(config.colors?.danger || '#EF4444')
      .setTitle('🧹 Pembersihan Pesan Massal (Purge / Clear)')
      .addFields(
        { name: '📍 Saluran', value: `${channel}`, inline: true },
        { name: '📊 Jumlah Pesan', value: `**${messages.size}** pesan`, inline: true },
        { name: '🧹 Dibersihkan Oleh', value: executorText, inline: true }
      )
      .setDescription(
        transcriptAttachment
          ? `📄 Transkrip **${sorted.length}** pesan yang tercache dilampirkan sebagai file \`.txt\` di bawah.`
          : '_Tidak ada isi pesan yang tercache untuk transkrip._'
      )
      .setFooter({ text: `${guild.name} • Activity Log Pesan`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    const extra = { channel: targetChannel };
    if (transcriptAttachment) extra.files = [transcriptAttachment];

    return sendLog(guild, 'msg', embed, extra);
  }

  /**
   * 5. Log Member Baru Bergabung (Guild Member Add)
   */
  static async logMemberJoin(member) {
    if (!member?.guild) return;
    if (!isCategoryEnabled(member.guild.id, 'members')) return;

    const targetChannel = resolveLogChannel(member.guild, 'join');
    if (!targetChannel) return;

    const serverConfig = getServerConfig(member.guild.id);
    const accountAgeMs = Date.now() - member.user.createdTimestamp;
    const accountAgeDays = accountAgeMs / (1000 * 60 * 60 * 24);
    const createdUnix = Math.floor(member.user.createdTimestamp / 1000);

    // 1. Peringatan Anti-Raid jika akun dibuat kurang dari 3 hari
    if (serverConfig.antiRaid && accountAgeDays < 3) {
      const raidEmbed = new EmbedBuilder()
        .setColor(config.colors?.danger || '#EF4444')
        .setTitle('🚨 Peringatan Anti-Raid: Akun Terlalu Baru!')
        .setDescription(
          `Pengguna ${member.user} baru saja bergabung, namun akun Discord-nya baru dibuat kurang dari 3 hari lalu!\n` +
          `**Perhatian:** Waspadai potensi akun alt, bot spam, atau serangan raid massal.`
        )
        .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: 'Pengguna', value: `${member.user} (\`${member.user.tag}\`)`, inline: true },
          { name: 'ID Pengguna', value: `\`${member.id}\``, inline: true },
          { name: 'Waktu Pembuatan Akun', value: `<t:${createdUnix}:F> (<t:${createdUnix}:R>)`, inline: false }
        )
        .setFooter({ text: 'Sistem Deteksi Anti-Raid Otomatis' })
        .setTimestamp();

      await sendLog(member.guild, 'join', raidEmbed, { channel: targetChannel });
    }

    const trustBadge = member.user.bot
      ? '🤖 Akun Bot'
      : accountAgeDays < 3
        ? '🔴 Waspada (Akun < 3 Hari)'
        : accountAgeDays < 14
          ? '🟡 Akun Baru (< 14 Hari)'
          : '🟢 Aman (Akun Terverifikasi Usia)';

    // 2. Log Member Masuk Normal
    const embed = new EmbedBuilder()
      .setColor(config.colors?.success || '#10B981')
      .setTitle(member.user.bot ? '🤖 Bot Baru Ditambahkan' : '📥 Member Baru Bergabung')
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
      .addFields(
        { name: '👤 Member', value: `${member.user} (\`${member.user.tag}\`)`, inline: true },
        { name: '🆔 ID Pengguna', value: `\`${member.id}\``, inline: true },
        { name: '🛡️ Skor Kepercayaan', value: trustBadge, inline: true },
        { name: '📅 Usia Akun', value: `<t:${createdUnix}:D> (<t:${createdUnix}:R>)`, inline: true },
        { name: '👥 Total Anggota', value: `**${member.guild.memberCount}** anggota`, inline: true }
      )
      .setFooter({ text: `${member.guild.name} • Activity Log Member`, iconURL: member.guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(member.guild, 'join', embed, { channel: targetChannel });
  }

  /**
   * 6. Log Member Keluar / Kick / Ban (Guild Member Remove)
   */
  static async logMemberLeave(member) {
    if (!member?.guild) return;
    if (!isCategoryEnabled(member.guild.id, 'members')) return;

    const targetChannel = resolveLogChannel(member.guild, 'leave');
    if (!targetChannel) return;

    const joinedUnix = member.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : null;
    const userTag = member.user?.tag || member.id;

    // Cek Audit Log untuk mendeteksi apakah di-Kick atau di-Ban
    const [kickEntry, banEntry] = await Promise.all([
      fetchAuditLog(member.guild, AuditLogEvent.MemberKick, member.id, 6),
      fetchAuditLog(member.guild, AuditLogEvent.MemberBanAdd, member.id, 6),
    ]);

    let title = '📤 Member Meninggalkan Server';
    let color = config.colors?.danger || '#EF4444';
    let actionInfo = null;

    if (banEntry) {
      title = '🔨 Member Diblokir (Banned) dari Server';
      color = '#B91C1C';
      actionInfo = {
        name: 'Eksekutor Ban',
        value: `${banEntry.executor || 'Moderator'} | Alasan: \`${banEntry.reason || 'Tidak ada alasan'}\``,
      };
    } else if (kickEntry) {
      title = '👢 Member Dikeluarkan (Kicked) dari Server';
      color = '#EA580C';
      actionInfo = {
        name: 'Eksekutor Kick',
        value: `${kickEntry.executor || 'Moderator'} | Alasan: \`${kickEntry.reason || 'Tidak ada alasan'}\``,
      };
    }

    const prevRoles = member.roles?.cache
      ? member.roles.cache
          .filter((r) => r.id !== member.guild.id)
          .sort((a, b) => b.position - a.position)
          .map((r) => `${r}`)
      : [];
    const rolesSummary = prevRoles.length > 0
      ? truncate(prevRoles.slice(0, 15).join(', ') + (prevRoles.length > 15 ? ` (+${prevRoles.length - 15} lainnya)` : ''), 900)
      : '_Tidak memiliki role khusus_';

    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle(title)
      .setThumbnail(member.user?.displayAvatarURL?.({ dynamic: true }) || null)
      .addFields(
        { name: '👤 Member', value: `${member.user || member.id} (\`${userTag}\`)`, inline: true },
        { name: '🆔 ID Pengguna', value: `\`${member.id}\``, inline: true },
        { name: '👥 Sisa Anggota', value: `**${member.guild.memberCount}** anggota`, inline: true },
        {
          name: '📅 Lama Bergabung',
          value: joinedUnix ? `<t:${joinedUnix}:D> (<t:${joinedUnix}:R>)` : '_Tidak diketahui_',
          inline: false,
        },
        { name: `🎭 Role Terakhir (${prevRoles.length})`, value: rolesSummary, inline: false }
      )
      .setFooter({ text: `${member.guild.name} • Activity Log Member`, iconURL: member.guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    if (actionInfo) {
      embed.addFields({ name: actionInfo.name, value: actionInfo.value, inline: false });
    }

    return sendLog(member.guild, 'leave', embed, { channel: targetChannel });
  }

  /**
   * 7. Log Perubahan Profil & Role Member (Guild Member Update)
   */
  static async logMemberUpdate(oldMember, newMember) {
    const guild = newMember?.guild;
    if (!guild || !isCategoryEnabled(guild.id, 'members')) return;

    // 1. Cek Penambahan/Pengurangan Role
    const oldRoles = oldMember.roles.cache;
    const newRoles = newMember.roles.cache;

    if (oldRoles.size !== newRoles.size) {
      const addedRoles = newRoles.filter((r) => !oldRoles.has(r.id));
      const removedRoles = oldRoles.filter((r) => !newRoles.has(r.id));

      if (addedRoles.size > 0 || removedRoles.size > 0) {
        const auditEntry = await fetchAuditLog(guild, AuditLogEvent.MemberRoleUpdate, newMember.id, 6);
        const executor = auditEntry?.executor;

        const embed = new EmbedBuilder()
          .setColor(config.colors?.info || '#3B82F6')
          .setTitle('🎭 Perubahan Role Member')
          .setThumbnail(newMember.user.displayAvatarURL({ dynamic: true }))
          .addFields(
            { name: 'Member', value: `${newMember.user} (\`${newMember.user.tag}\`)`, inline: true },
            { name: 'Diubah Oleh', value: executor ? `${executor} (\`${executor.tag}\`)` : 'Sistem / Bot', inline: true }
          )
          .setFooter({ text: `${guild.name} • Audit Member`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
          .setTimestamp();

        if (addedRoles.size > 0) {
          embed.addFields({
            name: '➕ Role Ditambahkan',
            value: addedRoles.map((r) => `${r}`).join(', '),
            inline: false,
          });
        }

        if (removedRoles.size > 0) {
          embed.addFields({
            name: '➖ Role Dicabut',
            value: removedRoles.map((r) => `${r}`).join(', '),
            inline: false,
          });
        }

        await sendLog(guild, 'server', embed);
      }
    }

    // 2. Cek Perubahan Nickname
    if (oldMember.nickname !== newMember.nickname) {
      const embed = new EmbedBuilder()
        .setColor(config.colors?.warning || '#F59E0B')
        .setTitle('✏️ Perubahan Nickname Member')
        .setThumbnail(newMember.user.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: 'Member', value: `${newMember.user} (\`${newMember.user.tag}\`)`, inline: true },
          { name: 'Sebelumnya', value: oldMember.nickname ? `\`${oldMember.nickname}\`` : '_Nama Asli Discord_', inline: true },
          { name: 'Sekarang', value: newMember.nickname ? `\`${newMember.nickname}\`` : '_Direset ke Nama Asli_', inline: true }
        )
        .setFooter({ text: `${guild.name} • Audit Member`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      await sendLog(guild, 'server', embed);
    }

    // 2b. Cek Perubahan Status Server Boost
    const wasBoosting = Boolean(oldMember.premiumSinceTimestamp);
    const isBoosting = Boolean(newMember.premiumSinceTimestamp);
    if (wasBoosting !== isBoosting) {
      const embed = new EmbedBuilder()
        .setColor(isBoosting ? '#F47FFF' : '#6B7280')
        .setTitle(isBoosting ? '🚀 Member Melakukan Server Boost!' : '💔 Server Boost Berakhir')
        .setThumbnail(newMember.user.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: '👤 Member', value: `${newMember.user} (\`${newMember.user.tag}\`)`, inline: true },
          { name: '✨ Total Boost Server', value: `**${guild.premiumSubscriptionCount || 0}** Boost (Tier ${guild.premiumTier || 0})`, inline: true }
        )
        .setFooter({ text: `${guild.name} • Activity Log Member`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      await sendLog(guild, 'join', embed);
    }

    // 3. Cek Status Timeout (Communication Disabled)
    const oldTimeout = oldMember.communicationDisabledUntilTimestamp;
    const newTimeout = newMember.communicationDisabledUntilTimestamp;
    if (oldTimeout !== newTimeout) {
      const isTimeoutAdded = newMember.isCommunicationDisabled();
      const auditEntry = await fetchAuditLog(guild, AuditLogEvent.MemberUpdate, newMember.id, 6);
      const executor = auditEntry?.executor;
      const reason = auditEntry?.reason || 'Tidak ada alasan';

      if (isTimeoutAdded) {
        const timeoutUntilUnix = Math.floor(newTimeout / 1000);
        const embed = new EmbedBuilder()
          .setColor(config.colors?.danger || '#EF4444')
          .setTitle('⏳ Member Diberi Timeout (Mute)')
          .setThumbnail(newMember.user.displayAvatarURL({ dynamic: true }))
          .addFields(
            { name: 'Member', value: `${newMember.user} (\`${newMember.user.tag}\`)`, inline: true },
            { name: 'Moderator', value: executor ? `${executor} (\`${executor.tag}\`)` : 'Sistem Bot', inline: true },
            { name: 'Berakhir Pada', value: `<t:${timeoutUntilUnix}:F> (<t:${timeoutUntilUnix}:R>)`, inline: false },
            { name: 'Alasan', value: truncate(reason, 500), inline: false }
          )
          .setFooter({ text: `${guild.name} • Audit Moderasi`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
          .setTimestamp();

        await sendLog(guild, 'mod', embed);
      } else if (oldMember.isCommunicationDisabled()) {
        const embed = new EmbedBuilder()
          .setColor(config.colors?.success || '#10B981')
          .setTitle('⏱️ Timeout Member Dicabut (Untimeout)')
          .setThumbnail(newMember.user.displayAvatarURL({ dynamic: true }))
          .addFields(
            { name: 'Member', value: `${newMember.user} (\`${newMember.user.tag}\`)`, inline: true },
            { name: 'Moderator', value: executor ? `${executor} (\`${executor.tag}\`)` : 'Sistem Bot', inline: true }
          )
          .setFooter({ text: `${guild.name} • Audit Moderasi`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
          .setTimestamp();

        await sendLog(guild, 'mod', embed);
      }
    }
  }

  /**
   * 8. Log Aktivitas Voice Channel (Voice State Update)
   */
  static async logVoiceState(oldState, newState) {
    const guild = newState?.guild || oldState?.guild;
    const member = newState?.member || oldState?.member;
    if (!guild || !member || member.user.bot) return;
    if (!isCategoryEnabled(guild.id, 'voice')) return;

    const targetChannel = resolveLogChannel(guild, 'voice');
    if (!targetChannel) return;

    const avatarUrl = member.user.displayAvatarURL({ dynamic: true });
    const sessionKey = `${guild.id}:${member.id}`;

    // 1. Bergabung ke Voice Channel
    if (!oldState.channelId && newState.channelId) {
      voiceSessionMap.set(sessionKey, Date.now());
      const embed = new EmbedBuilder()
        .setColor(config.colors?.success || '#10B981')
        .setTitle('🔊 Bergabung ke Voice Channel')
        .setThumbnail(avatarUrl)
        .addFields(
          { name: '👤 Member', value: `${member.user} (\`${member.user.tag}\`)`, inline: true },
          { name: '📍 Saluran Voice', value: `${newState.channel}`, inline: true },
          { name: '👥 Peserta Saat Ini', value: `**${newState.channel?.members?.size || 1}** orang`, inline: true }
        )
        .setFooter({ text: `${guild.name} • Activity Log Voice`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      return sendLog(guild, 'voice', embed, { channel: targetChannel });
    }

    // 2. Meninggalkan Voice Channel (hitung durasi + cek apakah di-disconnect staf)
    if (oldState.channelId && !newState.channelId) {
      const joinedAt = voiceSessionMap.get(sessionKey);
      voiceSessionMap.delete(sessionKey);
      const durationText = joinedAt ? formatDuration(Date.now() - joinedAt) : 'Tidak tercatat';

      const disconnectAudit = await fetchAuditLog(guild, AuditLogEvent.MemberDisconnect, null, 5);
      const disconnectedBy = disconnectAudit?.executor && disconnectAudit.executor.id !== member.id
        ? `${disconnectAudit.executor} (\`${disconnectAudit.executor.tag}\`)`
        : null;

      const embed = new EmbedBuilder()
        .setColor(disconnectedBy ? '#DC2626' : (config.colors?.danger || '#EF4444'))
        .setTitle(disconnectedBy ? '⛔ Dikeluarkan dari Voice Channel' : '🔇 Meninggalkan Voice Channel')
        .setThumbnail(avatarUrl)
        .addFields(
          { name: '👤 Member', value: `${member.user} (\`${member.user.tag}\`)`, inline: true },
          { name: '📍 Saluran Voice', value: `${oldState.channel || 'Voice Channel'}`, inline: true },
          { name: '⏱️ Durasi Sesi', value: `\`${durationText}\``, inline: true },
          ...(disconnectedBy ? [{ name: '🛡️ Di-disconnect Oleh', value: disconnectedBy, inline: false }] : [])
        )
        .setFooter({ text: `${guild.name} • Activity Log Voice`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      return sendLog(guild, 'voice', embed, { channel: targetChannel });
    }

    // 3. Berpindah Voice Channel (cek apakah dipindahkan staf)
    if (oldState.channelId && newState.channelId && oldState.channelId !== newState.channelId) {
      if (!voiceSessionMap.has(sessionKey)) voiceSessionMap.set(sessionKey, Date.now());
      const moveAudit = await fetchAuditLog(guild, AuditLogEvent.MemberMove, null, 5);
      const movedBy = moveAudit?.executor && moveAudit.executor.id !== member.id
        ? `${moveAudit.executor} (\`${moveAudit.executor.tag}\`)`
        : null;

      const embed = new EmbedBuilder()
        .setColor(config.colors?.info || '#3B82F6')
        .setTitle(movedBy ? '🔀 Dipindahkan ke Voice Channel Lain' : '🔄 Berpindah Voice Channel')
        .setThumbnail(avatarUrl)
        .addFields(
          { name: '👤 Member', value: `${member.user} (\`${member.user.tag}\`)`, inline: true },
          { name: '📤 Dari Saluran', value: `${oldState.channel || 'Voice Channel'}`, inline: true },
          { name: '📥 Ke Saluran', value: `${newState.channel || 'Voice Channel'}`, inline: true },
          ...(movedBy ? [{ name: '🛡️ Dipindahkan Oleh', value: movedBy, inline: false }] : [])
        )
        .setFooter({ text: `${guild.name} • Activity Log Voice`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      return sendLog(guild, 'voice', embed, { channel: targetChannel });
    }

    // 4. Server Mute / Unmute
    if (oldState.serverMute !== newState.serverMute) {
      const isMuted = newState.serverMute;
      const embed = new EmbedBuilder()
        .setColor(isMuted ? config.colors?.danger || '#EF4444' : config.colors?.success || '#10B981')
        .setTitle(isMuted ? '🎙️ Server Mute Diterapkan' : '🎙️ Server Mute Dicabut')
        .setThumbnail(avatarUrl)
        .addFields(
          { name: '👤 Member', value: `${member.user} (\`${member.user.tag}\`)`, inline: true },
          { name: '📍 Saluran Voice', value: `${newState.channel || oldState.channel}`, inline: true },
          { name: '📌 Status', value: isMuted ? '🔴 Mikrofon Dimatikan Server' : '🟢 Mikrofon Diizinkan Kembali', inline: true }
        )
        .setFooter({ text: `${guild.name} • Activity Log Voice`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      return sendLog(guild, 'voice', embed, { channel: targetChannel });
    }

    // 5. Server Deafen / Undeafen
    if (oldState.serverDeaf !== newState.serverDeaf) {
      const isDeaf = newState.serverDeaf;
      const embed = new EmbedBuilder()
        .setColor(isDeaf ? config.colors?.danger || '#EF4444' : config.colors?.success || '#10B981')
        .setTitle(isDeaf ? '🎧 Server Deafen Diterapkan' : '🎧 Server Deafen Dicabut')
        .setThumbnail(avatarUrl)
        .addFields(
          { name: '👤 Member', value: `${member.user} (\`${member.user.tag}\`)`, inline: true },
          { name: '📍 Saluran Voice', value: `${newState.channel || oldState.channel}`, inline: true },
          { name: '📌 Status', value: isDeaf ? '🔴 Headphone Dimatikan Server' : '🟢 Headphone Diizinkan Kembali', inline: true }
        )
        .setFooter({ text: `${guild.name} • Activity Log Voice`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      return sendLog(guild, 'voice', embed, { channel: targetChannel });
    }

    // 6. Live Stream (Screen Share)
    if (oldState.streaming !== newState.streaming) {
      const isLive = newState.streaming;
      const embed = new EmbedBuilder()
        .setColor(isLive ? '#8B5CF6' : '#6B7280')
        .setTitle(isLive ? '📺 Mulai Live Stream (Screen Share)' : '📺 Mengakhiri Live Stream')
        .setThumbnail(avatarUrl)
        .addFields(
          { name: '👤 Member', value: `${member.user} (\`${member.user.tag}\`)`, inline: true },
          { name: '📍 Saluran Voice', value: `${newState.channel || oldState.channel}`, inline: true }
        )
        .setFooter({ text: `${guild.name} • Activity Log Voice`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      return sendLog(guild, 'voice', embed, { channel: targetChannel });
    }

    // 7. Kamera (Video)
    if (oldState.selfVideo !== newState.selfVideo) {
      const isCam = newState.selfVideo;
      const embed = new EmbedBuilder()
        .setColor(isCam ? '#10B981' : '#6B7280')
        .setTitle(isCam ? '📷 Menyalakan Kamera di Voice' : '📷 Mematikan Kamera di Voice')
        .setThumbnail(avatarUrl)
        .addFields(
          { name: '👤 Member', value: `${member.user} (\`${member.user.tag}\`)`, inline: true },
          { name: '📍 Saluran Voice', value: `${newState.channel || oldState.channel}`, inline: true }
        )
        .setFooter({ text: `${guild.name} • Activity Log Voice`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      return sendLog(guild, 'voice', embed, { channel: targetChannel });
    }
  }

  /**
   * 9. Log Saluran Dibuat (Channel Create)
   */
  static async logChannelCreate(channel) {
    const guild = channel?.guild;
    if (!guild || channel.isThread?.() || !isCategoryEnabled(guild.id, 'channels')) return;

    const auditEntry = await fetchAuditLog(guild, AuditLogEvent.ChannelCreate, channel.id, 6);
    const executor = auditEntry?.executor;

    const embed = new EmbedBuilder()
      .setColor(config.colors?.success || '#10B981')
      .setTitle('📁 Saluran Baru Dibuat')
      .addFields(
        { name: 'Nama Saluran', value: `${channel} (\`${channel.name}\`)`, inline: true },
        { name: 'ID Saluran', value: `\`${channel.id}\``, inline: true },
        { name: 'Tipe Saluran', value: `\`${ChannelType[channel.type] || channel.type}\``, inline: true },
        { name: 'Kategori Induk', value: channel.parent ? `${channel.parent.name}` : '_Tidak Ada Kategori_', inline: true },
        { name: 'Dibuat Oleh', value: executor ? `${executor} (\`${executor.tag}\`)` : 'Tidak Diketahui', inline: true }
      )
      .setFooter({ text: `${guild.name} • Audit Saluran`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'server', embed);
  }

  /**
   * 10. Log Saluran Dihapus (Channel Delete)
   */
  static async logChannelDelete(channel) {
    const guild = channel?.guild;
    if (!guild || channel.isThread?.() || !isCategoryEnabled(guild.id, 'channels')) return;

    const auditEntry = await fetchAuditLog(guild, AuditLogEvent.ChannelDelete, channel.id, 6);
    const executor = auditEntry?.executor;

    const embed = new EmbedBuilder()
      .setColor(config.colors?.danger || '#EF4444')
      .setTitle('🗑️ Saluran Dihapus')
      .addFields(
        { name: 'Nama Saluran Terhapus', value: `\`#${channel.name}\``, inline: true },
        { name: 'ID Saluran', value: `\`${channel.id}\``, inline: true },
        { name: 'Tipe Saluran', value: `\`${ChannelType[channel.type] || channel.type}\``, inline: true },
        { name: 'Kategori Sebelumnya', value: channel.parent ? `${channel.parent.name}` : '_Tidak Ada Kategori_', inline: true },
        { name: 'Dihapus Oleh', value: executor ? `${executor} (\`${executor.tag}\`)` : 'Tidak Diketahui', inline: true }
      )
      .setFooter({ text: `${guild.name} • Audit Saluran`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'server', embed);
  }

  /**
   * 11. Log Saluran Diperbarui (Channel Update)
   */
  static async logChannelUpdate(oldChannel, newChannel) {
    const guild = newChannel?.guild;
    if (!guild || newChannel.isThread?.() || !isCategoryEnabled(guild.id, 'channels')) return;

    const changes = [];
    if (oldChannel.name !== newChannel.name) {
      changes.push(`• **Nama:** \`${oldChannel.name}\` ➔ \`${newChannel.name}\``);
    }
    if (oldChannel.topic !== newChannel.topic) {
      changes.push(`• **Topik Saluran Diubah**`);
    }
    if (oldChannel.rateLimitPerUser !== newChannel.rateLimitPerUser) {
      changes.push(`• **Slowmode:** \`${oldChannel.rateLimitPerUser || 0}s\` ➔ \`${newChannel.rateLimitPerUser || 0}s\``);
    }
    if (oldChannel.nsfw !== newChannel.nsfw) {
      changes.push(`• **Status NSFW:** \`${oldChannel.nsfw ? 'Aktif' : 'Nonaktif'}\` ➔ \`${newChannel.nsfw ? 'Aktif' : 'Nonaktif'}\``);
    }
    if (oldChannel.parentId !== newChannel.parentId) {
      const oldCat = oldChannel.parent?.name || 'Tanpa Kategori';
      const newCat = newChannel.parent?.name || 'Tanpa Kategori';
      changes.push(`• **Kategori Induk:** \`${oldCat}\` ➔ \`${newCat}\``);
    }

    if (changes.length === 0) return;

    const auditEntry = await fetchAuditLog(guild, AuditLogEvent.ChannelUpdate, newChannel.id, 6);
    const executor = auditEntry?.executor;

    const embed = new EmbedBuilder()
      .setColor(config.colors?.warning || '#F59E0B')
      .setTitle('⚙️ Saluran Diperbarui')
      .addFields(
        { name: 'Saluran', value: `${newChannel} (\`${newChannel.name}\`)`, inline: true },
        { name: 'Diperbarui Oleh', value: executor ? `${executor} (\`${executor.tag}\`)` : 'Tidak Diketahui', inline: true },
        { name: 'Detail Perubahan', value: changes.join('\n'), inline: false }
      )
      .setFooter({ text: `${guild.name} • Audit Saluran`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'server', embed);
  }

  /**
   * 12. Log Role Dibuat (Role Create)
   */
  static async logRoleCreate(role) {
    const guild = role?.guild;
    if (!guild || !isCategoryEnabled(guild.id, 'roles')) return;

    const auditEntry = await fetchAuditLog(guild, AuditLogEvent.RoleCreate, role.id, 6);
    const executor = auditEntry?.executor;

    const embed = new EmbedBuilder()
      .setColor(role.hexColor && role.hexColor !== '#000000' ? role.hexColor : config.colors?.success || '#10B981')
      .setTitle('✨ Role Baru Dibuat')
      .addFields(
        { name: 'Nama Role', value: `${role} (\`${role.name}\`)`, inline: true },
        { name: 'ID Role', value: `\`${role.id}\``, inline: true },
        { name: 'Warna Hex', value: `\`${role.hexColor}\``, inline: true },
        { name: 'Dibuat Oleh', value: executor ? `${executor} (\`${executor.tag}\`)` : 'Tidak Diketahui', inline: true }
      )
      .setFooter({ text: `${guild.name} • Audit Role`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'server', embed);
  }

  /**
   * 13. Log Role Dihapus (Role Delete)
   */
  static async logRoleDelete(role) {
    const guild = role?.guild;
    if (!guild || !isCategoryEnabled(guild.id, 'roles')) return;

    const auditEntry = await fetchAuditLog(guild, AuditLogEvent.RoleDelete, role.id, 6);
    const executor = auditEntry?.executor;

    const embed = new EmbedBuilder()
      .setColor(config.colors?.danger || '#EF4444')
      .setTitle('🗑️ Role Dihapus')
      .addFields(
        { name: 'Nama Role Terhapus', value: `\`@${role.name}\``, inline: true },
        { name: 'ID Role', value: `\`${role.id}\``, inline: true },
        { name: 'Warna Sebelumnya', value: `\`${role.hexColor}\``, inline: true },
        { name: 'Dihapus Oleh', value: executor ? `${executor} (\`${executor.tag}\`)` : 'Tidak Diketahui', inline: true }
      )
      .setFooter({ text: `${guild.name} • Audit Role`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'server', embed);
  }

  /**
   * 14. Log Role Diperbarui (Role Update)
   */
  static async logRoleUpdate(oldRole, newRole) {
    const guild = newRole?.guild;
    if (!guild || !isCategoryEnabled(guild.id, 'roles')) return;

    const changes = [];
    if (oldRole.name !== newRole.name) {
      changes.push(`• **Nama:** \`${oldRole.name}\` ➔ \`${newRole.name}\``);
    }
    if (oldRole.hexColor !== newRole.hexColor) {
      changes.push(`• **Warna:** \`${oldRole.hexColor}\` ➔ \`${newRole.hexColor}\``);
    }
    if (oldRole.hoist !== newRole.hoist) {
      changes.push(`• **Tampilkan Terpisah:** \`${oldRole.hoist ? 'Ya' : 'Tidak'}\` ➔ \`${newRole.hoist ? 'Ya' : 'Tidak'}\``);
    }
    if (oldRole.mentionable !== newRole.mentionable) {
      changes.push(`• **Dapat Dimention:** \`${oldRole.mentionable ? 'Ya' : 'Tidak'}\` ➔ \`${newRole.mentionable ? 'Ya' : 'Tidak'}\``);
    }

    // Periksa apakah izin penting berubah
    const oldPerms = oldRole.permissions;
    const newPerms = newRole.permissions;
    if (!oldPerms.equals(newPerms)) {
      const diff = newPerms.missing(oldPerms); // Izin yang dicabut
      const added = oldPerms.missing(newPerms); // Izin yang diberikan
      if (added.length > 0) changes.push(`• **Izin Ditambahkan:** \`${added.join(', ')}\``);
      if (diff.length > 0) changes.push(`• **Izin Dicabut:** \`${diff.join(', ')}\``);
    }

    if (changes.length === 0) return;

    const auditEntry = await fetchAuditLog(guild, AuditLogEvent.RoleUpdate, newRole.id, 6);
    const executor = auditEntry?.executor;

    const embed = new EmbedBuilder()
      .setColor(newRole.hexColor && newRole.hexColor !== '#000000' ? newRole.hexColor : config.colors?.warning || '#F59E0B')
      .setTitle('🛡️ Role Diperbarui')
      .addFields(
        { name: 'Role', value: `${newRole} (\`${newRole.name}\`)`, inline: true },
        { name: 'Diperbarui Oleh', value: executor ? `${executor} (\`${executor.tag}\`)` : 'Tidak Diketahui', inline: true },
        { name: 'Perubahan', value: changes.join('\n'), inline: false }
      )
      .setFooter({ text: `${guild.name} • Audit Role`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'server', embed);
  }

  /**
   * 15. Log Pemblokiran Discord Langsung (Guild Ban Add)
   */
  static async logBanAdd(guild, ban) {
    if (!guild || !isCategoryEnabled(guild.id, 'moderation')) return;

    const auditEntry = await fetchAuditLog(guild, AuditLogEvent.MemberBanAdd, ban.user?.id, 6);
    const executor = auditEntry?.executor;
    const reason = ban.reason || auditEntry?.reason || 'Tidak ada alasan yang dicantumkan';

    const embed = new EmbedBuilder()
      .setColor(config.colors?.danger || '#EF4444')
      .setTitle('🔨 Anggota Diblokir Permanen (Ban)')
      .setThumbnail(ban.user?.displayAvatarURL?.({ dynamic: true }) || null)
      .addFields(
        { name: 'Pengguna Diblokir', value: `${ban.user} (\`${ban.user?.tag || ban.user?.id}\`)`, inline: true },
        { name: 'ID Pengguna', value: `\`${ban.user?.id}\``, inline: true },
        { name: 'Moderator Eksekutor', value: executor ? `${executor} (\`${executor.tag}\`)` : 'Tidak Tercatat di Audit', inline: true },
        { name: 'Alasan Pemblokiran', value: truncate(reason, 500), inline: false }
      )
      .setFooter({ text: `${guild.name} • Audit Moderasi Discord`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'mod', embed);
  }

  /**
   * 16. Log Pembatalan Pemblokiran Discord Langsung (Guild Ban Remove)
   */
  static async logBanRemove(guild, ban) {
    if (!guild || !isCategoryEnabled(guild.id, 'moderation')) return;

    const auditEntry = await fetchAuditLog(guild, AuditLogEvent.MemberBanRemove, ban.user?.id, 6);
    const executor = auditEntry?.executor;

    const embed = new EmbedBuilder()
      .setColor(config.colors?.success || '#10B981')
      .setTitle('🔓 Pemblokiran Dibatalkan (Unban)')
      .setThumbnail(ban.user?.displayAvatarURL?.({ dynamic: true }) || null)
      .addFields(
        { name: 'Pengguna', value: `${ban.user} (\`${ban.user?.tag || ban.user?.id}\`)`, inline: true },
        { name: 'ID Pengguna', value: `\`${ban.user?.id}\``, inline: true },
        { name: 'Moderator', value: executor ? `${executor} (\`${executor.tag}\`)` : 'Tidak Tercatat di Audit', inline: true }
      )
      .setFooter({ text: `${guild.name} • Audit Moderasi Discord`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'mod', embed);
  }

  /**
   * 17. Log Keberhasilan Verifikasi Member
   */
  static async logVerifySuccess(guild, member, { roleGiven, roleRemoved = null, method = 'Otomatis', notes = null } = {}) {
    if (!guild || !isCategoryEnabled(guild.id, 'members')) return;

    const user = member?.user || member;
    const embed = new EmbedBuilder()
      .setColor(config.colors?.success || '#10B981')
      .setTitle('🛡️ Member Baru Terverifikasi')
      .setThumbnail(user?.displayAvatarURL?.({ dynamic: true }) || null)
      .addFields(
        { name: 'Member', value: `${user} (\`${user?.tag || user?.id}\`)`, inline: true },
        { name: 'ID Pengguna', value: `\`${user?.id}\``, inline: true },
        { name: 'Metode', value: method, inline: true },
        { name: 'Role Diberikan', value: roleGiven ? `<@&${roleGiven}>` : '`Tidak ada`', inline: true }
      );

    if (roleRemoved) {
      embed.addFields({ name: 'Role Dicabut', value: `<@&${roleRemoved}>`, inline: true });
    }

    if (user?.createdTimestamp) {
      embed.addFields({
        name: 'Usia Akun Discord',
        value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`,
        inline: true,
      });
    }

    if (member?.joinedTimestamp) {
      embed.addFields({
        name: 'Bergabung Server',
        value: `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>`,
        inline: true,
      });
    }

    if (notes && notes !== 'Tidak mengisi') {
      embed.addFields({ name: 'Catatan / Alasan Join', value: truncate(notes, 500), inline: false });
    }

    embed
      .setFooter({ text: `${guild.name} • Audit Log Verifikasi`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'verify', embed);
  }

  /**
   * 18. Log Kegagalan / Percobaan Verifikasi Ditolak
   */
  static async logVerifyFailed(guild, user, { method = 'Otomatis', reason = 'Gagal Validasi', details = null } = {}) {
    if (!guild || !isCategoryEnabled(guild.id, 'members')) return;

    const embed = new EmbedBuilder()
      .setColor(config.colors?.warning || '#F59E0B')
      .setTitle('⚠️ Percobaan Verifikasi Gagal / Ditolak')
      .setThumbnail(user?.displayAvatarURL?.({ dynamic: true }) || null)
      .addFields(
        { name: 'Pengguna', value: `${user} (\`${user?.tag || user?.id}\`)`, inline: true },
        { name: 'ID Pengguna', value: `\`${user?.id}\``, inline: true },
        { name: 'Metode', value: method, inline: true },
        { name: 'Alasan Penolakan', value: reason, inline: false }
      );

    if (details) {
      embed.addFields({ name: 'Rincian', value: truncate(details, 500), inline: false });
    }

    embed
      .setFooter({ text: `${guild.name} • Audit Log Verifikasi`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'verify', embed);
  }

  /**
   * 19. Kirim Pesan Uji Coba Simulasi untuk Kategori Log Apapun
   */
  static async sendTestLog(guild, categoryKey, testerUser) {
    const meta = CATEGORY_META[categoryKey] || CATEGORY_META.general;
    const channel = resolveLogChannel(guild, categoryKey);

    if (!channel) {
      throw new Error(`Saluran untuk **${meta.name}** belum ditentukan atau bot tidak memiliki izin!`);
    }

    const testEmbed = new EmbedBuilder()
      .setColor(meta.color)
      .setTitle(`🧪 [UJI COBA SISTEM] ${meta.emoji} ${meta.name}`)
      .setDescription(
        `Pesan simulasi uji coba untuk memastikan bahwa saluran pencatatan audit log **${meta.name}** aktif, terhubung, dan beroperasi dengan lancar.`
      )
      .addFields(
        { name: 'Diuji Oleh', value: testerUser ? `${testerUser} (\`${testerUser.tag}\`)` : 'Administrator', inline: true },
        { name: 'Saluran Tujuan', value: `${channel}`, inline: true },
        { name: 'Kategori Audit', value: `\`${categoryKey.toUpperCase()}\``, inline: true },
        { name: 'Waktu Pengujian', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: false }
      )
      .setThumbnail(guild.iconURL({ dynamic: true }))
      .setFooter({ text: 'Sistem Audit Log Terpadu • Uji Coba Berhasil' })
      .setTimestamp();

    await channel.send({ embeds: [testEmbed] });
    return channel;
  }

  /**
   * 20. Log Pemberian / Pelepasan Reaction Role
   */
  static async logReactionRole(guild, member, role, action, panel, method = 'Tombol') {
    if (!guild || !member || !role) return;
    if (!isCategoryEnabled(guild.id, 'roles') && !isCategoryEnabled(guild.id, 'server')) return;

    const isAdd = action === 'added';
    const embed = new EmbedBuilder()
      .setColor(isAdd ? (config.colors?.success || '#10B981') : (config.colors?.danger || '#EF4444'))
      .setTitle(isAdd ? '🎭 Reaction Role Diberikan' : '🎭 Reaction Role Dilepas')
      .setThumbnail(member.user?.displayAvatarURL?.({ dynamic: true }) || null)
      .addFields(
        { name: 'Pengguna', value: `${member} (\`${member.user?.tag || member.id}\`)`, inline: true },
        { name: 'Peran', value: `${role} (\`@${role.name}\`)`, inline: true },
        { name: 'Metode', value: method, inline: true },
        { name: 'Panel', value: `${panel.title || 'Reaction Role'} (\`${panel.id}\`)`, inline: true },
        { name: 'Saluran', value: panel.channelId ? `<#${panel.channelId}>` : '*(Tidak ada)*', inline: true },
        { name: 'Tipe Panel', value: `\`${panel.type || 'toggle'}\``, inline: true }
      )
      .setFooter({ text: `${guild.name} • Audit Reaction Roles`, iconURL: guild.iconURL?.({ dynamic: true }) || undefined })
      .setTimestamp();

    return sendLog(guild, 'server', embed).catch(() => {});
  }
  /**
   * 21. Auto-Setup 1-Klik: Buat Kategori Privat "📋 ACTIVITY LOGS" + 6 Saluran Log Terpisah
   */
  static async autoSetupLogChannels(guild) {
    const botMember = guild.members.me;
    if (!botMember || !botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
      return { ok: false, error: 'Bot membutuhkan izin **Manage Channels** untuk membuat saluran log otomatis.' };
    }

    const cfg = getServerConfig(guild.id);
    const overwrites = [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      {
        id: botMember.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.EmbedLinks,
          PermissionFlagsBits.AttachFiles,
        ],
      },
    ];
    if (cfg.adminRole && guild.roles.cache.has(cfg.adminRole)) {
      overwrites.push({ id: cfg.adminRole, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory] });
    }
    if (cfg.modRole && guild.roles.cache.has(cfg.modRole)) {
      overwrites.push({ id: cfg.modRole, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory] });
    }

    // Cari atau buat kategori
    let category = guild.channels.cache.find(
      (c) => c.type === ChannelType.GuildCategory && /activity\s*logs|server\s*logs/i.test(c.name)
    );
    if (!category) {
      category = await guild.channels.create({
        name: '📋 ACTIVITY LOGS',
        type: ChannelType.GuildCategory,
        permissionOverwrites: overwrites,
      });
    }

    const specs = [
      { name: 'log-moderasi', topic: 'Audit tindakan moderasi, ban, kick, timeout, dan keamanan', keys: ['logModChannel'] },
      { name: 'log-pesan', topic: 'Audit pesan dihapus, diedit, dan transkrip purge massal', keys: ['logMsgChannel'] },
      { name: 'log-member', topic: 'Audit member masuk, keluar, boost, dan verifikasi', keys: ['logJoinChannel', 'logLeaveChannel', 'logVerifyChannel'] },
      { name: 'log-voice', topic: 'Audit aktivitas voice channel, durasi sesi, stream, dan kamera', keys: ['logVoiceChannel'] },
      { name: 'log-server', topic: 'Audit perubahan channel, role, dan nickname', keys: ['logServerChannel'] },
      { name: 'log-umum', topic: 'Saluran log cadangan utama (Master Fallback)', keys: ['logChannel'] },
    ];

    const updates = {
      logCategories: {
        messages: true,
        members: true,
        voice: true,
        server: true,
        moderation: true,
      },
    };
    const created = [];
    const reused = [];

    for (const spec of specs) {
      let ch = guild.channels.cache.find(
        (c) => c.type === ChannelType.GuildText && c.name.toLowerCase() === spec.name
      );
      if (ch) {
        reused.push(`<#${ch.id}>`);
      } else {
        ch = await guild.channels.create({
          name: spec.name,
          type: ChannelType.GuildText,
          parent: category.id,
          topic: spec.topic,
          permissionOverwrites: overwrites,
        });
        created.push(`<#${ch.id}>`);
      }
      for (const k of spec.keys) {
        updates[k] = ch.id;
      }
    }

    updateServerConfig(guild.id, updates);
    return { ok: true, category, created, reused };
  }
}

module.exports = {
  LogManager,
  CATEGORY_CHANNEL_MAP,
  CATEGORY_META,
  resolveLogChannel,
  isCategoryEnabled,
  isChannelIgnored,
};
