const { EmbedBuilder } = require('discord.js');
const BotEmbed = require('./embedBuilder.js');
const { LogManager } = require('./logManager.js');
const captchaManager = require('./captchaManager.js');
const VerifyIntelligence = require('./verifyIntelligence.js');
const { isRaidModeActive } = require('./security/antiRaidGuard.js');
const botConfig = require('../config.json');

const VERIFY_METHOD_NAMES = {
  image: '🖼️ Canvas Image Captcha',
  emoji: '🎯 Emoji Match Picker',
  math: '➕ Hitungan Matematika',
  text: '🔤 Kode Teks Acak',
  direct: '⚡ 1-Klik Langsung',
  rules: '📜 Persetujuan Rules Interaktif',
  manual: '✍️ Review Pendaftaran Staf',
};

/**
 * Manager Pusat Verifikasi Member (Verification 2.0)
 * Mengelola evaluasi kelayakan, Trust Score AI, eksekusi role, onboarding starter roles, dan audit logging
 */
class VerifyManager {
  /**
   * Cek prasyarat sebelum member memulai alur verifikasi
   */
  static checkPreconditions(interaction, serverConfig) {
    // 1. Cek konfigurasi role verifikasi
    if (!serverConfig.verifyRole) {
      return {
        allowed: false,
        embed: BotEmbed.error(
          'Konfigurasi Belum Selesai',
          'Sistem verifikasi di server ini belum disetting oleh Admin. Harap hubungi Administrator server!'
        ),
      };
    }

    // 2. Cek apakah member sudah memiliki role verifikasi
    if (interaction.member.roles.cache.has(serverConfig.verifyRole)) {
      return {
        allowed: false,
        embed: BotEmbed.warning(
          'Sudah Terverifikasi',
          'Anda sudah berhasil terverifikasi sebelumnya dan sudah memiliki akses penuh ke server ini!'
        ),
      };
    }

    // 3. Cek pembatasan brute force / lockout
    const lockout = captchaManager.isLocked(interaction.user.id);
    if (lockout.locked) {
      return {
        allowed: false,
        embed: BotEmbed.error(
          'Akses Dibatasi Sementara',
          `Akun Anda sedang dibatasi sementara karena terlalu banyak percobaan salah.\n\n` +
            `⏳ Silakan coba kembali dalam **${lockout.remainingSec} detik**.`
        ),
      };
    }

    // 4. Cek batasan usia akun Discord (Anti-Alt & Anti-Raid)
    const minDays = serverConfig.verifyMinAccountAgeDays || 0;
    if (minDays > 0) {
      const now = Date.now();
      const accountCreated = interaction.user.createdTimestamp;
      const ageInDays = Math.floor((now - accountCreated) / (1000 * 60 * 60 * 24));

      if (ageInDays < minDays) {
        VerifyIntelligence.recordStats(interaction.guildId, 'alt_blocked');
        LogManager.logVerifyFailed(interaction.guild, interaction.user, {
          method: VERIFY_METHOD_NAMES[serverConfig.verifyMode] || serverConfig.verifyMode,
          reason: 'Usia Akun Tidak Memenuhi Syarat (Anti-Alt/Raid)',
          details: `Usia akun: ${ageInDays} hari. Syarat minimal server: ${minDays} hari.`,
        }).catch(() => {});

        return {
          allowed: false,
          embed: BotEmbed.error(
            'Akun Belum Memenuhi Syarat',
            `Server **${interaction.guild.name}** menerapkan filter keamanan usia akun minimal **${minDays} hari** untuk mencegah akun bot dan raid.\n\n` +
              `• Usia akun Discord Anda: **${ageInDays} hari**\n` +
              `• Batas minimal: **${minDays} hari**\n\n` +
              `Silakan coba verifikasi kembali setelah usia akun Anda memenuhi syarat.`
          ),
        };
      }
    }

    // 5. Cek Skor Kepercayaan Akun & Mode Siaga Raid
    const trust = VerifyIntelligence.calculateTrustScore(interaction.member);
    const raidActive = isRaidModeActive(interaction.guildId);

    // Jika sedang terjadi Raid Wave & akun memiliki skor sangat rendah (<25), tolak sementara
    if (raidActive && trust.score < 25) {
      VerifyIntelligence.recordStats(interaction.guildId, 'alt_blocked');
      LogManager.logVerifyFailed(interaction.guild, interaction.user, {
        method: VERIFY_METHOD_NAMES[serverConfig.verifyMode] || serverConfig.verifyMode,
        reason: 'Diblokir oleh Mode Siaga Raid (Akun Risiko Tinggi)',
        details: `Skor Akun: ${trust.score}/100 (${trust.rating}) saat Raid Mode aktif.`,
      }).catch(() => {});

      return {
        allowed: false,
        embed: BotEmbed.error(
          '🚨 Mode Siaga Raid Aktif',
          `Server sedang dalam pengawasan ketat akibat lonjakan member masuk.\n\n` +
            `• **Skor Kepercayaan Anda:** ${trust.badge} \`${trust.score}/100\` (${trust.rating})\n` +
            `Silakan tunggu beberapa menit hingga situasi normal atau hubungi Staf server.`
        ),
      };
    }

    const minTrust = serverConfig.verifyMinTrustScore || 0;
    if (minTrust > 0 && trust.score < minTrust) {
      VerifyIntelligence.recordStats(interaction.guildId, 'alt_blocked');
      LogManager.logVerifyFailed(interaction.guild, interaction.user, {
        method: VERIFY_METHOD_NAMES[serverConfig.verifyMode] || serverConfig.verifyMode,
        reason: 'Skor Kepercayaan Rendah (Anti-Alt Detection)',
        details: `Skor Akun: ${trust.score}% (${trust.rating}). Syarat minimal: ${minTrust}%.`,
      }).catch(() => {});

      return {
        allowed: false,
        embed: BotEmbed.error(
          'Deteksi Risiko Akun (Alt/Bot Shield)',
          `Akun Anda tidak memenuhi batas minimal Skor Kepercayaan server (**${trust.score}%** / syarat min: **${minTrust}%**).\n\n` +
            `• **Kategori:** ${trust.badge} \`${trust.rating}\`\n` +
            `• **Penyebab:** Akun terlalu baru atau menggunakan foto profil default.\n\n` +
            `Hubungi Administrator atau Staf server jika ini adalah akun resmi Anda.`
        ),
      };
    }

    return { allowed: true, trust, raidActive };
  }

