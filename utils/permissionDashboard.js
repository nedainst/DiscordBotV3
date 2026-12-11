const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  PermissionFlagsBits,
  PermissionsBitField,
} = require('discord.js');
const config = require('../config.json');
const { scanGuildPermissions } = require('./permissionScanner.js');
const { getSnapshots } = require('./permissionSnapshotManager.js');

// Kategori Lengkap Izin Discord dengan Keterangan Bahasa Indonesia yang Ramah & Jelas
const CATEGORIZED_PERMISSIONS = {
  admin: {
    name: 'Administratif & Server',
    emoji: '👑',
    color: '#F59E0B',
    description: 'Hak akses tingkat tinggi untuk mengelola integritas dan pengaturan server.',
    permissions: [
      { key: 'Administrator', bit: PermissionFlagsBits.Administrator, label: 'Administrator', emoji: '👑', desc: 'Akses penuh tanpa batas, lewati semua batasan channel' },
      { key: 'ManageGuild', bit: PermissionFlagsBits.ManageGuild, label: 'Kelola Server', emoji: '⚙️', desc: 'Mengubah nama, ikon, region, dan integrasi server' },
      { key: 'ManageRoles', bit: PermissionFlagsBits.ManageRoles, label: 'Kelola Roles', emoji: '🎭', desc: 'Membuat, mengubah, dan menghapus role di bawahnya' },
      { key: 'ManageChannels', bit: PermissionFlagsBits.ManageChannels, label: 'Kelola Saluran', emoji: '📁', desc: 'Membuat, mengedit, dan menghapus channel server' },
      { key: 'ViewAuditLog', bit: PermissionFlagsBits.ViewAuditLog, label: 'Lihat Audit Log', emoji: '📜', desc: 'Melihat riwayat jejak tindakan seluruh admin/mod' },
      { key: 'ManageWebhooks', bit: PermissionFlagsBits.ManageWebhooks, label: 'Kelola Webhook', emoji: '🔌', desc: 'Membuat dan mengonfigurasi webhook bot eksternal' },
      { key: 'ManageGuildExpressions', bit: PermissionFlagsBits.ManageGuildExpressions, label: 'Kelola Emoji & Stiker', emoji: '🎨', desc: 'Menambah, mengubah, dan menghapus emoji server' },
    ],
  },
  moderation: {
    name: 'Moderasi & Anggota',
    emoji: '🛡️',
    color: '#EF4444',
    description: 'Hak akses penertiban, pemberian sanksi, dan penjagaan ketertiban komunitas.',
    permissions: [
      { key: 'KickMembers', bit: PermissionFlagsBits.KickMembers, label: 'Kick Members', emoji: '👢', desc: 'Mengeluarkan anggota pelanggar aturan dari server' },
      { key: 'BanMembers', bit: PermissionFlagsBits.BanMembers, label: 'Ban Members', emoji: '🔨', desc: 'Memblokir anggota permanen & hapus pesan mereka' },
      { key: 'ModerateMembers', bit: PermissionFlagsBits.ModerateMembers, label: 'Timeout Members', emoji: '⏳', desc: 'Membatasi chat dan voice member sementara (1m - 1w)' },
      { key: 'ManageMessages', bit: PermissionFlagsBits.ManageMessages, label: 'Kelola Pesan', emoji: '🧹', desc: 'Menghapus pesan anggota lain dan pin pesan penting' },
      { key: 'ManageNicknames', bit: PermissionFlagsBits.ManageNicknames, label: 'Kelola Nickname', emoji: '✏️', desc: 'Mengubah nama panggilan anggota lain di server' },
      { key: 'ChangeNickname', bit: PermissionFlagsBits.ChangeNickname, label: 'Ubah Nickname Sendiri', emoji: '🏷️', desc: 'Mengubah nama panggilan akun sendiri' },
      { key: 'MuteMembers', bit: PermissionFlagsBits.MuteMembers, label: 'Mute Voice Member', emoji: '🔇', desc: 'Mematikan mikrofon member lain di saluran suara' },
      { key: 'DeafenMembers', bit: PermissionFlagsBits.DeafenMembers, label: 'Tuli Voice Member', emoji: '🎧', desc: 'Mematikan pendengaran member lain di saluran suara' },
      { key: 'MoveMembers', bit: PermissionFlagsBits.MoveMembers, label: 'Pindah Member Voice', emoji: '🔄', desc: 'Memindahkan member antar saluran suara' },
    ],
  },
  text: {
    name: 'Obrolan Chat & Teks',
    emoji: '💬',
    color: '#3B82F6',
    description: 'Hak akses pengiriman pesan teks, media, tautan, dan partisipasi thread.',
    permissions: [
      { key: 'ViewChannel', bit: PermissionFlagsBits.ViewChannel, label: 'Lihat Saluran', emoji: '👁️', desc: 'Melihat channel teks dan voice (izin paling dasar)' },
      { key: 'SendMessages', bit: PermissionFlagsBits.SendMessages, label: 'Kirim Pesan', emoji: '💬', desc: 'Mengirimkan pesan di saluran teks' },
      { key: 'SendMessagesInThreads', bit: PermissionFlagsBits.SendMessagesInThreads, label: 'Kirim di Thread', emoji: '🧵', desc: 'Mengirimkan pesan dalam utas diskusi (thread)' },
      { key: 'CreatePublicThreads', bit: PermissionFlagsBits.CreatePublicThreads, label: 'Buat Thread Publik', emoji: '➕', desc: 'Membuat utas baru yang dapat dilihat semua member' },
      { key: 'CreatePrivateThreads', bit: PermissionFlagsBits.CreatePrivateThreads, label: 'Buat Thread Privat', emoji: '🔒', desc: 'Membuat utas privat khusus yang diundang' },
      { key: 'EmbedLinks', bit: PermissionFlagsBits.EmbedLinks, label: 'Sematkan Tautan', emoji: '🔗', desc: 'Menampilkan embed preview link website di chat' },
      { key: 'AttachFiles', bit: PermissionFlagsBits.AttachFiles, label: 'Unggah Berkas/Media', emoji: '📎', desc: 'Mengirim foto, video, berkas dokumen ke chat' },
      { key: 'AddReactions', bit: PermissionFlagsBits.AddReactions, label: 'Tambah Reaksi Emoji', emoji: '👍', desc: 'Menambahkan reaksi baru ke pesan anggota lain' },
      { key: 'UseExternalEmojis', bit: PermissionFlagsBits.UseExternalEmojis, label: 'Gunakan Emoji Luar', emoji: '✨', desc: 'Menggunakan custom emoji dari server Discord lain' },
      { key: 'UseExternalStickers', bit: PermissionFlagsBits.UseExternalStickers, label: 'Gunakan Stiker Luar', emoji: '🏷️', desc: 'Menggunakan stiker animasi dari server lain' },
      { key: 'MentionEveryone', bit: PermissionFlagsBits.MentionEveryone, label: 'Mention @everyone', emoji: '📢', desc: 'Menandai seluruh server (@everyone & @here)' },
      { key: 'ReadMessageHistory', bit: PermissionFlagsBits.ReadMessageHistory, label: 'Baca Riwayat Pesan', emoji: '📖', desc: 'Melihat pesan-pesan lampau sebelum join channel' },
    ],
  },
  voice: {
    name: 'Saluran Suara & Voice',
    emoji: '🎙️',
    color: '#10B981',
    description: 'Hak akses bergabung, berbicara, streaming video, dan aktivitas saluran suara.',
    permissions: [
      { key: 'Connect', bit: PermissionFlagsBits.Connect, label: 'Masuk Saluran Suara', emoji: '🔊', desc: 'Bergabung ke voice channel atau stage channel' },
      { key: 'Speak', bit: PermissionFlagsBits.Speak, label: 'Bicara di Saluran', emoji: '🎙️', desc: 'Mengeluarkan suara lewat mikrofon di voice channel' },
      { key: 'Stream', bit: PermissionFlagsBits.Stream, label: 'Share Screen / Video', emoji: '📹', desc: 'Berbagi layar (screen share) atau aktifkan kamera' },
      { key: 'UseVAD', bit: PermissionFlagsBits.UseVAD, label: 'Aktivitas Suara Otomatis', emoji: '🗣️', desc: 'Bicara tanpa Push-to-Talk (Voice Activity Detection)' },
      { key: 'PrioritySpeaker', bit: PermissionFlagsBits.PrioritySpeaker, label: 'Pembicara Prioritas', emoji: '⭐', desc: 'Suara lebih jelas dengan menurunkan volume orang lain' },
      { key: 'RequestToSpeak', bit: PermissionFlagsBits.RequestToSpeak, label: 'Minta Izin Bicara', emoji: '✋', desc: 'Mengangkat tangan di saluran panggung (Stage Channel)' },
      { key: 'UseSoundboard', bit: PermissionFlagsBits.UseSoundboard, label: 'Gunakan Soundboard', emoji: '🎵', desc: 'Memutar efek suara soundboard saat voice chat' },
      { key: 'UseExternalSounds', bit: PermissionFlagsBits.UseExternalSounds, label: 'Suara Luar Server', emoji: '🎧', desc: 'Gunakan suara soundboard dari server lain' },
    ],
  },
};

