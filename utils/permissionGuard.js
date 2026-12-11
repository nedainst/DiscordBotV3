const { PermissionFlagsBits, PermissionsBitField, EmbedBuilder } = require('discord.js');
const BotEmbed = require('./embedBuilder.js');
const { getServerConfig } = require('../config/database.js');
const config = require('../config.json');

// Daftar Izin Berbahaya & Kritis yang Wajib Diproteksi Ketat
const DANGEROUS_PERMISSIONS = [
  { key: 'Administrator', bit: PermissionFlagsBits.Administrator, level: 'CRITICAL', label: 'Administrator', emoji: '👑' },
  { key: 'ManageGuild', bit: PermissionFlagsBits.ManageGuild, level: 'HIGH', label: 'Kelola Server', emoji: '⚙️' },
  { key: 'ManageRoles', bit: PermissionFlagsBits.ManageRoles, level: 'HIGH', label: 'Kelola Roles', emoji: '🎭' },
  { key: 'ManageChannels', bit: PermissionFlagsBits.ManageChannels, level: 'HIGH', label: 'Kelola Saluran', emoji: '📁' },
  { key: 'ManageWebhooks', bit: PermissionFlagsBits.ManageWebhooks, level: 'HIGH', label: 'Kelola Webhook', emoji: '🔌' },
  { key: 'BanMembers', bit: PermissionFlagsBits.BanMembers, level: 'HIGH', label: 'Ban Members', emoji: '🔨' },
  { key: 'KickMembers', bit: PermissionFlagsBits.KickMembers, level: 'MEDIUM', label: 'Kick Members', emoji: '👢' },
  { key: 'ModerateMembers', bit: PermissionFlagsBits.ModerateMembers, level: 'MEDIUM', label: 'Timeout Members', emoji: '⏳' },
  { key: 'ManageMessages', bit: PermissionFlagsBits.ManageMessages, level: 'MEDIUM', label: 'Kelola Pesan', emoji: '🧹' },
  { key: 'MentionEveryone', bit: PermissionFlagsBits.MentionEveryone, level: 'MEDIUM', label: 'Mention @everyone', emoji: '📢' },
];

/**
 * Validasi otentikasi ketat untuk eksekutor interaksi izin
 * Mencegah bypass, privilege escalation, dan pelanggaran hierarki Discord
 * 
 * @param {import('discord.js').Interaction} interaction
 * @param {import('discord.js').Role} [targetRole=null]
 * @param {bigint[]} [requiredPerms=[PermissionFlagsBits.ManageRoles]]
 * @returns {{ allowed: boolean, errorEmbed?: EmbedBuilder, reason?: string }}
 */