  /**
   * Smart Step-Up Verification:
   * Jika Strict Mode aktif dan akun berisiko (Trust Score < 50) atau server sedang Raid Mode,
   * mode verifikasi ringan (direct/rules/emoji) otomatis dinaikkan ke tantangan Captcha/Math.
   */
  static resolveEffectiveMode(serverConfig, trust, raidActive = false) {
    const baseMode = serverConfig.verifyMode || 'image';
    if (serverConfig.verifyStrictMode === false) {
      return { mode: baseMode, steppedUp: false };
    }

    const isLowTrust = trust && trust.score < 50;
    const isEasyMode = baseMode === 'direct' || baseMode === 'rules' || baseMode === 'emoji';

    if (isEasyMode && (isLowTrust || raidActive)) {
      return {
        mode: raidActive ? 'text' : 'math',
        steppedUp: true,
        reason: raidActive ? 'Mode Siaga Raid Aktif' : `Trust Score Rendah (${trust.score}/100)`,
      };
    }

    return { mode: baseMode, steppedUp: false };
  }

  /**
   * Eksekusi keberhasilan verifikasi:
   * - Tambahkan role terverifikasi
   * - Cabut role unverified (jika disetel)
   * - Kirim DM sambutan (jika diaktifkan)
   * - Bersihkan sesi & lockout
   * - Catat metrik analitik & kirim audit log
   * - Siapkan komponen Starter Roles Onboarding
   */
  static async applyVerification(interaction, serverConfig, { method = 'direct', surveyNotes = null } = {}) {
    const roleId = serverConfig.verifyRole;
    const role = interaction.guild.roles.cache.get(roleId);

    if (!role) {
      throw new Error('Role verifikasi tidak ditemukan di server ini.');
    }

    const botMember = interaction.guild.members.me;
    if (role.position >= botMember.roles.highest.position) {
      throw new Error('Hierarki role bot lebih rendah dari role verifikasi.');
    }

    // 1. Berikan role verifikasi
    await interaction.member.roles.add(role);

    // 2. Cabut role unverified jika disetel dan member memilikinya
    let removedRole = null;
    if (serverConfig.verifyRemoveRole && interaction.member.roles.cache.has(serverConfig.verifyRemoveRole)) {
      const unverifiedRole = interaction.guild.roles.cache.get(serverConfig.verifyRemoveRole);
      if (unverifiedRole && unverifiedRole.position < botMember.roles.highest.position) {
        await interaction.member.roles.remove(unverifiedRole).catch(() => {});
        removedRole = unverifiedRole;
      }
    }

    // 3. Bersihkan sesi captcha & lockout
    captchaManager.deleteSession(interaction.user.id);
    captchaManager.clearLockout(interaction.user.id);

    // 4. Catat ke Sistem Metrik & Analitik
    VerifyIntelligence.recordStats(interaction.guildId, 'success');

    // 5. Hitung Skor Kepercayaan untuk dicantumkan di Audit Log
    const trust = VerifyIntelligence.calculateTrustScore(interaction.member);

    // 6. Kirim DM Selamat Datang jika diaktifkan
    if (serverConfig.verifyDmWelcome) {
      try {
        const rawTemplate =
          serverConfig.verifyDmMessage ||
          'Selamat, kamu telah berhasil terverifikasi di server **{server}**! 🎉 Nikmati pengalaman berkomunitas bersama kami.';

        const parsedMsg = rawTemplate
          .replace(/{user}/g, interaction.user.toString())
          .replace(/{username}/g, interaction.user.username)
          .replace(/{server}/g, interaction.guild.name)
          .replace(/{memberCount}/g, interaction.guild.memberCount.toString());

        const dmEmbed = new EmbedBuilder()
          .setColor(botConfig.colors?.success || '#10B981')
          .setTitle(`🛡️ Verifikasi Berhasil • ${interaction.guild.name}`)
          .setDescription(parsedMsg)
          .setThumbnail(interaction.guild.iconURL({ dynamic: true }) || null)
          .setFooter({ text: `${interaction.guild.name} • Sistem Keamanan Terpadu` })
          .setTimestamp();

        await interaction.user.send({ embeds: [dmEmbed] }).catch(() => {});
      } catch (_) {}
    }

    // 7. Kirim Audit Log Terpadu dengan Trust Score
    const methodName = VERIFY_METHOD_NAMES[method] || method;
    const finalNotes = surveyNotes
      ? `${surveyNotes} | Skor Kepercayaan: ${trust.score}% (${trust.rating})`
      : `Skor Kepercayaan: ${trust.score}% (${trust.rating})`;

    await LogManager.logVerifySuccess(interaction.guild, interaction.member, {
      roleGiven: roleId,
      roleRemoved: removedRole ? removedRole.id : null,
      method: methodName,
      notes: finalNotes,
    }).catch(() => {});

    // 8. Buat Starter Roles Component jika ada
    const starterRolesRow = VerifyIntelligence.buildStarterRoleSelector(
      interaction.guild,
      serverConfig.verifyStarterRoles
    );

    return {
      success: true,
      roleAdded: role,
      roleRemoved: removedRole,
      starterRolesRow,
      trustScore: trust,
    };
  }
}

module.exports = {
  VerifyManager,
  VERIFY_METHOD_NAMES,
};