// Preset Paket Izin Standar
const PERMISSION_PRESETS = {
  admin: [PermissionFlagsBits.Administrator],
  moderator: [
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.SendMessagesInThreads,
    PermissionFlagsBits.EmbedLinks,
    PermissionFlagsBits.AttachFiles,
    PermissionFlagsBits.AddReactions,
    PermissionFlagsBits.UseExternalEmojis,
    PermissionFlagsBits.Connect,
    PermissionFlagsBits.Speak,
    PermissionFlagsBits.Stream,
    PermissionFlagsBits.ViewAuditLog,
    PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.ModerateMembers,
    PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.ManageNicknames,
    PermissionFlagsBits.MuteMembers,
    PermissionFlagsBits.DeafenMembers,
    PermissionFlagsBits.MoveMembers,
    PermissionFlagsBits.ReadMessageHistory,
  ],
  member: [
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.SendMessagesInThreads,
    PermissionFlagsBits.EmbedLinks,
    PermissionFlagsBits.AttachFiles,
    PermissionFlagsBits.AddReactions,
    PermissionFlagsBits.UseExternalEmojis,
    PermissionFlagsBits.Connect,
    PermissionFlagsBits.Speak,
    PermissionFlagsBits.Stream,
    PermissionFlagsBits.UseVAD,
    PermissionFlagsBits.ReadMessageHistory,
  ],
  muted: [
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.ReadMessageHistory,
  ],
};

