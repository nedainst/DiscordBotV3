const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
} = require('discord.js');
const { getServerConfig, getWarnings } = require('../config/database.js');
const { getUser, getShopItems } = require('./economyManager.js');
const { getUserData, getUserRank, getLevelProgress, getRankTier } = require('./levelManager.js');
const { calculateTrustScore } = require('./verifyIntelligence.js');
const config = require('../config.json');

/**
 * Memeriksa apakah member memiliki status Staf / Moderator / Admin
 */
function isStaffMember(member) {
  if (!member) return false;
  if (member.guild && member.guild.ownerId === member.id) return true;
  return (
    member.permissions.has(PermissionFlagsBits.Administrator) ||
    member.permissions.has(PermissionFlagsBits.ManageGuild) ||
    member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
    member.permissions.has(PermissionFlagsBits.KickMembers) ||
    member.permissions.has(PermissionFlagsBits.BanMembers)
  );
}

/**
 * Menentukan view yang valid (mencegah non-staf membuka view admin)
 */
function resolveView(member, forceView = 'auto') {
  const isStaff = isStaffMember(member);
  if (forceView === 'admin') {
    return isStaff ? 'admin' : 'member';
  }
  if (forceView === 'member') {
    return 'member';
  }
  return isStaff ? 'admin' : 'member';
}

// =========================================================================
// 1. SISTEM VERIFIKASI (VERIFY)
// =========================================================================
function buildVerifyNavigation(guild, member, forceView = 'auto') {
  const isStaff = isStaffMember(member);
  const view = resolveView(member, forceView);
  const cfg = getServerConfig(guild.id);

  if (view === 'admin') {
    const verifiedRole = cfg.verifyRole ? `<@&${cfg.verifyRole}>` : '`Belum Disetel`';
    const unverifiedRole = cfg.verifyRemoveRole ? `<@&${cfg.verifyRemoveRole}>` : '`Tidak Ada`';
    const logChan = cfg.logVerifyChannel ? `<#${cfg.logVerifyChannel}>` : cfg.logChannel ? `<#${cfg.logChannel}>` : '`Belum Diatur`';
    const reviewChan = cfg.verifyStaffReviewChannel ? `<#${cfg.verifyStaffReviewChannel}>` : '`Tidak Aktif`';

    const embed = new EmbedBuilder()
      .setColor('#10B981')
      .setAuthor({ name: `🛡️ PUSAT KENDALI VERIFIKASI • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('👑 Dashboard Eksekutif: Sistem Verifikasi 2.0')
      .setDescription(
        `Selamat datang di panel kendali verifikasi server.\n` +
        `Sistem ini mengamankan gerbang masuk server dengan 7 mode verifikasi, deteksi akun alt, dan skor kepercayaan AI.\n\n` +
        `### 📌 Status Pengaturan Saat Ini:\n` +
        `• **Metode Aktif:** \`${(cfg.verifyMode || 'image').toUpperCase()}\`\n` +
        `• **Role Terverifikasi:** ${verifiedRole}\n` +
        `• **Role Unverified (Dicabut):** ${unverifiedRole}\n` +
        `• **Batas Usia Akun Discord:** \`${cfg.verifyMinAccountAgeDays || 0} Hari\`\n` +
        `• **Ambang Skor Kepercayaan AI:** \`${cfg.verifyMinTrustScore || 40} / 100\`\n` +
        `• **Batas Percobaan Gagal:** \`${cfg.verifyMaxAttempts || 3}x Percobaan\`\n` +
        `• **Saluran Antrean Review Staf:** ${reviewChan}\n` +
        `• **Saluran Log Masuk:** ${logChan}`
      )
      .setFooter({ text: 'Mode Tampilan: ADMINISTRATOR • Tekan tombol di bawah untuk konfigurasi instan' })
      .setTimestamp();

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_modal_open|verify_admin_config').setLabel('Atur Parameter (Modal)').setStyle(ButtonStyle.Primary).setEmoji('⚙️'),
      new ButtonBuilder().setCustomId('nav_btn|verify_admin_deploy').setLabel('Kirim Panel ke Chat').setStyle(ButtonStyle.Success).setEmoji('🚀'),
      new ButtonBuilder().setCustomId('nav_btn|verify_admin_analytics').setLabel('Lihat Analitik').setStyle(ButtonStyle.Secondary).setEmoji('📊')
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_view_toggle|verify|member').setLabel('Lihat Mode Member').setStyle(ButtonStyle.Secondary).setEmoji('👥'),
      new ButtonBuilder().setCustomId('nav_btn|verify_refresh').setLabel('Segarkan Status').setStyle(ButtonStyle.Secondary).setEmoji('🔄')
    );

    return { embed, components: [row1, row2] };
  } else {
    // MEMBER VIEW
    const isVerified = cfg.verifyRole && member.roles.cache.has(cfg.verifyRole);
    const trust = calculateTrustScore(member);
    const statusText = isVerified ? '🟢 **TERVERIFIKASI RESMI**' : '🟡 **BELUM TERVERIFIKASI**';

    const embed = new EmbedBuilder()
      .setColor(isVerified ? '#10B981' : '#F59E0B')
      .setAuthor({ name: `🛡️ GERBANG VERIFIKASI WARGA • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle(`Halo, ${member.displayName || member.user.username}!`)
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
      .setDescription(
        `Verifikasi diperlukan untuk membuka akses penuh ke seluruh saluran diskusi, voice chat, dan fitur komunitas kami.\n\n` +
        `### 👤 Status Akun Anda:\n` +
        `• **Status Kewargaan:** ${statusText}\n` +
        `• **Skor Kepercayaan Akun:** \`${trust.score}/100\` (${trust.badge} ${trust.rating})\n` +
        `• **Usia Akun Discord:** \`${trust.ageDays} hari\` (Dibuat: <t:${Math.floor(member.user.createdTimestamp / 1000)}:R>)\n` +
        `• **Tanggal Masuk Server:** <t:${Math.floor(member.joinedTimestamp / 1000)}:R>\n\n` +
        (isVerified
          ? '✅ *Akun Anda telah berstatus Terverifikasi Penuh dan memiliki hak akses ke seluruh saluran server.*'
          : '👉 *Tekan tombol **Mulai Verifikasi** di bawah untuk menyelesaikan proses verifikasi Anda.*')
      )
      .setFooter({ text: 'Mode Tampilan: MEMBER • Silhouette Bot Zero-Trust Gateway' })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('nav_modal_open|verify_member')
        .setLabel(isVerified ? 'Verifikasi Ulang' : 'Mulai Verifikasi')
        .setStyle(isVerified ? ButtonStyle.Secondary : ButtonStyle.Success)
        .setEmoji('🛡️'),
      new ButtonBuilder().setCustomId('nav_btn|verify_check_status').setLabel('Cek Status Saya').setStyle(ButtonStyle.Primary).setEmoji('🔄')
    );

    if (isStaff) {
      row.addComponents(new ButtonBuilder().setCustomId('nav_view_toggle|verify|admin').setLabel('Mode Admin').setStyle(ButtonStyle.Secondary).setEmoji('👑'));
    }

    return { embed, components: [row] };
  }
}