function validateExecutor(interaction, targetRole = null, requiredPerms = [PermissionFlagsBits.ManageRoles]) {
  const guild = interaction.guild;
  if (!guild) {
    return {
      allowed: false,
      reason: 'Interaksi harus dilakukan di dalam server.',
      errorEmbed: BotEmbed.error('Akses Ditolak', 'Perintah ini hanya dapat dijalankan di dalam server Discord.'),
    };
  }

  const member = interaction.member;
  if (!member) {
    return {
      allowed: false,
      reason: 'Member tidak terverifikasi.',
      errorEmbed: BotEmbed.error('Akses Ditolak', 'Data member Anda tidak dapat diverifikasi.'),
    };
  }

  const isOwner = guild.ownerId === interaction.user.id;
  const isMemberAdmin = member.permissions.has(PermissionFlagsBits.Administrator);

  // 1. Validasi Izin Dasar Eksekutor (Owner atau memiliki ManageRoles / Admin)
  if (!isOwner && !isMemberAdmin) {
    const hasRequired = requiredPerms.every((perm) => member.permissions.has(perm));
    if (!hasRequired) {
      return {
        allowed: false,
        reason: 'Missing Permissions',
        errorEmbed: BotEmbed.error(
          '⛔ Akses Ditolak (Izin Kurang)',
          'Anda tidak memiliki izin **Kelola Role (`Manage Roles`)** atau **Administrator** untuk mengonfigurasi sistem hak akses server ini.'
        ),
      };
    }
  }

  // 2. Validasi Bot
  const botMember = guild.members.me;
  if (!botMember) {
    return {
      allowed: false,
      reason: 'Bot member tidak ditemukan di server.',
      errorEmbed: BotEmbed.error('Kesalahan Sistem', 'Bot tidak dapat memverifikasi profil dirinya di server.'),
    };
  }

  if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
    return {
      allowed: false,
      reason: 'Bot Missing ManageRoles',
      errorEmbed: BotEmbed.error(
        '🚫 Bot Kekurangan Izin Discord',
        'Bot tidak memiliki izin **Kelola Role (`Manage Roles`)**! Mohon berikan izin tersebut pada role bot di Server Settings.'
      ),
    };
  }

  // 3. Validasi Target Role (Jika target role disertakan)
  if (targetRole) {
    // A. Proteksi Role Terkelola (Managed Role / Integrasi Bot)
    if (targetRole.managed) {
      return {
        allowed: false,
        reason: 'Target is Managed Role',
        errorEmbed: BotEmbed.error(
          '🔒 Role Terkelola (Managed)',
          `Role **${targetRole.name}** adalah role integrasi otomatis (Bot/Twitch/Nitro Booster). Discord melarang modifikasi izin role integrasi.`
        ),
      };
    }

    // B. Proteksi Hierarki Bot
    if (botMember.roles.highest.position <= targetRole.position && targetRole.id !== guild.id) {
      return {
        allowed: false,
        reason: 'Bot Hierarchy Violation',
        errorEmbed: BotEmbed.error(
          '🚫 Pelanggaran Hierarki Bot',
          `Posisi role bot (<@&${botMember.roles.highest.id}>: Posisi #${botMember.roles.highest.position}) berada di bawah atau setara dengan role **${targetRole.name}** (Posisi #${targetRole.position}).\n\n` +
          `👉 **Solusi:** Buka *Server Settings -> Roles*, lalu seret role bot ke posisi paling atas.`
        ),
      };
    }

    // C. Proteksi Hierarki Eksekutor (Owner kebal hierarki)
    if (!isOwner && (member.roles.highest.position <= targetRole.position) && targetRole.id !== guild.id) {
      return {
        allowed: false,
        reason: 'Executor Hierarchy Violation',
        errorEmbed: BotEmbed.error(
          '🚫 Pelanggaran Hierarki Pengguna',
          `Anda tidak dapat mengelola role **${targetRole.name}** karena posisinya setara atau lebih tinggi dari role tertinggi Anda (<@&${member.roles.highest.id}>).`
        ),
      };
    }

    // D. Proteksi Role Bot Sendiri (Mencegah Self-Sabotage)
    if (botMember.roles.cache.has(targetRole.id) && targetRole.id === botMember.roles.highest.id) {
      return {
        allowed: false,
        reason: 'Cannot alter bot highest role',
        errorEmbed: BotEmbed.error(
          '⚠️ Proteksi Role Bot',
          'Anda tidak dapat mengubah izin dari role utama bot itu sendiri melalui dashboard ini untuk mencegah pencabutan izin fatal yang melumpuhkan bot.'
        ),
      };
    }
  }

  return { allowed: true };
}

/**
 * Memastikan eksekutor tidak melakukan Eskalasi Hak Akses (Privilege Escalation)
 * Contoh: Moderator tidak boleh memberikan izin Administrator atau Ban jika dirinya sendiri tidak memilikinya!
 * 
 * @param {import('discord.js').GuildMember} executorMember
 * @param {bigint[] | PermissionsBitField} requestedPermissions
 * @returns {{ allowed: boolean, escalatedPerms?: string[] }}
 */
