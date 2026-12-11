const { PermissionFlagsBits, PermissionsBitField, ChannelType } = require('discord.js');
const { DANGEROUS_PERMISSIONS, auditLogPermissionChange, diffPermissions } = require('./permissionGuard.js');
const BotEmbed = require('./embedBuilder.js');

/**
 * Memindai postur keamanan izin Discord di seluruh server
 * Mendeteksi celah eskalasi, kebocoran izin @everyone, posisi bot, dan channel sensitif
 * 
 * @param {import('discord.js').Guild} guild
 */
function scanGuildPermissions(guild) {
  let score = 100;
  const findings = [];
  const everyoneRole = guild.roles.everyone;
  const botMember = guild.members.me;

  // 1. Audit Role @everyone
  const everyoneDangerous = [];
  for (const p of DANGEROUS_PERMISSIONS) {
    if (everyoneRole.permissions.has(p.bit)) {
      everyoneDangerous.push(p);
      if (p.key === 'Administrator') {
        score -= 50;
        findings.push({
          severity: 'CRITICAL',
          title: '🔥 Kritis: Role @everyone Memiliki Izin Administrator!',
          desc: 'Setiap member baru yang bergabung otomatis memiliki akses penuh tanpa batas ke server Anda. Ini adalah celah paling berbahaya!',
          fixable: true,
        });
      } else if (['ManageGuild', 'ManageRoles', 'ManageChannels', 'BanMembers', 'KickMembers'].includes(p.key)) {
        score -= 20;
        findings.push({
          severity: 'HIGH',
          title: `⚠️ Bahaya: @everyone Memiliki Izin ${p.label}`,
          desc: `Semua member publik dapat mengeksekusi tindakan administratif (${p.label}). Server rentan dirusak (raided).`,
          fixable: true,
        });
      } else {
        score -= 10;
        findings.push({
          severity: 'MEDIUM',
          title: `🟡 Celah: @everyone Memiliki Izin ${p.label}`,
          desc: `Member biasa dapat menyalahgunakan hak ${p.label} (misal spam mention atau hapus pesan).`,
          fixable: true,
        });
      }
    }
  }

  // 2. Audit Role dengan Hak Administrator
  const adminRoles = guild.roles.cache.filter((r) => r.permissions.has(PermissionFlagsBits.Administrator) && !r.managed);
  if (adminRoles.size > 5) {
    score -= 10;
    findings.push({
      severity: 'MEDIUM',
      title: `⚡ Terlalu Banyak Role Administrator (${adminRoles.size} Role)`,
      desc: 'Terlalu banyak role non-bot yang memiliki izin Administrator. Batasi seminimal mungkin untuk prinsip Least Privilege.',
      fixable: false,
    });
  }

  // 3. Audit Hierarki & Kesehatan Bot
  if (botMember) {
    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
      score -= 25;
      findings.push({
        severity: 'HIGH',
        title: '🚫 Bot Kehilangan Izin Manage Roles',
        desc: 'Bot tidak dapat mengelola atau melindungi izin role karena tidak memiliki permission Manage Roles.',
        fixable: false,
      });
    }

    if (!botMember.permissions.has(PermissionFlagsBits.ViewAuditLog)) {
      score -= 10;
      findings.push({
        severity: 'MEDIUM',
        title: '📜 Bot Tidak Memiliki Izin View Audit Log',
        desc: 'Bot tidak dapat melacak jejak pelaku pengubah role dan audit log moderasi.',
        fixable: false,
      });
    }

    // Periksa apakah role bot berada di bawah role-role penting
    const rolesAboveBot = guild.roles.cache.filter(
      (r) => r.position > botMember.roles.highest.position && !r.managed && r.id !== guild.id
    );
    if (rolesAboveBot.size > 0) {
      score -= Math.min(15, rolesAboveBot.size * 3);
      findings.push({
        severity: 'MEDIUM',
        title: `⚠️ Ada ${rolesAboveBot.size} Role di Atas Posisi Role Bot`,
        desc: `Bot tidak dapat mengelola role berikut karena kalah hierarki: ${rolesAboveBot.map((r) => r.name).slice(0, 5).join(', ')}${rolesAboveBot.size > 5 ? '...' : ''}.`,
        fixable: false,
      });
    }
  }

  // 4. Audit Saluran Sensitif (Channel Overwrites Leak)
  const sensitiveKeywords = ['admin', 'staff', 'mod', 'rahasia', 'secret', 'log', 'audit', 'ticket'];
  const leakedChannels = [];

  for (const [, ch] of guild.channels.cache) {
    if (ch.type === ChannelType.GuildText || ch.type === ChannelType.GuildVoice) {
      const isSensitive = sensitiveKeywords.some((kw) => ch.name.toLowerCase().includes(kw));
      if (isSensitive) {
        const overwrite = ch.permissionOverwrites.cache.get(everyoneRole.id);
        const allowsView = overwrite ? overwrite.allow.has(PermissionFlagsBits.ViewChannel) : true;
        const deniesView = overwrite ? overwrite.deny.has(PermissionFlagsBits.ViewChannel) : false;

        // Jika channel sensitif tapi @everyone TIDAK di-deny ViewChannel
        if (!deniesView && everyoneRole.permissions.has(PermissionFlagsBits.ViewChannel)) {
          leakedChannels.push(ch);
        }
      }
    }
  }

  if (leakedChannels.length > 0) {
    score -= Math.min(25, leakedChannels.length * 5);
    findings.push({
      severity: 'HIGH',
      title: `🔓 ${leakedChannels.length} Channel Sensitif Terbuka untuk Publik!`,
      desc: `Saluran seperti ${leakedChannels.slice(0, 4).map((c) => `<#${c.id}>`).join(', ')} dapat dilihat oleh role @everyone.`,
      fixable: false,
    });
  }

  // Normalisasi Skor
  score = Math.max(0, Math.min(100, score));

  let grade = 'A+';
  let riskLevel = '🟢 SANGAT AMAN (Optimal)';
  let color = '#10B981';

  if (score < 50) {
    grade = 'F (KRITIS)';
    riskLevel = '🔴 KRITIS (Sangat Rentan Pembobolan)';
    color = '#EF4444';
  } else if (score < 70) {
    grade = 'C (WASPADA)';
    riskLevel = '🟡 WASPADA (Terdapat Celah Berbahaya)';
    color = '#F59E0B';
  } else if (score < 90) {
    grade = 'B (CUKUP BAIK)';
    riskLevel = '🔵 CUKUP AMAN (Sedikit Catatan)';
    color = '#3B82F6';
  }

  return {
    score,
    grade,
    riskLevel,
    color,
    findings,
    everyoneDangerous,
    adminRoles: Array.from(adminRoles.values()),
    leakedChannels,
    totalRoles: guild.roles.cache.size,
    everyoneHasAdmin: everyoneRole.permissions.has(PermissionFlagsBits.Administrator),
    canAutoFix: everyoneDangerous.length > 0,
  };
}