// =========================================================================
// 2. MODERASI SERVER (MOD)
// =========================================================================
function buildModNavigation(guild, member, forceView = 'auto') {
  const isStaff = isStaffMember(member);
  const view = resolveView(member, forceView);

  if (view === 'admin') {
    const embed = new EmbedBuilder()
      .setColor('#EF4444')
      .setAuthor({ name: `🔨 PUSAT KOMANDO MODERASI • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('👑 Executive Moderation Hub & Disiplin')
      .setDescription(
        `Pusat eksekusi sanksi dan penegakan aturan server secara instan tanpa perlu mengetik opsi yang panjang.\n\n` +
        `### 📌 Fitur Tindakan Staf:\n` +
        `• **Sanksi Cepat (Modal):** Ban, Kick, Timeout, dan Peringatan dalam satu formulir interaktif.\n` +
        `• **Peringatan Resmi (Warn Modal):** Catat pelanggaran ke dalam basis data audit permanen.\n` +
        `• **Purge / Bersihkan Pesan (Clear Modal):** Hapus 1-100 pesan sekaligus dengan filter target.\n` +
        `• **Kunci Darurat (Lockdown):** Isolasi saluran obrolan dari serangan spam seketika.`
      )
      .setFooter({ text: 'Mode Tampilan: MODERATOR / ADMIN • Seluruh aksi tercatat di audit log' })
      .setTimestamp();

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_modal_open|mod_action').setLabel('Sanksi Cepat (Modal)').setStyle(ButtonStyle.Danger).setEmoji('🔨'),
      new ButtonBuilder().setCustomId('nav_modal_open|mod_warn').setLabel('Beri Peringatan (Modal)').setStyle(ButtonStyle.Primary).setEmoji('⚠️'),
      new ButtonBuilder().setCustomId('nav_modal_open|mod_clear').setLabel('Purge Chat (Modal)').setStyle(ButtonStyle.Secondary).setEmoji('🧹')
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_btn|mod_lockdown_toggle').setLabel('Emergency Lockdown Saluran').setStyle(ButtonStyle.Danger).setEmoji('🔒'),
      new ButtonBuilder().setCustomId('nav_view_toggle|mod|member').setLabel('Lihat Mode Member').setStyle(ButtonStyle.Secondary).setEmoji('👥')
    );

    return { embed, components: [row1, row2] };
  } else {
    // MEMBER VIEW
    const warnings = getWarnings(guild.id, member.id);
    const isTimeout = member.isCommunicationDisabled();

    const embed = new EmbedBuilder()
      .setColor(warnings.length === 0 ? '#10B981' : '#F59E0B')
      .setAuthor({ name: `📋 REKAM JEJAK ETIKA & DISIPLIN • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle(`Catatan Kedisiplinan: ${member.displayName || member.user.username}`)
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
      .setDescription(
        `Server kami mengedepankan lingkungan komunitas yang ramah, sopan, dan aman bagi semua orang.\n\n` +
        `### 📜 Ringkasan Akun Anda:\n` +
        `• **Peringatan Aktif:** \`${warnings.length} Peringatan\`\n` +
        `• **Status Pembatasan Chat (Timeout):** ${isTimeout ? '🔴 Sedang Dibatasi' : '🟢 Bersih (Tidak Dibatasi)'}\n` +
        `• **Status Riwayat:** ${warnings.length === 0 ? '🌟 **Rekam Jejak Sempurna (Good Standing)**' : '⚠️ **Memiliki Catatan Pelanggaran**'}\n\n` +
        (warnings.length > 0
          ? `_Jika Anda merasa sanksi atau peringatan yang Anda terima tidak adil, Anda dapat mengajukan permohonan banding resmi kepada tim staf._`
          : `_Terima kasih telah mematuhi pedoman komunitas server kami!_`)
      )
      .setFooter({ text: 'Mode Tampilan: MEMBER • Transparansi Etika & Moderasi' })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_btn|mod_my_warnings').setLabel('Lihat Riwayat Saya').setStyle(ButtonStyle.Primary).setEmoji('📋'),
      new ButtonBuilder().setCustomId('nav_modal_open|mod_appeal').setLabel('Ajukan Banding Sanksi (Modal)').setStyle(ButtonStyle.Secondary).setEmoji('⚖️')
    );

    if (isStaff) {
      row.addComponents(new ButtonBuilder().setCustomId('nav_view_toggle|mod|admin').setLabel('Mode Staf').setStyle(ButtonStyle.Secondary).setEmoji('👑'));
    }

    return { embed, components: [row] };
  }
}

