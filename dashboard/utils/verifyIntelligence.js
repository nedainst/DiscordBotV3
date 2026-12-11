const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../config/database.js');
const BotEmbed = require('./embedBuilder.js');
const config = require('../config.json');

/**
 * Suite Kecerdasan & Analitik Verifikasi Member (Verification 2.0)
 */
class VerifyIntelligence {
  /**
   * Menghitung Skor Kepercayaan (Trust Score) akun Discord untuk deteksi Alt & Bot Raid
   * @param {import('discord.js').GuildMember} member
   * @returns {{ score: number, rating: string, badge: string, color: string, breakdown: string[] }}
   */
  static calculateTrustScore(member) {
    const user = member.user;
    let score = 50; // Baseline
    const breakdown = [];

    const now = Date.now();
    const createdTimestamp = user.createdTimestamp;
    const ageInHours = Math.floor((now - createdTimestamp) / (1000 * 60 * 60));
    const ageInDays = Math.floor(ageInHours / 24);

    // 1. Evaluasi Usia Akun Discord
    if (ageInHours < 24) {
      score -= 35;
      breakdown.push(`🔴 Usia akun sangat baru (<24 jam: ${ageInHours} jam): -35 poin`);
    } else if (ageInDays < 3) {
      score -= 25;
      breakdown.push(`🔴 Usia akun <3 hari (${ageInDays} hari): -25 poin`);
    } else if (ageInDays < 7) {
      score -= 15;
      breakdown.push(`🟡 Usia akun <7 hari (${ageInDays} hari): -15 poin`);
    } else if (ageInDays >= 365) {
      score += 35;
      breakdown.push(`🟢 Akun lawas (>1 tahun: ${Math.floor(ageInDays / 365)} tahun): +35 poin`);
    } else if (ageInDays >= 180) {
      score += 25;
      breakdown.push(`🟢 Akun mapan (>6 bulan): +25 poin`);
    } else if (ageInDays >= 30) {
      score += 15;
      breakdown.push(`🟢 Akun aktif (>1 bulan): +15 poin`);
    }

    // 2. Evaluasi Foto Profil (Avatar)
    const isDefaultAvatar = user.avatar === null;
    if (isDefaultAvatar) {
      score -= 20;
      breakdown.push('🔴 Menggunakan Avatar Default Discord: -20 poin');
    } else {
      score += 15;
      breakdown.push('🟢 Menggunakan Foto Profil Kustom: +15 poin');
    }

    // 3. Evaluasi Pola Nama Pengguna
    const username = user.username.toLowerCase();
    const isSuspiciousPattern = /^[a-z0-9_]{3,}[0-9]{5,}$/.test(username) || /^user_[a-z0-9]+$/.test(username);
    if (isSuspiciousPattern) {
      score -= 15;
      breakdown.push('🟡 Pola username mirip akun otomatis / alt: -15 poin');
    }

    // 4. Evaluasi Nitro / Server Booster
    if (member.premiumSince) {
      score += 20;
      breakdown.push('💎 Server Booster: +20 poin');
    }

    // Clamp score 5 - 100
    score = Math.max(5, Math.min(100, score));

    let rating = 'Normal';
    let badge = '🟡';
    let color = '#FBBF24'; // Amber

    if (score >= 85) {
      rating = 'Sangat Terpercaya (Verified Trust)';
      badge = '🟢';
      color = '#10B981'; // Green
    } else if (score >= 60) {
      rating = 'Aman & Wajar';
      badge = '🟢';
      color = '#38BDF8'; // Sky Blue
    } else if (score >= 40) {
      rating = 'Perlu Diwaspadai (Akun Baru / Minim Identitas)';
      badge = '🟡';
      color = '#F59E0B'; // Amber
    } else {
      rating = 'Risiko Tinggi (Diduga Akun Alt / Bot)';
      badge = '🔴';
      color = '#EF4444'; // Red
    }

    return {
      score,
      rating,
      badge,
      color,
      breakdown,
    };
  }

  /**
   * Mencatat statistik verifikasi secara persisten
   */
  static recordStats(guildId, type = 'success') {
    const current = getServerConfig(guildId);
    const stats = { ...(current.verifyStats || { totalVerified: 0, totalFailed: 0, totalBlockedAlt: 0 }) };

    if (type === 'success') {
      stats.totalVerified = (stats.totalVerified || 0) + 1;
      stats.lastVerifiedAt = new Date().toISOString();
    } else if (type === 'failed') {
      stats.totalFailed = (stats.totalFailed || 0) + 1;
    } else if (type === 'alt_blocked') {
      stats.totalBlockedAlt = (stats.totalBlockedAlt || 0) + 1;
      stats.totalFailed = (stats.totalFailed || 0) + 1;
    }

    updateServerConfig(guildId, { verifyStats: stats });
    return stats;
  }

  /**
   * Membangun Menu Pemilihan Role Awal (Starter Roles Onboarding)
   * @param {import('discord.js').Guild} guild
   * @param {Array<{ roleId: string, label: string, emoji?: string, description?: string }>} starterRoles
   */
  static buildStarterRoleSelector(guild, starterRoles = []) {
    if (!Array.isArray(starterRoles) || starterRoles.length === 0) return null;

    const validOptions = [];
    for (const item of starterRoles) {
      const role = guild.roles.cache.get(item.roleId);
      if (role) {
        const opt = new StringSelectMenuOptionBuilder()
          .setLabel(item.label || role.name)
          .setValue(role.id)
          .setDescription(item.description ? item.description.substring(0, 50) : `Dapatkan role @${role.name}`);

        if (item.emoji) {
          opt.setEmoji(item.emoji);
        }
        validOptions.push(opt);
      }
    }

    if (validOptions.length === 0) return null;

    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId('v_starter_roles_select')
      .setPlaceholder('🎭 Pilih role minat / notifikasi tambahan Anda (Opsional)...')
      .setMinValues(0)
      .setMaxValues(Math.min(validOptions.length, 5))
      .addOptions(validOptions);

    return new ActionRowBuilder().addComponents(selectMenu);
  }