/**
 * Menghitung tingkat risiko hak akses role
 * @param {import('discord.js').Role} role
 */
function calculateRiskLevel(role) {
  if (
    role.permissions.has(PermissionFlagsBits.Administrator) ||
    role.permissions.has(PermissionFlagsBits.ManageGuild) ||
    role.permissions.has(PermissionFlagsBits.ManageRoles) ||
    role.permissions.has(PermissionFlagsBits.ManageChannels) ||
    role.permissions.has(PermissionFlagsBits.MentionEveryone)
  ) {
    return {
      badge: '🔴 TINGGI (Critical / Admin Access)',
      color: '#EF4444',
      summary: 'Role ini memegang izin administratif krusial yang dapat mengubah server atau membahayakan keamanan jika salah diberikan.',
    };
  }

  if (
    role.permissions.has(PermissionFlagsBits.KickMembers) ||
    role.permissions.has(PermissionFlagsBits.BanMembers) ||
    role.permissions.has(PermissionFlagsBits.ModerateMembers) ||
    role.permissions.has(PermissionFlagsBits.ManageMessages) ||
    role.permissions.has(PermissionFlagsBits.MuteMembers) ||
    role.permissions.has(PermissionFlagsBits.MoveMembers)
  ) {
    return {
      badge: '🟡 SEDANG (Moderation Authority)',
      color: '#F59E0B',
      summary: 'Role ini memiliki wewenang penertiban/sanksi anggota komunitas (Kick, Ban, Mute, atau Hapus Pesan).',
    };
  }

  return {
    badge: '🟢 AMAN (Standard Member Level)',
    color: '#10B981',
    summary: 'Role ini hanya memiliki hak akses komunikasi dan partisipasi standar anggota.',
  };
}

/**
 * Membangun Dashboard Checklist Izin Role Tingkat Lanjut & Audit Keamanan
 * 
 * @param {string} guildId
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').Role} [role=null]
 * @param {string} [currentTab='overview']
 * @param {boolean} [isCopyMode=false]
 */
