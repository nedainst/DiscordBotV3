/**
 * Moderation Security & Hierarchy Guard
 * Memvalidasi hak akses moderator, hierarki role Discord, batas durasi,
 * sanitasi alasan, dan mencegah eskalasi privilege atau tindakan sanksi ilegal.
 */

const { PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const BotEmbed = require('../embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');

/**
 * Validasi hak akses moderator untuk menjalankan tindakan sanksi
 * @param {import('discord.js').GuildMember} member
 * @param {bigint} requiredPermission
 * @param {Object} [guildConfig]
 * @returns {{ allowed: boolean, reason?: string, errorEmbed?: EmbedBuilder }}
 */
function validateModerator(member, requiredPermission, guildConfig = null) {
  if (!member || !member.guild) {
    return {
      allowed: false,
      reason: 'Member tidak valid atau perintah tidak dijalankan di server.',
      errorEmbed: BotEmbed.error('Akses Ditolak', 'Perintah ini hanya dapat dijalankan di dalam server Discord.')
    };
  }

  // 1. Pemilik Server (Guild Owner) selalu memiliki akses penuh
  if (member.guild.ownerId === member.id) {
    return { allowed: true };
  }

  // 2. Administrator memiliki akses penuh
  if (member.permissions.has(PermissionFlagsBits.Administrator)) {
    return { allowed: true };
  }

  // 3. Cek peran staf/moderator khusus yang dikonfigurasi per guild
  const config = guildConfig || getServerConfig(member.guild.id);
  if (config.adminRole && member.roles.cache.has(config.adminRole)) {
    return { allowed: true };
  }
  if (config.modRole && member.roles.cache.has(config.modRole)) {
    return { allowed: true };
  }
  if (Array.isArray(config.staffRoles) && config.staffRoles.some(rId => member.roles.cache.has(rId))) {
    return { allowed: true };
  }

  // 4. Validasi izin Discord spesifik (Backend Permission Enforcement)
  if (requiredPermission && member.permissions.has(requiredPermission)) {
    return { allowed: true };
  }

  const permNames = {
    [PermissionFlagsBits.BanMembers]: 'Ban Members (Memblokir Anggota)',
    [PermissionFlagsBits.KickMembers]: 'Kick Members (Mengeluarkan Anggota)',
    [PermissionFlagsBits.ModerateMembers]: 'Moderate Members (Timeout / Batasi Anggota)',
    [PermissionFlagsBits.ManageMessages]: 'Manage Messages (Kelola Pesan)',
    [PermissionFlagsBits.ManageChannels]: 'Manage Channels (Kelola Saluran)',
    [PermissionFlagsBits.ManageGuild]: 'Manage Server (Kelola Server)'
  };

  const neededName = permNames[requiredPermission] || 'Moderator Server';

  return {
    allowed: false,
    reason: `Missing permission: ${neededName}`,
    errorEmbed: BotEmbed.error(
      '⛔ Akses Ditolak (Izin Kurang)',
      `Anda memerlukan izin **${neededName}** atau peran **Moderator Server** untuk menjalankan tindakan ini.\n\n_Validasi keamanan diverifikasi secara ketat di sisi backend bot._`
    )
  };
}

/**
 * Validasi hierarki role Discord antara Bot, Moderator, dan Target
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 * @param {import('discord.js').User} targetUser
 * @param {import('discord.js').GuildMember|null} targetMember
 * @param {'ban'|'kick'|'timeout'|'warn'|'untimeout'} action
 * @returns {{ allowed: boolean, reason?: string, errorEmbed?: EmbedBuilder }}
 */
function validateHierarchy(interaction, targetUser, targetMember, action) {
  const guild = interaction.guild;
  const botMember = guild.members.me;

  // 1. Mencegah moderasi terhadap diri sendiri
  if (targetUser.id === interaction.user.id) {
    return {
      allowed: false,
      reason: 'Self-moderation is forbidden',
      errorEmbed: BotEmbed.error('Operasi Ditolak', 'Anda tidak dapat menjalankan tindakan moderasi terhadap diri Anda sendiri!')
    };
  }

  // 2. Mencegah moderasi terhadap Bot itu sendiri
  if (targetUser.id === interaction.client.user.id) {
    return {
      allowed: false,
      reason: 'Target is the bot itself',
      errorEmbed: BotEmbed.error('Operasi Ditolak', 'Bot tidak dapat dikenakan tindakan moderasi oleh dirinya sendiri!')
    };
  }

  // 3. Mencegah moderasi terhadap Pemilik Server
  if (targetUser.id === guild.ownerId) {
    return {
      allowed: false,
      reason: 'Target is the Guild Owner',
      errorEmbed: BotEmbed.error('Operasi Ditolak', 'Pemilik Server (Server Owner) memiliki imunitas penuh dan tidak dapat dimoderasi!')
    };
  }

  // Jika target sedang tidak berada di server (misal: user left server untuk ban ID)
  if (!targetMember) {
    return { allowed: true };
  }

  // 4. Validasi Hierarki Role Bot terhadap Target
  if (botMember && botMember.roles.highest.position <= targetMember.roles.highest.position) {
    return {
      allowed: false,
      reason: 'Bot role is lower or equal to target role',
      errorEmbed: BotEmbed.error(
        '🚫 Hierarki Role Bot Tidak Cukup',
        `Role tertinggi bot (**${botMember.roles.highest.name}**) berada setara atau di bawah role target (**${targetMember.roles.highest.name}**).\n\n_Pindahkan role bot ke posisi lebih tinggi di Server Settings -> Roles._`
      )
    };
  }

  // 5. Validasi Hierarki Role Moderator terhadap Target (Kecuali Moderator adalah Guild Owner)
  if (guild.ownerId !== interaction.user.id) {
    if (interaction.member.roles.highest.position <= targetMember.roles.highest.position) {
      return {
        allowed: false,
        reason: 'Moderator role is lower or equal to target role',
        errorEmbed: BotEmbed.error(
          '⚖️ Pelanggaran Hierarki Izin',
          `Anda tidak dapat memberi sanksi kepada member yang memiliki role setara atau lebih tinggi dari Anda (**${targetMember.roles.highest.name}**)!`
        )
      };
    }
  }

  // 6. Validasi Discord Native Mod Flags
  if (action === 'kick' && !targetMember.kickable) {
    return {
      allowed: false,
      reason: 'Target is not kickable by Discord API',
      errorEmbed: BotEmbed.error('Gagal Mengeksekusi Kick', 'Member ini diproteksi oleh izin Discord dan tidak dapat di-kick.')
    };
  }

  if (action === 'ban' && !targetMember.bannable) {
    return {
      allowed: false,
      reason: 'Target is not bannable by Discord API',
      errorEmbed: BotEmbed.error('Gagal Mengeksekusi Ban', 'Member ini diproteksi oleh izin Discord dan tidak dapat di-ban.')
    };
  }

  if (action === 'timeout' && !targetMember.moderatable) {
    return {
      allowed: false,
      reason: 'Target is not moderatable by Discord API',
      errorEmbed: BotEmbed.error('Gagal Mengeksekusi Timeout', 'Member ini tidak dapat dibatasi (timeout) karena memiliki role administratif.')
    };
  }

  return { allowed: true };
}

/**
 * Parsing durasi waktu fleksibel (string atau angka) ke milidetik
 * Mendukung: 30s, 5m, 10m, 1h, 12h, 1d, 7d, 28d
 * Batas maksimum Discord Timeout adalah 28 hari (2.419.200.000 ms)
 * @param {string|number} input
 * @returns {{ valid: boolean, durationMs?: number, formatted?: string, error?: string }}
 */
function parseDuration(input) {
  if (typeof input === 'number') {
    if (input < 5000) return { valid: false, error: 'Durasi minimal adalah 5 detik (5000 ms).' };
    if (input > 28 * 24 * 60 * 60 * 1000) return { valid: false, error: 'Durasi maksimal adalah 28 hari sesuai batasan API Discord.' };
    return { valid: true, durationMs: input, formatted: formatDurationMs(input) };
  }

  if (!input || typeof input !== 'string') {
    return { valid: false, error: 'Format durasi tidak valid.' };
  }

  const str = input.trim().toLowerCase();
  const match = str.match(/^(\d+)\s*(s|detik|m|menit|h|jam|d|hari|w|minggu)?$/);

  if (!match) {
    return { valid: false, error: 'Format durasi salah! Contoh format yang benar: `10m`, `1h`, `1d`, `7d`.' };
  }

  const num = parseInt(match[1], 10);
  const unit = match[2] || 'm';

  let multiplier = 60 * 1000; // default menit
  if (unit === 's' || unit === 'detik') multiplier = 1000;
  else if (unit === 'm' || unit === 'menit') multiplier = 60 * 1000;
  else if (unit === 'h' || unit === 'jam') multiplier = 60 * 60 * 1000;
  else if (unit === 'd' || unit === 'hari') multiplier = 24 * 60 * 60 * 1000;
  else if (unit === 'w' || unit === 'minggu') multiplier = 7 * 24 * 60 * 60 * 1000;

  const totalMs = num * multiplier;

  if (totalMs < 5000) {
    return { valid: false, error: 'Durasi minimal pembatasan adalah 5 detik.' };
  }

  const maxMs = 28 * 24 * 60 * 60 * 1000;
  if (totalMs > maxMs) {
    return { valid: false, error: 'Durasi maksimal pembatasan adalah 28 hari (batasan Discord API).' };
  }

  return {
    valid: true,
    durationMs: totalMs,
    formatted: formatDurationMs(totalMs)
  };
}

/**
 * Format milidetik ke string yang mudah dibaca
 * @param {number} ms
 * @returns {string}
 */
function formatDurationMs(ms) {
  if (ms >= 7 * 24 * 60 * 60 * 1000) return `${Math.floor(ms / (7 * 24 * 60 * 60 * 1000))} Minggu`;
  if (ms >= 24 * 60 * 60 * 1000) return `${Math.floor(ms / (24 * 60 * 60 * 1000))} Hari`;
  if (ms >= 60 * 60 * 1000) return `${Math.floor(ms / (60 * 60 * 1000))} Jam`;
  if (ms >= 60 * 1000) return `${Math.floor(ms / (60 * 1000))} Menit`;
  return `${Math.floor(ms / 1000)} Detik`;
}

/**
 * Sanitasi dan pembersihan teks alasan sanksi
 * @param {string|null|undefined} reason
 * @param {string} [defaultReason='Tidak ada alasan yang dicantumkan']
 * @returns {string}
 */
function sanitizeReason(reason, defaultReason = 'Tidak ada alasan yang dicantumkan') {
  if (!reason || typeof reason !== 'string') return defaultReason;
  const trimmed = reason.trim();
  if (!trimmed) return defaultReason;
  return trimmed.length > 500 ? trimmed.substring(0, 497) + '...' : trimmed;
}

module.exports = {
  validateModerator,
  validateHierarchy,
  parseDuration,
  formatDurationMs,
  sanitizeReason
};