function checkPrivilegeEscalation(executorMember, requestedPermissions) {
  // Server Owner memiliki akses mutlak
  if (executorMember.guild.ownerId === executorMember.id) {
    return { allowed: true };
  }

  // Jika eksekutor Administrator, dia punya hak penuh
  if (executorMember.permissions.has(PermissionFlagsBits.Administrator)) {
    return { allowed: true };
  }

  const requestedBits = new PermissionsBitField(requestedPermissions);
  const escalated = [];

  // Periksa setiap izin berbahaya
  for (const p of DANGEROUS_PERMISSIONS) {
    if (requestedBits.has(p.bit) && !executorMember.permissions.has(p.bit)) {
      escalated.push(`${p.emoji} ${p.label}`);
    }
  }

  if (escalated.length > 0) {
    return {
      allowed: false,
      escalatedPerms: escalated,
    };
  }

  return { allowed: true };
}

/**
 * Menghitung selisih izin (Diff) antara izin lama dan izin baru
 * 
 * @param {PermissionsBitField} oldBits
 * @param {PermissionsBitField} newBits
 * @param {Array<{ key: string, bit: bigint, label: string, emoji: string }>} allPermsList
 */
function diffPermissions(oldBits, newBits, allPermsList = []) {
  const added = [];
  const removed = [];

  for (const p of allPermsList) {
    const wasGranted = oldBits.has(p.bit);
    const isGranted = newBits.has(p.bit);

    if (!wasGranted && isGranted) {
      added.push(`${p.emoji} ${p.label}`);
    } else if (wasGranted && !isGranted) {
      removed.push(`${p.emoji} ${p.label}`);
    }
  }

  return {
    added,
    removed,
    hasChanges: added.length > 0 || removed.length > 0,
  };
}

/**
 * Mencatat perubahan izin ke channel audit log server
 * 
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').User} executor
 * @param {import('discord.js').Role} targetRole
 * @param {{ added: string[], removed: string[] }} diff
 * @param {string} actionTitle
 */
async function auditLogPermissionChange(guild, executor, targetRole, diff, actionTitle) {
  try {
    const config = getServerConfig(guild.id);
    if (!config?.logChannel) return;

    const logChan = guild.channels.cache.get(config.logChannel);
    if (!logChan) return;

    const fields = [
      { name: 'Role Sasaran', value: `${targetRole} (\`${targetRole.id}\`)`, inline: true },
      { name: 'Eksekutor', value: `${executor} (\`${executor.tag}\`)`, inline: true },
    ];

    if (diff.added.length > 0) {
      fields.push({
        name: `🟢 Izin Ditambahkan (+${diff.added.length})`,
        value: diff.added.slice(0, 15).join('\n') + (diff.added.length > 15 ? `\n*...dan ${diff.added.length - 15} lainnya*` : ''),
        inline: false,
      });
    }

    if (diff.removed.length > 0) {
      fields.push({
        name: `🔴 Izin Dicabut (-${diff.removed.length})`,
        value: diff.removed.slice(0, 15).join('\n') + (diff.removed.length > 15 ? `\n*...dan ${diff.removed.length - 15} lainnya*` : ''),
        inline: false,
      });
    }

    if (diff.added.length === 0 && diff.removed.length === 0) {
      fields.push({
        name: 'Informasi',
        value: 'Tidak ada perubahan pada bitfield izin.',
        inline: false,
      });
    }

    const embed = BotEmbed.card(
      {
        title: `🔑 Audit Log: ${actionTitle}`,
        description: `Perubahan konfigurasi hak akses Discord berhasil diterapkan pada role **${targetRole.name}**.`,
        color: diff.removed.some((p) => p.includes('Administrator')) ? '#EF4444' : '#10B981',
        fields,
        footer: `${guild.name} • Audit Log Keamanan`,
      },
      guild
    );

    await logChan.send({ embeds: [embed] }).catch(() => {});
  } catch (err) {
    console.error('[AUDIT LOG PERMISSION ERROR]', err);
  }
}

module.exports = {
  DANGEROUS_PERMISSIONS,
  validateExecutor,
  checkPrivilegeEscalation,
  diffPermissions,
  auditLogPermissionChange,
};