// =========================================================================
// 3. PERTAHANAN & KEAMANAN (SECURITY)
// =========================================================================
function buildSecurityNavigation(guild, member, forceView = 'auto') {
  const isStaff = isStaffMember(member);
  const view = resolveView(member, forceView);
  const cfg = getServerConfig(guild.id);

  if (view === 'admin') {
    const isAntiNuke = cfg.antiNukeEnabled !== false ? '🟢 **AKTIF**' : '🔴 **NONAKTIF**';
    const isPanic = cfg.emergencyPanicActive ? '🚨 **SEDANG KUNCI TOTAL (PANIC ON)**' : '🟢 **NORMAL**';

    const embed = new EmbedBuilder()
      .setColor('#EF4444')
      .setAuthor({ name: `🚨 CYBER DEFENSE CENTER • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('👑 Pusat Komando Keamanan Pertahanan & Anti-Nuke')
      .setDescription(
        `Arsitektur pertahanan siber bot memantau aktivitas mencurigakan, serangan massal nuking, dan percobaan pengambilalihan server secara otomatis.\n\n` +
        `### 🛡️ Status Komponen Pertahanan:\n` +
        `• **Perisai Anti-Nuke:** ${isAntiNuke}\n` +
        `• **Status Emergency Panic Shield:** ${isPanic}\n` +
        `• **Sensitivitas Deteksi:** \`${(cfg.antiNukeSensitivity || 'medium').toUpperCase()}\`\n` +
        `• **Tindakan Karantina:** \`${(cfg.antiNukePunishment || 'quarantine').toUpperCase()}\`\n` +
        `• **Filter Anti-Invite:** ${cfg.antiInvite !== false ? '🟢 Aktif' : '🔴 Mati'}\n` +
        `• **Filter Anti-Spam:** ${cfg.antiSpam !== false ? '🟢 Aktif' : '🔴 Mati'}\n` +
        `• **Restricted Role Admin:** ${cfg.adminRole ? `<@&${cfg.adminRole}>` : '`Hanya Owner & Discord Admin`'}`
      )
      .setFooter({ text: 'Mode Tampilan: ADMINISTRATOR • Zero-Trust Security Silhouette' })
      .setTimestamp();

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_btn|sec_panic_toggle').setLabel(cfg.emergencyPanicActive ? 'Matikan Panic Shield' : '🚨 Panic Lockdown Darurat').setStyle(cfg.emergencyPanicActive ? ButtonStyle.Success : ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('nav_modal_open|sec_config').setLabel('Filter Automod (Modal)').setStyle(ButtonStyle.Primary).setEmoji('⚙️'),
      new ButtonBuilder().setCustomId('nav_btn|sec_audit_perms').setLabel('Audit Permissions').setStyle(ButtonStyle.Secondary).setEmoji('🛡️')
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_view_toggle|security|member').setLabel('Lihat Mode Member').setStyle(ButtonStyle.Secondary).setEmoji('👥'),
      new ButtonBuilder().setCustomId('nav_btn|sec_refresh').setLabel('Segarkan Status').setStyle(ButtonStyle.Secondary).setEmoji('🔄')
    );

    return { embed, components: [row1, row2] };
  } else {
    // MEMBER VIEW
    const embed = new EmbedBuilder()
      .setColor('#3B82F6')
      .setAuthor({ name: `🛡️ TRANSPARANSI KEAMANAN SERVER • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('Status Proteksi & Keamanan Server')
      .setDescription(
        `Server ini menggunakan sistem proteksi terpadu untuk memastikan lingkungan yang aman, bebas scam link, phishing, dan spamming.\n\n` +
        `### 🔒 Kebijakan Keamanan Server:\n` +
        `• **Anti-Phishing & Link Invite:** Link invite eksternal berbahaya otomatis disaring.\n` +
        `• **Anti-Spam Filter:** Pengiriman pesan beruntun berkecepatan tinggi dibatasi.\n` +
        `• **Verifikasi Masuk:** Akun bot otomatis ditahan sebelum diverifikasi.\n\n` +
        `### 💡 Tips Menjaga Keamanan Akun Anda:\n` +
        `1. Aktifkan **Autentikasi Dua Faktor (2FA)** di akun Discord Anda.\n` +
        `2. Jangan pernah mengklik tautan hadiah Nitro gratis atau membagikan token/QR code akun.\n` +
        `3. Jika Anda melihat celah keamanan atau akun peretas di server ini, laporkan segera!`
      )
      .setFooter({ text: 'Mode Tampilan: MEMBER • Laporkan ancaman segera kepada staf' })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_modal_open|sec_report_threat').setLabel('Laporkan Ancaman / Celah (Modal)').setStyle(ButtonStyle.Danger).setEmoji('🚨'),
      new ButtonBuilder().setCustomId('nav_btn|sec_check_status').setLabel('Cek Status Server').setStyle(ButtonStyle.Primary).setEmoji('🛡️')
    );

    if (isStaff) {
      row.addComponents(new ButtonBuilder().setCustomId('nav_view_toggle|security|admin').setLabel('Mode Admin').setStyle(ButtonStyle.Secondary).setEmoji('👑'));
    }

    return { embed, components: [row] };
  }
}