function buildPermissionDashboard(guildId, guild, role = null, currentTab = 'overview', isCopyMode = false) {
  const components = [];

  // ==========================================
  // TAB 1: AUDIT KEAMANAN SERVER (Bisa diakses tanpa pilih role)
  // ==========================================
  if (currentTab === 'audit') {
    const auditData = scanGuildPermissions(guild);

    const embed = new EmbedBuilder()
      .setColor(auditData.color)
      .setTitle(`🛡️ Audit Keamanan & Pemindaian Izin: ${guild.name}`)
      .setDescription(
        `Hasil analisis menyeluruh postur keamanan izin Discord server Anda.\n\n` +
        `• **Skor Keamanan Server:** **${auditData.score}/100** (Grade: **${auditData.grade}**)\n` +
        `• **Status Risiko:** ${auditData.riskLevel}\n` +
        `• **Total Role Terdaftar:** ${auditData.totalRoles} role\n` +
        `• **Role Administrator:** ${auditData.adminRoles.length} role\n\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
      )
      .setFooter({ text: `${guild.name} • Security Audit Scanner`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    if (auditData.findings.length > 0) {
      const findingLines = auditData.findings.map((f, i) => {
        return `**${i + 1}. ${f.title}**\n└ ${f.desc}`;
      });
      embed.addFields({
        name: `🔍 Temuan Celah Keamanan (${auditData.findings.length})`,
        value: findingLines.slice(0, 8).join('\n\n') + (findingLines.length > 8 ? `\n\n*...dan ${findingLines.length - 8} temuan lainnya*` : ''),
        inline: false,
      });
    } else {
      embed.addFields({
        name: '✅ Konfigurasi Server Luar Biasa!',
        value: 'Tidak ditemukan celah izin berbahaya pada role @everyone atau hak akses kritis lainnya.',
        inline: false,
      });
    }

    // Tombol Tindakan Cepat Audit
    const auditActionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('btn_perm_audit_autofix')
        .setLabel('Karantina & Amankan @everyone')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('⚡')
        .setDisabled(!auditData.canAutoFix),
      new ButtonBuilder()
        .setCustomId('btn_perm_audit_rescan')
        .setLabel('Pindai Ulang Audit')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('🔄'),
      new ButtonBuilder()
        .setCustomId(`btn_perm_tab|${role ? role.id : 'none'}|snapshot`)
        .setLabel('Menu Snapshot')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('💾'),
      new ButtonBuilder()
        .setCustomId(`btn_perm_tab|${role ? role.id : 'none'}|overview`)
        .setLabel('Kembali')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('↩️')
    );
    components.push(auditActionRow);

    const roleSelectRow = new ActionRowBuilder().addComponents(
      new RoleSelectMenuBuilder()
        .setCustomId('perm_role_select')
        .setPlaceholder('🎭 Pilih Role untuk Dikelola...')
    );
    components.push(roleSelectRow);

    return { embed, components };
  }

  // ==========================================
  // TAB 2: PUSAT SNAPSHOT & CADANGAN (Bisa diakses tanpa pilih role)
  // ==========================================
  if (currentTab === 'snapshot') {
    const snapshots = getSnapshots(guildId);

    const embed = new EmbedBuilder()
      .setColor('#8B5CF6')
      .setTitle(`💾 Pusat Snapshot & Cadangan Izin: ${guild.name}`)
      .setDescription(
        `Fitur **Disaster Recovery & Anti-Nuke** untuk menyimpan salinan lengkap konfigurasi seluruh role server.\n` +
        `Jika terjadi kesalahan konfigurasi atau sabotase izin, Anda dapat memulihkan seluruh hak akses role dalam 1 klik.\n\n` +
        `• **Total Snapshot Tersimpan:** **${snapshots.length} / 10 Cadangan**\n\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━`
      )
      .setFooter({ text: `${guild.name} • Snapshot & Rollback Center`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    if (snapshots.length > 0) {
      const snapLines = snapshots.map((s, idx) => {
        const timeStr = `<t:${Math.floor(new Date(s.createdAt).getTime() / 1000)}:R>`;
        return `**${idx + 1}. \`${s.id}\`** (${timeStr})\n└ Pembuat: **${s.creatorTag}** | Role Dicadangkan: **${s.totalRoles}**\n└ Catatan: *${s.note}*`;
      });
      embed.addFields({
        name: '📜 Riwayat Snapshot Tersedia',
        value: snapLines.slice(0, 5).join('\n\n'),
        inline: false,
      });

      // Dropdown untuk memilih restore snapshot
      const snapshotOptions = snapshots.slice(0, 10).map((s) =>
        new StringSelectMenuOptionBuilder()
          .setLabel(`Snapshot: ${s.note.substring(0, 30)}`)
          .setValue(s.id)
          .setDescription(`ID: ${s.id} | Dibuat: ${new Date(s.createdAt).toLocaleDateString()}`)
          .setEmoji('💾')
      );

      const restoreSelectRow = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('perm_snapshot_select')
          .setPlaceholder('🔄 Pilih Snapshot yang Ingin Dipulihkan (Restore)...')
          .addOptions(snapshotOptions)
      );
      components.push(restoreSelectRow);
    } else {
      embed.addFields({
        name: '📂 Belum Ada Snapshot',
        value: 'Klik tombol **💾 Buat Snapshot Sekarang** di bawah untuk membuat titik pemulihan (restore point) pertama server Anda.',
        inline: false,
      });
    }

    const snapshotBtnRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('btn_perm_snapshot_create')
        .setLabel('Buat Snapshot Sekarang')
        .setStyle(ButtonStyle.Success)
        .setEmoji('💾'),
      new ButtonBuilder()
        .setCustomId(`btn_perm_tab|${role ? role.id : 'none'}|audit`)
        .setLabel('Audit Keamanan')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('🛡️'),
      new ButtonBuilder()
        .setCustomId(`btn_perm_tab|${role ? role.id : 'none'}|overview`)
        .setLabel('Kembali')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('↩️')
    );
    components.push(snapshotBtnRow);

    return { embed, components };
  }

  // ==========================================
  // JIKA BELUM ADA ROLE YANG DIPILIH
  // ==========================================
  if (!role) {
    const embed = new EmbedBuilder()
      .setColor(config.colors.primary)
      .setTitle('🔑 Pusat Pengaturan Izin & Hak Akses Role (Modern Permissions Hub)')
      .setDescription(
        `Selamat datang di **Sistem Manajemen Izin & Keamanan Role** untuk **${guild.name}**!\n\n` +
        `Fitur ini memungkinkan Anda mengatur seluruh hak akses Discord (**Permissions**) setiap role menggunakan sistem **Checklist Kotak Centang Real-Time**, memindai celah keamanan server, dan membuat titik cadangan (**Snapshot**).\n\n` +
        `👉 **Mulai Sekarang:** Silakan pilih salah satu role dari menu drop-down di bawah:`
      )
      .addFields(
        {
          name: '✨ Fitur Keamanan & Manajemen Mutakhir',
          value:
            `• **☑️ Sistem Checklist Real-Time:** Centang / lepas centang izin secara live.\n` +
            `• **🛡️ Pemindai Celah Keamanan (Audit):** Deteksi instan izin berbahaya pada @everyone dan celah hierarki.\n` +
            `• **💾 Snapshot & Rollback:** Simpan titik pemulihan dan pulihkan izin role dalam 1-klik jika terjadi sabotase.\n` +
            `• **⚡ Aksi Massal Kategori:** Tombol *Centang Semua*, *Lepas Semua*, dan *Balikkan Pilihan*.\n` +
            `• **📑 Salin Izin Antar-Role:** Duplikasi konfigurasi hak akses dari role lain seketika.`,
          inline: false,
        }
      )
      .setFooter({ text: `${guild.name} • Pilih role untuk mulai mengonfigurasi` })
      .setTimestamp();

    const roleSelectRow = new ActionRowBuilder().addComponents(
      new RoleSelectMenuBuilder()
        .setCustomId('perm_role_select')
        .setPlaceholder('🎭 Pilih Role yang Ingin Dikelola...')
    );
    components.push(roleSelectRow);

    const navRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('btn_perm_tab|none|audit')
        .setLabel('Audit Keamanan Server')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🛡️'),
      new ButtonBuilder()
        .setCustomId('btn_perm_tab|none|snapshot')
        .setLabel('Cadangan & Snapshot')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('💾'),
      new ButtonBuilder()
        .setCustomId('btn_perm_back_main')
        .setLabel('Beranda Setup')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🏠')
    );
    components.push(navRow);

    return { embed, components };
  }

  // ==========================================
  // MODE SALIN IZIN DARI ROLE LAIN
  // ==========================================
  if (isCopyMode) {
    const embed = new EmbedBuilder()
      .setColor('#3B82F6')
      .setTitle(`📑 Salin Izin ke Role: ${role.name}`)
      .setDescription(
        `Anda sedang dalam mode **Kloning / Salin Hak Akses**.\n\n` +
        `Seluruh izin Discord dari role sumber yang Anda pilih di bawah ini akan disalin dan diterapkan ke role **${role.name}** (<@&${role.id}>).\n\n` +
        `👉 **Pilih Role Sumber:**`
      )
      .setFooter({ text: 'Pilih role sumber untuk menyalin, atau klik Batal untuk kembali' })
      .setTimestamp();

    const copySelectRow = new ActionRowBuilder().addComponents(
      new RoleSelectMenuBuilder()
        .setCustomId(`perm_copy_source|${role.id}`)
        .setPlaceholder('📑 Pilih Role Sumber yang Ingin Disalin...')
    );

    const cancelRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`btn_perm_tab|${role.id}|overview`)
        .setLabel('Batal & Kembali ke Panel')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('❌')
    );

    components.push(copySelectRow, cancelRow);
    return { embed, components };
  }

  // ==========================================
  // VALIDASI HIERARKI & STATUS ROLE
  // ==========================================
  const botMember = guild.members.me;
  const isHigherThanBot = botMember && botMember.roles.highest.position <= role.position && role.id !== guild.id;
  const isManaged = role.managed;
  const isEveryone = role.id === guild.id;
  const isDisabled = isHigherThanBot || isManaged;
  const risk = calculateRiskLevel(role);

  // Navigasi Baris 1: Tab Kategori Izin
  const tabRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`btn_perm_tab|${role.id}|overview`)
      .setLabel('Ringkasan')
      .setStyle(currentTab === 'overview' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('📋'),
    new ButtonBuilder()
      .setCustomId(`btn_perm_tab|${role.id}|admin`)
      .setLabel('Admin & Server')
      .setStyle(currentTab === 'admin' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('👑'),
    new ButtonBuilder()
      .setCustomId(`btn_perm_tab|${role.id}|moderation`)
      .setLabel('Moderasi')
      .setStyle(currentTab === 'moderation' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🛡️'),
    new ButtonBuilder()
      .setCustomId(`btn_perm_tab|${role.id}|text`)
      .setLabel('Chat & Teks')
      .setStyle(currentTab === 'text' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('💬'),
    new ButtonBuilder()
      .setCustomId(`btn_perm_tab|${role.id}|voice`)
      .setLabel('Voice Chat')
      .setStyle(currentTab === 'voice' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🎙️')
  );
  components.push(tabRow);

  const embed = new EmbedBuilder()
    .setColor(role.hexColor && role.hexColor !== '#000000' ? role.hexColor : config.colors.primary)
    .setTimestamp();

  // ==========================================
  // DETAIL TAB KATEGORI (admin / moderation / text / voice)
  // ==========================================
  if (currentTab !== 'overview' && CATEGORIZED_PERMISSIONS[currentTab]) {
    const cat = CATEGORIZED_PERMISSIONS[currentTab];
    const catPerms = cat.permissions;

    const activeCount = catPerms.filter((p) => role.permissions.has(p.bit)).length;

    const checklistLines = catPerms.map((p) => {
      const isGranted = role.permissions.has(p.bit);
      const icon = isGranted ? '`[✅]`' : '`[❌]`';
      return `${icon} **${p.label}** ${p.emoji}\n└ *${p.desc}*`;
    });

    embed
      .setTitle(`🔑 Checklist Izin: ${role.name}`)
      .setDescription(
        `Mengelola **Kategori: ${cat.emoji} ${cat.name}** untuk role <@&${role.id}>.\n` +
        `• **Status Kategori:** **${activeCount} dari ${catPerms.length} Izin Aktif**\n` +
        `• **Tingkat Risiko Role:** ${risk.badge}\n` +
        (isHigherThanBot ? `\n🚫 **PERINGATAN HIERARKI:** Posisi role bot tidak cukup tinggi untuk mengubah role ini. Naikkan role bot di atas role ini di Server Settings -> Roles.` : '') +
        (isManaged ? `\n🔒 **PERINGATAN INTEGRASI:** Role ini dikelola oleh integrasi eksternal dan tidak dapat diubah.` : '') +
        (isEveryone ? `\n⚠️ **CATATAN @EVERYONE:** Role ini berlaku untuk semua member. Berhati-hatilah saat memberikan hak akses.` : '') +
        `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
        `### 📋 Daftar Status Izin Kategori Ini:\n` +
        checklistLines.join('\n\n')
      )
      .setFooter({
        text: `${guild.name} • Gunakan dropdown checklist di bawah untuk centang/lepas izin`,
        iconURL: guild.iconURL({ dynamic: true }) || undefined,
      });

    // Select Menu Checklist
    const selectOptions = catPerms.map((p) => {
      const opt = new StringSelectMenuOptionBuilder()
        .setLabel(p.label)
        .setValue(p.key)
        .setDescription(p.desc.substring(0, 50))
        .setEmoji(p.emoji)
        .setDefault(role.permissions.has(p.bit));

      // Jika role adalah @everyone dan izin Administrator, tampilkan peringatan
      if (isEveryone && p.key === 'Administrator') {
        opt.setDescription('Discord melarang Administrator pada @everyone');
      }
      return opt;
    });

    const checklistSelectRow = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`perm_checklist_select|${role.id}|${currentTab}`)
        .setPlaceholder(`☑️ Checklist [${cat.name}]: Centang/Lepas Izin...`)
        .setMinValues(0)
        .setMaxValues(catPerms.length)
        .setDisabled(isDisabled)
        .addOptions(selectOptions)
    );
    components.push(checklistSelectRow);

    // Batch Actions (Centang Semua, Lepas Semua, Balikkan Centang)
    const batchRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`btn_perm_check_all|${role.id}|${currentTab}`)
        .setLabel('Centang Semua')
        .setStyle(ButtonStyle.Success)
        .setEmoji('✅')
        .setDisabled(isDisabled || (isEveryone && currentTab === 'admin')),
      new ButtonBuilder()
        .setCustomId(`btn_perm_uncheck_all|${role.id}|${currentTab}`)
        .setLabel('Lepas Semua')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('❌')
        .setDisabled(isDisabled),
      new ButtonBuilder()
        .setCustomId(`btn_perm_invert|${role.id}|${currentTab}`)
        .setLabel('Balikkan Centang')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('🔄')
        .setDisabled(isDisabled || (isEveryone && currentTab === 'admin'))
    );
    components.push(batchRow);

    // Quick Tools
    const quickToolsRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`btn_perm_open_copy|${role.id}`)
        .setLabel('Salin Role Lain')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('📑')
        .setDisabled(isDisabled || isEveryone),
      new ButtonBuilder()
        .setCustomId(`btn_perm_clear|${role.id}`)
        .setLabel('Reset (0 Izin)')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🗑️')
        .setDisabled(isDisabled),
      new ButtonBuilder()
        .setCustomId(`btn_perm_tab|${role.id}|audit`)
        .setLabel('Audit Keamanan')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🛡️')
    );
    components.push(quickToolsRow);
  } else {
    // ==========================================
    // TAB RINGKASAN & OVERVIEW
    // ==========================================
    const adminActive = CATEGORIZED_PERMISSIONS.admin.permissions.filter((p) => role.permissions.has(p.bit)).length;
    const modActive = CATEGORIZED_PERMISSIONS.moderation.permissions.filter((p) => role.permissions.has(p.bit)).length;
    const textActive = CATEGORIZED_PERMISSIONS.text.permissions.filter((p) => role.permissions.has(p.bit)).length;
    const voiceActive = CATEGORIZED_PERMISSIONS.voice.permissions.filter((p) => role.permissions.has(p.bit)).length;
    const totalPossible =
      CATEGORIZED_PERMISSIONS.admin.permissions.length +
      CATEGORIZED_PERMISSIONS.moderation.permissions.length +
      CATEGORIZED_PERMISSIONS.text.permissions.length +
      CATEGORIZED_PERMISSIONS.voice.permissions.length;
    const totalActive = adminActive + modActive + textActive + voiceActive;

    embed
      .setTitle(`📋 Ringkasan Izin Role: ${role.name}`)
      .setDescription(
        `Pusat kendali dan ringkasan hak akses Discord untuk role <@&${role.id}> (\`${role.id}\`).\n\n` +
        `• **Hierarki Role:** Posisi #${role.position} (dari ${guild.roles.cache.size} role)\n` +
        `• **Anggota:** ${isEveryone ? guild.memberCount : role.members.size} anggota memiliki role ini\n` +
        `• **Warna:** \`${role.hexColor}\`\n` +
        `• **Tingkat Risiko:** ${risk.badge}\n` +
        `└ *${risk.summary}*\n` +
        (isHigherThanBot ? `\n🚫 **PERINGATAN HIERARKI:** Posisi role bot tidak cukup tinggi untuk mengubah role ini. Naikkan posisi role bot di atas role ini di Server Settings -> Roles.` : '') +
        (isManaged ? `\n🔒 **PERINGATAN INTEGRASI:** Role ini dikelola oleh integrasi eksternal/bot dan tidak dapat diubah.` : '') +
        (isEveryone ? `\n⚠️ **ROLE @EVERYONE:** Hak akses di sini otomatis diwariskan ke seluruh member tanpa terkecuali!` : '')
      )
      .addFields(
        {
          name: '👑 Izin Administratif',
          value: `**${adminActive} / ${CATEGORIZED_PERMISSIONS.admin.permissions.length} Aktif**\n*(Klik tab Admin di atas)*`,
          inline: true,
        },
        {
          name: '🛡️ Izin Moderasi',
          value: `**${modActive} / ${CATEGORIZED_PERMISSIONS.moderation.permissions.length} Aktif**\n*(Klik tab Moderasi di atas)*`,
          inline: true,
        },
        {
          name: '💬 Izin Chat & Teks',
          value: `**${textActive} / ${CATEGORIZED_PERMISSIONS.text.permissions.length} Aktif**\n*(Klik tab Chat & Teks di atas)*`,
          inline: true,
        },
        {
          name: '🎙️ Izin Saluran Voice',
          value: `**${voiceActive} / ${CATEGORIZED_PERMISSIONS.voice.permissions.length} Aktif**\n*(Klik tab Voice Chat di atas)*`,
          inline: true,
        },
        {
          name: '📊 Akumulasi Seluruh Izin',
          value: `Role ini mengaktifkan **${totalActive} dari ${totalPossible} total izin Discord** yang tersedia.`,
          inline: false,
        }
      )
      .setFooter({
        text: `${guild.name} • Pilih tab di atas atau gunakan preset di bawah`,
        iconURL: guild.iconURL({ dynamic: true }) || undefined,
      });

    // Preset 1-Klik
    const presetRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`btn_perm_preset_admin|${role.id}`)
        .setLabel('Preset Admin')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('👑')
        .setDisabled(isDisabled || isEveryone),
      new ButtonBuilder()
        .setCustomId(`btn_perm_preset_mod|${role.id}`)
        .setLabel('Preset Mod')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('🛡️')
        .setDisabled(isDisabled || isEveryone),
      new ButtonBuilder()
        .setCustomId(`btn_perm_preset_member|${role.id}`)
        .setLabel('Preset Member')
        .setStyle(ButtonStyle.Success)
        .setEmoji('👥')
        .setDisabled(isDisabled),
      new ButtonBuilder()
        .setCustomId(`btn_perm_preset_muted|${role.id}`)
        .setLabel('Preset Muted')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🔇')
        .setDisabled(isDisabled)
    );
    components.push(presetRow);

    // Alat Salin, Reset, Audit, Snapshot
    const overviewActionsRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`btn_perm_open_copy|${role.id}`)
        .setLabel('Salin Role Lain')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('📑')
        .setDisabled(isDisabled || isEveryone),
      new ButtonBuilder()
        .setCustomId(`btn_perm_clear|${role.id}`)
        .setLabel('Hapus Semua Izin')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🗑️')
        .setDisabled(isDisabled),
      new ButtonBuilder()
        .setCustomId(`btn_perm_tab|${role.id}|audit`)
        .setLabel('Audit Keamanan')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🛡️'),
      new ButtonBuilder()
        .setCustomId(`btn_perm_tab|${role.id}|snapshot`)
        .setLabel('Cadangan & Snapshot')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('💾')
    );
    components.push(overviewActionsRow);
  }

  // Row Terakhir: Ganti Role Kapan Saja
  const switchRoleRow = new ActionRowBuilder().addComponents(
    new RoleSelectMenuBuilder()
      .setCustomId('perm_role_select')
      .setPlaceholder('🎭 Ganti Role yang Sedang Dikelola...')
  );
  components.push(switchRoleRow);

  return { embed, components };
}

module.exports = {
  buildPermissionDashboard,
  CATEGORIZED_PERMISSIONS,
  PERMISSION_PRESETS,
  calculateRiskLevel,
};