/**
 * Karantina & Amankan Otomatis Role @everyone
 * Mencabut seluruh izin administratif dan bahaya dari @everyone dalam 1-klik
 * 
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').User} executor
 */
async function autoFixEveryoneRole(guild, executor) {
  const everyoneRole = guild.roles.everyone;
  const oldBits = new PermissionsBitField(everyoneRole.permissions.bitfield);

  // Standar izin aman untuk @everyone
  const safeEveryoneBits = new PermissionsBitField([
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.SendMessagesInThreads,
    PermissionFlagsBits.EmbedLinks,
    PermissionFlagsBits.AttachFiles,
    PermissionFlagsBits.ReadMessageHistory,
    PermissionFlagsBits.AddReactions,
    PermissionFlagsBits.UseExternalEmojis,
    PermissionFlagsBits.Connect,
    PermissionFlagsBits.Speak,
    PermissionFlagsBits.UseVAD,
    PermissionFlagsBits.ChangeNickname,
  ]);

  const diff = diffPermissions(oldBits, safeEveryoneBits, DANGEROUS_PERMISSIONS);

  await everyoneRole.setPermissions(
    safeEveryoneBits,
    `Auto-Fix Keamanan Permissions | Eksekutor: ${executor.tag}`
  );

  // Log Audit
  await auditLogPermissionChange(
    guild,
    executor,
    everyoneRole,
    diff,
    'Auto-Fix Keamanan @everyone (Karantina Celah Izin)'
  );

  return {
    success: true,
    removedCount: diff.removed.length,
    removedList: diff.removed,
  };
}

module.exports = {
  scanGuildPermissions,
  autoFixEveryoneRole,
};