// =========================================================================
// 4. PUSAT KONFIGURASI (SETUP)
// =========================================================================
function buildSetupNavigation(guild, member, forceView = 'auto') {
  const isStaff = isStaffMember(member);
  const view = resolveView(member, forceView);
  const cfg = getServerConfig(guild.id);

  if (view === 'admin') {
    const embed = new EmbedBuilder()
      .setColor('#5865F2')
      .setAuthor({ name: `⚙️ PUSAT KONFIGURASI SERVER • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('👑 Central Configuration Switchboard')
      .setDescription(
        `Panel kontrol saklar utama untuk mengatur modul fitur, saluran otomatis, dan integrasi bot.\n\n` +
        `### 📌 Status Modul Aktif:\n` +
        `• **Pesan Sambutan (Welcome):** ${cfg.welcomeEnabled ? `🟢 Saluran <#${cfg.welcomeChannel}>` : '🔴 Nonaktif'}\n` +
        `• **Pesan Perpisahan (Leave):** ${cfg.leaveEnabled ? `🟢 Saluran <#${cfg.leaveChannel}>` : '🔴 Nonaktif'}\n` +
        `• **Panel Tiket Bantuan:** ${cfg.ticketPanelChannel ? `🟢 Saluran <#${cfg.ticketPanelChannel}>` : '🔴 Belum Dipasang'}\n` +
        `• **Voice Room Pribadi:** ${cfg.tempVoiceEnabled ? '🟢 Aktif (Join-To-Create)' : '🔴 Nonaktif'}\n` +
        `• **Status Tracker (Stats):** ${cfg.statsTrackerEnabled ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
        `• **Sistem Leveling & XP:** ${cfg.levelingEnabled !== false ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
        `• **Saran & Kritik (Suggestions):** ${cfg.suggestionChannel ? `🟢 Saluran <#${cfg.suggestionChannel}>` : '🔴 Belum Diatur'}`
      )
      .setFooter({ text: 'Mode Tampilan: ADMINISTRATOR • Setup mudah dengan satu klik formulir' })
      .setTimestamp();

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_modal_open|setup_quick').setLabel('Setup Cepat (Modal)').setStyle(ButtonStyle.Primary).setEmoji('⚙️'),
      new ButtonBuilder().setCustomId('nav_btn|setup_go_ticket').setLabel('Panel Tiket').setStyle(ButtonStyle.Secondary).setEmoji('🎫'),
      new ButtonBuilder().setCustomId('nav_btn|setup_go_voice').setLabel('Saluran Voice').setStyle(ButtonStyle.Secondary).setEmoji('🔊'),
      new ButtonBuilder().setCustomId('nav_btn|setup_go_stats').setLabel('Stats Tracker').setStyle(ButtonStyle.Secondary).setEmoji('📊')
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_view_toggle|setup|member').setLabel('Lihat Mode Member').setStyle(ButtonStyle.Secondary).setEmoji('👥'),
      new ButtonBuilder().setCustomId('nav_btn|setup_refresh').setLabel('Segarkan Status').setStyle(ButtonStyle.Secondary).setEmoji('🔄')
    );

    return { embed, components: [row1, row2] };
  } else {
    // MEMBER VIEW
    const embed = new EmbedBuilder()
      .setColor('#5865F2')
      .setAuthor({ name: `🗺️ DIREKTORI LAYANAN SERVER • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('Panduan Fasilitas & Saluran Komunitas')
      .setDescription(
        `Temukan berbagai fasilitas otomatis yang dapat Anda gunakan di server **${guild.name}**:\n\n` +
        `### 🌟 Fasilitas Tersedia:\n` +
        `• **🎫 Layanan Tiket Bantuan:** Butuh bantuan staf atau ingin melaporkan kendala rahasia? Buat tiket resmi.\n` +
        `• **🔊 Saluran Voice Room Mandiri:** Klik saluran Join-to-Create untuk otomatis memiliki ruang obrolan suara pribadi.\n` +
        `• **💡 Kotak Saran & Kritik:** Punya usulan ide untuk server? Kirimkan saran Anda dan dapatkan voting komunitas.\n` +
        `• **⭐ Sistem Level & Ranking:** Mengobrol di chat atau nongkrong di voice untuk meraih kartu peringkat prestisius.\n` +
        `• **💳 Ekonomi Koin & Toko:** Ambil koin harian gratis dan beli peran eksklusif di toko server.`
      )
      .setFooter({ text: 'Mode Tampilan: MEMBER • Panduan fasilitas warga server' })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_btn|setup_member_open_ticket').setLabel('Buka Tiket Bantuan').setStyle(ButtonStyle.Primary).setEmoji('🎫'),
      new ButtonBuilder().setCustomId('nav_btn|setup_member_suggest').setLabel('Kirim Saran Ide').setStyle(ButtonStyle.Success).setEmoji('💡'),
      new ButtonBuilder().setCustomId('nav_btn|setup_member_rules').setLabel('Lihat Peraturan').setStyle(ButtonStyle.Secondary).setEmoji('📜')
    );

    if (isStaff) {
      row.addComponents(new ButtonBuilder().setCustomId('nav_view_toggle|setup|admin').setLabel('Mode Admin').setStyle(ButtonStyle.Secondary).setEmoji('👑'));
    }

    return { embed, components: [row] };
  }
}

// =========================================================================
// 5. PUSAT INFORMASI & PROFIL (INFO)
// =========================================================================
function buildInfoNavigation(guild, member, forceView = 'auto') {
  const isStaff = isStaffMember(member);
  const view = resolveView(member, forceView);

  if (view === 'admin') {
    const memory = process.memoryUsage();
    const heapUsedMB = (memory.heapUsed / 1024 / 1024).toFixed(1);
    const heapTotalMB = (memory.heapTotal / 1024 / 1024).toFixed(1);

    const embed = new EmbedBuilder()
      .setColor('#3B82F6')
      .setAuthor({ name: `🖥️ TELEMETRI & INTELIJEN SERVER • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('👑 Executive System Diagnostics & Host Specs')
      .setDescription(
        `Laporan performa teknis, stabilitas hosting VPS, dan ringkasan entitas server saat ini.\n\n` +
        `### 📊 Statistik Entitas Server:\n` +
        `• **Total Anggota:** \`${guild.memberCount.toLocaleString('id-ID')} Member\`\n` +
        `• **Total Saluran:** \`${guild.channels.cache.size} Saluran\`\n` +
        `• **Total Peran (Roles):** \`${guild.roles.cache.size} Roles\`\n` +
        `• **Server Boost Level:** \`Level ${guild.premiumTier} (${guild.premiumSubscriptionCount || 0} Boosts)\`\n\n` +
        `### ⚡ Metrik Performa Bot:\n` +
        `• **Penggunaan RAM Heap:** \`${heapUsedMB} MB / ${heapTotalMB} MB\` (Ultra Ringan)\n` +
        `• **Node.js Runtime:** \`${process.version}\`\n` +
        `• **Discord.js Library:** \`v14.18.0\`\n` +
        `• **Uptime Host:** \`${Math.floor(process.uptime() / 3600)} Jam ${Math.floor((process.uptime() % 3600) / 60)} Menit\``
      )
      .setFooter({ text: 'Mode Tampilan: ADMINISTRATOR • Diagnostic & Intel Engine' })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_modal_open|info_lookup').setLabel('Investigasi Member (Modal)').setStyle(ButtonStyle.Primary).setEmoji('🔍'),
      new ButtonBuilder().setCustomId('nav_btn|info_ping').setLabel('Cek Latensi API').setStyle(ButtonStyle.Secondary).setEmoji('📡'),
      new ButtonBuilder().setCustomId('nav_view_toggle|info|member').setLabel('Lihat Mode Member').setStyle(ButtonStyle.Secondary).setEmoji('👥')
    );

    return { embed, components: [row] };
  } else {
    // MEMBER VIEW
    const ecoUser = getUser(guild.id, member.id);
    const lvlUser = getUserData(guild.id, member.id);
    const prog = getLevelProgress(lvlUser.xp || 0);

    const embed = new EmbedBuilder()
      .setColor(member.displayHexColor || '#5865F2')
      .setAuthor({ name: `🪪 PASPOR KEWARGAAN • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle(`Profil Warga: ${member.displayName || member.user.username}`)
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
      .setDescription(
        `*(Bio):* "${lvlUser.bio || 'Warga aktif server yang ramah dan gemar berteman.'}"\n\n` +
        `### 📌 Identitas Akun:\n` +
        `• **Tag & Username:** \`${member.user.tag}\`\n` +
        `• **ID Akun:** \`${member.id}\`\n` +
        `• **Tanggal Masuk:** <t:${Math.floor(member.joinedTimestamp / 1000)}:D> (<t:${Math.floor(member.joinedTimestamp / 1000)}:R>)\n` +
        `• **Pembuatan Akun:** <t:${Math.floor(member.user.createdTimestamp / 1000)}:D>\n\n` +
        `### 🏆 Prestasi & Kekayaan:\n` +
        `• **Level Keaktifan:** \`Level ${prog.level}\` (${prog.percentage}% menuju Lvl ${prog.level + 1})\n` +
        `• **Dompet Saldo Koin:** \`${(ecoUser.balance || 0).toLocaleString('id-ID')} Koin\` (Bank: \`${(ecoUser.bank || 0).toLocaleString('id-ID')}\`)\n` +
        `• **Peran Utama:** ${member.roles.highest}`
      )
      .setFooter({ text: 'Mode Tampilan: MEMBER • Kustomisasi profil Anda melalui tombol di bawah' })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_btn|info_avatar_view').setLabel('Avatar & Banner HD').setStyle(ButtonStyle.Primary).setEmoji('🖼️'),
      new ButtonBuilder().setCustomId('nav_modal_open|info_bio').setLabel('Ubah Bio Profil (Modal)').setStyle(ButtonStyle.Secondary).setEmoji('📝'),
      new ButtonBuilder().setCustomId('nav_btn|info_ping').setLabel('Latensi Bot').setStyle(ButtonStyle.Secondary).setEmoji('📡')
    );

    if (isStaff) {
      row.addComponents(new ButtonBuilder().setCustomId('nav_view_toggle|info|admin').setLabel('Mode Admin').setStyle(ButtonStyle.Secondary).setEmoji('👑'));
    }

    return { embed, components: [row] };
  }
}

// =========================================================================
// 6. SISTEM EKONOMI & TOKO (ECO)
// =========================================================================
function buildEcoNavigation(guild, member, forceView = 'auto') {
  const isStaff = isStaffMember(member);
  const view = resolveView(member, forceView);
  const shopItems = getShopItems(guild.id);

  if (view === 'admin') {
    const embed = new EmbedBuilder()
      .setColor('#F59E0B')
      .setAuthor({ name: `🏦 BANK SENTRAL & MONETER • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('👑 Economy Central Treasury & Toko Admin')
      .setDescription(
        `Pengawasan sirkulasi keuangan, pengeluaran kas, serta manajemen inventaris toko server.\n\n` +
        `### 📊 Data Ekonomi Server:\n` +
        `• **Jumlah Barang di Toko:** \`${shopItems.length} Barang Tersedia\`\n` +
        `• **Mata Uang:** \`Koin Server (🪙)\`\n` +
        `• **Sistem Pembelian:** Menu Dropdown Otomatis (Instant Role Delivery)\n\n` +
        `### 🛠️ Fitur Admin Moneter:\n` +
        `• **Sesuaikan Saldo Member (Modal):** Tambah atau tarik koin dari member seketika.\n` +
        `• **Tambah Barang Toko (Modal):** Daftarkan role atau barang unik baru ke katalog pasar.`
      )
      .setFooter({ text: 'Mode Tampilan: ADMINISTRATOR • Treasury System' })
      .setTimestamp();

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_modal_open|eco_admin_funds').setLabel('Sesuaikan Saldo Member (Modal)').setStyle(ButtonStyle.Primary).setEmoji('➕'),
      new ButtonBuilder().setCustomId('nav_modal_open|eco_add_item').setLabel('Tambah Barang Toko (Modal)').setStyle(ButtonStyle.Success).setEmoji('📦'),
      new ButtonBuilder().setCustomId('nav_btn|eco_shop').setLabel('Buka Toko').setStyle(ButtonStyle.Secondary).setEmoji('🛒')
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_view_toggle|eco|member').setLabel('Lihat Mode Member').setStyle(ButtonStyle.Secondary).setEmoji('👥'),
      new ButtonBuilder().setCustomId('nav_btn|eco_refresh').setLabel('Segarkan Status').setStyle(ButtonStyle.Secondary).setEmoji('🔄')
    );

    return { embed, components: [row1, row2] };
  } else {
    // MEMBER VIEW
    const ecoUser = getUser(guild.id, member.id);
    const oneDay = 24 * 60 * 60 * 1000;
    const canClaim = Date.now() - (ecoUser.lastDaily || 0) >= oneDay;

    const embed = new EmbedBuilder()
      .setColor('#10B981')
      .setAuthor({ name: `💳 DOMPET KOIN DIGITAL • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle(`Dompet Kas: ${member.displayName || member.user.username}`)
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
      .setDescription(
        `Kumpulkan koin dari keaktifan chat, hadiah harian, dan mini-games arcade untuk membeli peran spesial di toko server!\n\n` +
        `### 💰 Rincian Keuangan Anda:\n` +
        `• **Uang Tunai (Cash):** \`${(ecoUser.balance || 0).toLocaleString('id-ID')} Koin\`\n` +
        `• **Tabungan Bank:** \`${(ecoUser.bank || 0).toLocaleString('id-ID')} Koin\`\n` +
        `• **Total Kekayaan:** \`${((ecoUser.balance || 0) + (ecoUser.bank || 0)).toLocaleString('id-ID')} Koin\`\n` +
        `• **Status Hadiah Harian:** ${canClaim ? '🟢 **Siap Diambil Sekarang (+500 Koin)!**' : '⏳ **Sudah Diambil (Kembali Besok)**'}\n\n` +
        `_Gunakan tombol di bawah untuk klaim daily, berbelanja, atau mentransfer koin ke teman!_`
      )
      .setFooter({ text: 'Mode Tampilan: MEMBER • Server Economy Engine' })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_btn|eco_daily').setLabel('Ambil Daily').setStyle(canClaim ? ButtonStyle.Success : ButtonStyle.Secondary).setEmoji('🎁'),
      new ButtonBuilder().setCustomId('nav_btn|eco_shop').setLabel('Buka Toko Server').setStyle(ButtonStyle.Primary).setEmoji('🛒'),
      new ButtonBuilder().setCustomId('nav_modal_open|eco_transfer').setLabel('Transfer Koin (Modal)').setStyle(ButtonStyle.Secondary).setEmoji('💸')
    );

    if (isStaff) {
      row.addComponents(new ButtonBuilder().setCustomId('nav_view_toggle|eco|admin').setLabel('Mode Admin').setStyle(ButtonStyle.Secondary).setEmoji('👑'));
    }

    return { embed, components: [row] };
  }
}

// =========================================================================
// 7. SISTEM LEVELING & XP (LEVEL)
// =========================================================================
function buildLevelNavigation(guild, member, forceView = 'auto') {
  const isStaff = isStaffMember(member);
  const view = resolveView(member, forceView);
  const cfg = getServerConfig(guild.id);

  if (view === 'admin') {
    const embed = new EmbedBuilder()
      .setColor('#8B5CF6')
      .setAuthor({ name: `⭐ LEVELING & XP ENGINE • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('👑 Leveling System & Role Rewards Admin')
      .setDescription(
        `Pengaturan sistem kenaikan level, pemberian hadiah role otomatis, dan penyesuaian XP member.\n\n` +
        `### 📌 Status Leveling Saat Ini:\n` +
        `• **Sistem Aktif:** ${cfg.levelingEnabled !== false ? '🟢 Ya' : '🔴 Mati'}\n` +
        `• **Voice Channel XP:** ${cfg.levelVoiceXpEnabled !== false ? '🟢 Aktif (XP saat di Voice)' : '🔴 Nonaktif'}\n` +
        `• **Saluran Pengumuman:** ${cfg.levelChannel ? `<#${cfg.levelChannel}>` : '`Saluran Obrolan Saat Ini`'}\n` +
        `• **Mode Tampilan:** \`${(cfg.levelDisplayFormat || 'card').toUpperCase()}\` (Canvas Card / Embed)\n\n` +
        `### 🛠️ Aksi Eksekutif Staf:\n` +
        `• **Set Level / XP Member (Modal):** Sesuaikan level atau tambah XP akun tertentu.\n` +
        `• **Reset Papan Peringkat:** Atur ulang database level jika diperlukan musim baru.`
      )
      .setFooter({ text: 'Mode Tampilan: ADMINISTRATOR • Leveling & Gamification System' })
      .setTimestamp();

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_modal_open|level_admin_set').setLabel('Set Level / XP (Modal)').setStyle(ButtonStyle.Primary).setEmoji('⚡'),
      new ButtonBuilder().setCustomId('nav_btn|level_leaderboard').setLabel('Lihat Leaderboard').setStyle(ButtonStyle.Secondary).setEmoji('🏆'),
      new ButtonBuilder().setCustomId('nav_btn|level_admin_reset_menu').setLabel('Reset Data').setStyle(ButtonStyle.Danger).setEmoji('🗑️')
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_view_toggle|level|member').setLabel('Lihat Mode Member').setStyle(ButtonStyle.Secondary).setEmoji('👥'),
      new ButtonBuilder().setCustomId('nav_btn|level_refresh').setLabel('Segarkan Status').setStyle(ButtonStyle.Secondary).setEmoji('🔄')
    );

    return { embed, components: [row1, row2] };
  } else {
    // MEMBER VIEW
    const lvlUser = getUserData(guild.id, member.id);
    const prog = getLevelProgress(lvlUser.xp || 0);
    const { rank } = getUserRank(guild.id, member.id);
    const tier = getRankTier(prog.level);

    const embed = new EmbedBuilder()
      .setColor('#8B5CF6')
      .setAuthor({ name: `⭐ PROGRES LEVEL & PRESTASI • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle(`Kartu Progres: ${member.displayName || member.user.username}`)
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
      .setDescription(
        `Kirim pesan dan aktif berbicara di saluran suara untuk menaikkan level serta membuka lencana prestisius!\n\n` +
        `### 📊 Statistik Peringkat Anda:\n` +
        `• **Peringkat Server:** \`#${rank}\` dari seluruh member\n` +
        `• **Tingkat Level:** ${tier.emoji} **Level ${prog.level}** (${tier.name})\n` +
        `• **Total Akumulasi XP:** \`${Number(prog.totalXp).toLocaleString('id-ID')} XP\`\n` +
        `• **Progres Level Berikutnya:** \`${Number(prog.currentXp).toLocaleString('id-ID')} / ${Number(prog.requiredXp).toLocaleString('id-ID')} XP\` (${prog.percentage}%)\n` +
        `• **Total Pesan Terkirim:** \`${(lvlUser.messages || 0).toLocaleString('id-ID')} Pesan\`\n\n` +
        `${'🟩'.repeat(Math.floor(prog.percentage / 10))}${'⬛'.repeat(10 - Math.floor(prog.percentage / 10))}`
      )
      .setFooter({ text: 'Mode Tampilan: MEMBER • Leveling Progression' })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_btn|level_canvas_card').setLabel('Kartu Canvas Rank HD').setStyle(ButtonStyle.Primary).setEmoji('🎴'),
      new ButtonBuilder().setCustomId('nav_btn|level_leaderboard').setLabel('Papan Peringkat').setStyle(ButtonStyle.Secondary).setEmoji('🏆'),
      new ButtonBuilder().setCustomId('nav_modal_open|level_custom_card').setLabel('Kustomisasi Kartu (Modal)').setStyle(ButtonStyle.Secondary).setEmoji('🎨')
    );

    if (isStaff) {
      row.addComponents(new ButtonBuilder().setCustomId('nav_view_toggle|level|admin').setLabel('Mode Admin').setStyle(ButtonStyle.Secondary).setEmoji('👑'));
    }

    return { embed, components: [row] };
  }
}

// =========================================================================
// 8. ARCADE MINI GAMES (GAME)
// =========================================================================
function buildGameNavigation(guild, member, forceView = 'auto') {
  const isStaff = isStaffMember(member);
  const view = resolveView(member, forceView);
  const cfg = getServerConfig(guild.id);

  if (view === 'admin') {
    const embed = new EmbedBuilder()
      .setColor('#EC4899')
      .setAuthor({ name: `🎲 REGULASI CASINO & ARCADE • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('👑 Arcade & Mini-Games Regulatory Admin')
      .setDescription(
        `Pengaturan batas taruhan koin, perlindungan dari kecanduan/spam judi, dan isolasi saluran game.\n\n` +
        `### 📌 Status Pengaturan Game:\n` +
        `• **Batas Minimal Taruhan:** \`${(cfg.gameMinBet || 10).toLocaleString('id-ID')} Koin\`\n` +
        `• **Batas Maksimal Taruhan:** \`${(cfg.gameMaxBet || 50000).toLocaleString('id-ID')} Koin\`\n` +
        `• **Saluran Khusus Game:** ${cfg.gameChannel ? `<#${cfg.gameChannel}>` : '`Bebas di Semua Saluran`'}\n` +
        `• **Mode Fair-Play Engine:** 🟢 Aktif (RNG Kriptografis Anti-Cheat)`
      )
      .setFooter({ text: 'Mode Tampilan: ADMINISTRATOR • Arcade Gaming Regulatory' })
      .setTimestamp();

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_modal_open|game_admin_config').setLabel('Batas Taruhan (Modal)').setStyle(ButtonStyle.Primary).setEmoji('⚙️'),
      new ButtonBuilder().setCustomId('nav_btn|game_setup_chan').setLabel('Atur Saluran Khusus').setStyle(ButtonStyle.Secondary).setEmoji('🔒')
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_view_toggle|game|member').setLabel('Lihat Mode Member').setStyle(ButtonStyle.Secondary).setEmoji('👥'),
      new ButtonBuilder().setCustomId('nav_btn|game_refresh').setLabel('Segarkan Status').setStyle(ButtonStyle.Secondary).setEmoji('🔄')
    );

    return { embed, components: [row1, row2] };
  } else {
    // MEMBER VIEW
    const ecoUser = getUser(guild.id, member.id);

    const embed = new EmbedBuilder()
      .setColor('#EC4899')
      .setAuthor({ name: `🕹️ ARCADE GAME LOUNGE • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('Arena Hiburan & Mini-Games Seru')
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
      .setDescription(
        `Nikmati ragam permainan interaktif berhadiah koin server bersama teman-teman Anda!\n\n` +
        `### 💰 Modal Bermain Anda:\n` +
        `• **Saldo Kas:** \`${(ecoUser.balance || 0).toLocaleString('id-ID')} Koin\`\n\n` +
        `### 🎮 Mini-Games Siap Main:\n` +
        `• 🎰 **Mesin Slot:** Putar reel 3-slot dengan peluang jackpot hingga **50x lipat**!\n` +
        `• 🃏 **Blackjack 21:** Adu kartu melawan Dealer Bot untuk mencapai nilai 21.\n` +
        `• ⭕ **Tic-Tac-Toe (XOX):** Tantang teman Anda bermain papan 3x3 dengan taruhan koin!\n` +
        `• 🧠 **Kuis Trivia:** Asah pengetahuan umum dan raih koin hadiah.\n` +
        `• ✂️ **Suit RPS & Lempar Koin:** Main suit cepat batu-gunting-kertas melawan bot.`
      )
      .setFooter({ text: 'Mode Tampilan: MEMBER • Tekan tombol untuk langsung mulai bermain' })
      .setTimestamp();

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_btn|game_slot').setLabel('Main Slot (100 Koin)').setStyle(ButtonStyle.Success).setEmoji('🎰'),
      new ButtonBuilder().setCustomId('nav_btn|game_bj').setLabel('Blackjack 21').setStyle(ButtonStyle.Primary).setEmoji('🃏'),
      new ButtonBuilder().setCustomId('nav_modal_open|game_ttt_challenge').setLabel('Tantang Teman (Modal)').setStyle(ButtonStyle.Secondary).setEmoji('⭕')
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_btn|game_trivia').setLabel('Kuis Trivia').setStyle(ButtonStyle.Secondary).setEmoji('🧠'),
      new ButtonBuilder().setCustomId('nav_btn|game_hub_open').setLabel('Lounge Lengkap').setStyle(ButtonStyle.Secondary).setEmoji('🕹️')
    );

    if (isStaff) {
      row2.addComponents(new ButtonBuilder().setCustomId('nav_view_toggle|game|admin').setLabel('Mode Admin').setStyle(ButtonStyle.Secondary).setEmoji('👑'));
    }

    return { embed, components: [row1, row2] };
  }
}

// =========================================================================
// 9. SISTEM PROTEKSI & RESTRICTED ACCESS (PROTECT)
// =========================================================================
function buildProtectNavigation(guild, member, forceView = 'auto') {
  const isStaff = isStaffMember(member);
  const view = resolveView(member, forceView);
  const cfg = getServerConfig(guild.id);

  if (view === 'admin') {
    const adminRoleText = cfg.adminRole ? `<@&${cfg.adminRole}>` : '`Hanya Owner & Discord Admin`';
    const modRoleText = cfg.modRole ? `<@&${cfg.modRole}>` : '`Hanya Moderator Discord`';
    const logChan = cfg.logModChannel ? `<#${cfg.logModChannel}>` : cfg.logChannel ? `<#${cfg.logChannel}>` : '`Belum Disetel`';
    const logAttemptsStatus = cfg.logRestrictedAttempts !== false ? '🟢 **Pencatatan Audit Aktif**' : '🔴 **Nonaktif**';

    const embed = new EmbedBuilder()
      .setColor('#DC2626')
      .setAuthor({ name: `🛡️ PUSAT KENDALI PROTEKSI & RESTRICTED GUARD • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('👑 Dashboard Eksekutif: Modul Restricted & Proteksi Akses')
      .setDescription(
        `Modul Restricted Guard mengamankan seluruh perintah administrasi, setup saluran, dan fungsi sensitif server.\n` +
        `Member yang tidak memiliki izin khusus akan otomatis diblokir dengan peringatan interaktif dan dicatat ke log audit.\n\n` +
        `### 🔐 Konfigurasi Hak Istimewa Staf:\n` +
        `• **Role Administrator Bot:** ${adminRoleText}\n` +
        `• **Role Moderator Bot:** ${modRoleText}\n` +
        `• **Audit Log Percobaan Tidak Sah:** ${logAttemptsStatus}\n` +
        `• **Saluran Audit Log Keamanan:** ${logChan}\n\n` +
        `### 🛡️ Fitur Proteksi Berlapis:\n` +
        `• **Zero-Trust Command Guard:** Validasi bitfield izin Discord & role hierarki secara real-time.\n` +
        `• **Interactive Access Modal:** Member dapat mengajukan permohonan akses jika membutuhkan izin kerja.\n` +
        `• **Audit Attempt Throttle:** Mencegah spam audit log saat terjadi percobaan brute command.`
      )
      .setFooter({ text: 'Mode Tampilan: ADMINISTRATOR • Restricted Guard Engine 2.0' })
      .setTimestamp();

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_modal_open|protect_config').setLabel('Konfigurasi Role & Log (Modal)').setStyle(ButtonStyle.Primary).setEmoji('⚙️'),
      new ButtonBuilder().setCustomId('nav_btn|protect_test_perms').setLabel('Audit Izin Akun Saya').setStyle(ButtonStyle.Secondary).setEmoji('🔍'),
      new ButtonBuilder().setCustomId('nav_btn|sec_audit_perms').setLabel('Audit Permissions Server').setStyle(ButtonStyle.Secondary).setEmoji('🛡️')
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_view_toggle|protect|member').setLabel('Lihat Mode Member').setStyle(ButtonStyle.Secondary).setEmoji('👥'),
      new ButtonBuilder().setCustomId('nav_btn|protect_refresh').setLabel('Segarkan Status').setStyle(ButtonStyle.Secondary).setEmoji('🔄')
    );

    return { embed, components: [row1, row2] };
  } else {
    // MEMBER VIEW
    const rolesList = member.roles.cache.filter(r => r.id !== guild.id).map(r => r.name).slice(0, 5).join(', ') || 'Belum memiliki role';
    const permissionTier = member.permissions.has(PermissionFlagsBits.Administrator)
      ? '👑 Administrator'
      : member.permissions.has(PermissionFlagsBits.ModerateMembers)
      ? '🔨 Moderator'
      : '🟢 Member Komunitas';

    const embed = new EmbedBuilder()
      .setColor('#2563EB')
      .setAuthor({ name: `🛡️ PANDUAN PROTEKSI & HAK AKSES • ${guild.name.toUpperCase()}`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('Status Hak Akses Akun & Proteksi Server')
      .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
      .setDescription(
        `Server ini menerapkan **Modul Restricted Guard** untuk menjaga keamanan data, peran, dan konfigurasi server.\n\n` +
        `### 👤 Status Profil & Hak Akses Anda:\n` +
        `• **Tingkat Izin:** \`${permissionTier}\`\n` +
        `• **Status Staf Server:** ${isStaff ? '⭐ **Terverifikasi Sebagai Staf**' : '👤 **Member Publik**'}\n` +
        `• **Daftar Peran Anda:** ${rolesList}\n\n` +
        `### 📌 Mengapa Beberapa Perintah Terkunci?\n` +
        `Perintah pengaturan (\`/setup\`, \`/security\`, dll) dan sanksi (\`/mod ban\`, \`/mod kick\`, dll) hanya dapat dijalankan oleh Staf atau Administrator server berwenang.\n\n` +
        `Jika Anda membutuhkan akses kerja (misal: panitia event, moderator magang, atau verifier), Anda dapat mengajukan permohonan akses resmi melalui tombol di bawah.`
      )
      .setFooter({ text: 'Mode Tampilan: MEMBER • Restricted Access Transparency' })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('nav_btn|protect_my_perms').setLabel('Cek Detail Izin Saya').setStyle(ButtonStyle.Primary).setEmoji('📋'),
      new ButtonBuilder().setCustomId('nav_modal_open|protect_request_access').setLabel('Ajukan Permohonan Akses (Modal)').setStyle(ButtonStyle.Success).setEmoji('✍️')
    );

    if (isStaff) {
      row.addComponents(new ButtonBuilder().setCustomId('nav_view_toggle|protect|admin').setLabel('Mode Staf').setStyle(ButtonStyle.Secondary).setEmoji('👑'));
    }

    return { embed, components: [row] };
  }
}

module.exports = {
  isStaffMember,
  buildVerifyNavigation,
  buildModNavigation,
  buildSecurityNavigation,
  buildSetupNavigation,
  buildInfoNavigation,
  buildEcoNavigation,
  buildLevelNavigation,
  buildGameNavigation,
  buildProtectNavigation,
};