  /**
   * Membangun Kartu Tiket Review Verifikasi Manual untuk Staf
   */
  static buildManualReviewCard(guild, member, answers = {}, trustData) {
    const user = member.user;

    const embed = new EmbedBuilder()
      .setColor(trustData.color || '#38BDF8')
      .setTitle('📋 Pendaftaran Verifikasi Baru • Menunggu Review Staf')
      .setDescription(
        `Pengguna ${user} (\`${user.tag}\`) baru saja mengirimkan formulir pendaftaran verifikasi dan membutuhkan persetujuan staf moderator.`
      )
      .setThumbnail(user.displayAvatarURL({ dynamic: true }))
      .addFields(
        {
          name: '👤 Profil Pengguna',
          value: `• **Akun:** ${user} (\`${user.id}\`)\n• **Nama Pengguna:** \`${user.username}\`\n• **Dibuat:** <t:${Math.floor(user.createdTimestamp / 1000)}:R>`,
          inline: true,
        },
        {
          name: '🛡️ Skor Kepercayaan Akun',
          value: `**${trustData.badge} ${trustData.score}%**\nStatus: \`${trustData.rating}\``,
          inline: true,
        },
        {
          name: '📝 Data Formulir Pendaftaran',
          value:
            `• **Nama / Panggilan:** ${answers.name || '_Tidak diisi_'}\n` +
            `• **Usia / Kategori:** ${answers.age || '_Tidak diisi_'}\n` +
            `• **Alasan Bergabung:**\n\`\`\`${answers.reason || 'Tidak ada alasan.'}\`\`\``,
          inline: false,
        }
      )
      .setFooter({ text: `${guild.name} • Antrean Review Verifikasi Manual` })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`v_manual_approve|${user.id}`)
        .setLabel('Setujui & Beri Role')
        .setStyle(ButtonStyle.Success)
        .setEmoji('✅'),
      new ButtonBuilder()
        .setCustomId(`v_manual_reject|${user.id}`)
        .setLabel('Tolak Pendaftaran')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('❌')
    );

    return { embed, components: [row] };
  }

  /**
   * Membangun Kartu Dashboard Analitik & Metrik Verifikasi
   */
  static buildAnalyticsDashboard(guildId, guild) {
    const serverConfig = getServerConfig(guildId);
    const stats = serverConfig.verifyStats || { totalVerified: 0, totalFailed: 0, totalBlockedAlt: 0 };
    const totalAttempts = (stats.totalVerified || 0) + (stats.totalFailed || 0);
    const successRate = totalAttempts > 0 ? Math.round(((stats.totalVerified || 0) / totalAttempts) * 100) : 100;

    const barLength = 12;
    const filledBars = Math.round((successRate / 100) * barLength);
    const emptyBars = Math.max(0, barLength - filledBars);
    const progressBar = '█'.repeat(filledBars) + '░'.repeat(emptyBars);

    const embed = new EmbedBuilder()
      .setColor('#10B981')
      .setTitle(`📊 Analitik & Metrik Verifikasi • ${guild.name}`)
      .setDescription(
        `Ringkasan performa dan efektivitas sistem keamanan verifikasi member secara real-time.`
      )
      .addFields(
        {
          name: '👥 Total Member Terverifikasi',
          value: `**${stats.totalVerified || 0}** pengguna`,
          inline: true,
        },
        {
          name: '❌ Percobaan Gagal / Salah',
          value: `**${stats.totalFailed || 0}** kali`,
          inline: true,
        },
        {
          name: '🚫 Akun Alt / Bot Dicegah',
          value: `**${stats.totalBlockedAlt || 0}** akun`,
          inline: true,
        },
        {
          name: '📈 Rasio Kelulusan (Pass Rate)',
          value: `\`${progressBar}\` **${successRate}%** (${stats.totalVerified}/${totalAttempts} percobaan)`,
          inline: false,
        },
        {
          name: '⚙️ Mode Verifikasi Aktif',
          value: `\`${(serverConfig.verifyMode || 'image').toUpperCase()}\``,
          inline: true,
        },
        {
          name: '🛡️ Usia Akun Minimal',
          value: serverConfig.verifyMinAccountAgeDays > 0 ? `\`${serverConfig.verifyMinAccountAgeDays} Hari\`` : '`Tidak Dibatasi`',
          inline: true,
        },
        {
          name: '⏱️ Terakhir Terverifikasi',
          value: stats.lastVerifiedAt ? `<t:${Math.floor(new Date(stats.lastVerifiedAt).getTime() / 1000)}:R>` : '_Belum ada aktivitas_',
          inline: true,
        }
      )
      .setThumbnail('https://cdn-icons-png.flaticon.com/512/3135/3135715.png')
      .setFooter({ text: `${guild.name} • Verification Analytics Suite` })
      .setTimestamp();

    return embed;
  }
}

module.exports = VerifyIntelligence;
