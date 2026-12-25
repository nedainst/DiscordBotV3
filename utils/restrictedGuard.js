const {
  PermissionFlagsBits,
  PermissionsBitField,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const BotEmbed = require('./embedBuilder.js');
const config = require('../config.json');

// Pemetaan Izin Discord ke Label & Emoji Bahasa Indonesia yang Ramah Pengguna
const PERMISSION_METADATA = {
  [PermissionFlagsBits.Administrator.toString()]: { label: 'Administrator (Akses Penuh)', emoji: '👑', level: 'CRITICAL' },
  [PermissionFlagsBits.ManageGuild.toString()]: { label: 'Kelola Server (Manage Server)', emoji: '⚙️', level: 'HIGH' },
  [PermissionFlagsBits.ManageRoles.toString()]: { label: 'Kelola Peran (Manage Roles)', emoji: '🎭', level: 'HIGH' },
  [PermissionFlagsBits.ManageChannels.toString()]: { label: 'Kelola Saluran (Manage Channels)', emoji: '📁', level: 'HIGH' },
  [PermissionFlagsBits.BanMembers.toString()]: { label: 'Blokir Anggota (Ban Members)', emoji: '🔨', level: 'HIGH' },
  [PermissionFlagsBits.KickMembers.toString()]: { label: 'Keluarkan Anggota (Kick Members)', emoji: '👢', level: 'MEDIUM' },
  [PermissionFlagsBits.ModerateMembers.toString()]: { label: 'Batasi Anggota (Timeout/Mute)', emoji: '⏳', level: 'MEDIUM' },
  [PermissionFlagsBits.ManageMessages.toString()]: { label: 'Kelola Pesan (Manage Messages)', emoji: '🧹', level: 'MEDIUM' },
  [PermissionFlagsBits.ManageWebhooks.toString()]: { label: 'Kelola Webhook', emoji: '🔌', level: 'HIGH' },
  [PermissionFlagsBits.MentionEveryone.toString()]: { label: 'Mention @everyone / @here', emoji: '📢', level: 'MEDIUM' },
  [PermissionFlagsBits.ViewAuditLog.toString()]: { label: 'Lihat Catatan Audit', emoji: '📜', level: 'LOW' },
};

// Set Perintah Khusus Admin/Moderator yang Wajib Diproteksi Ketat
const ADMIN_COMMAND_SET = new Set([
  'setup', 'security', 'verify', 'antinuke', 'setup-verify', 'setup-logs', 'setup-security', 'setup-welcome',
  'setup-leave', 'setup-ticket', 'setup-voice', 'setup-stats', 'setup-reactionrole',
  'setup-report', 'setup-permissions', 'setup-games', 'setup-level', 'setup-restricted',
  'setup-suggestion', 'verify-settings', 'backup', 'restart', 'lockdown', 'unlock',
  'manage-channel', 'manage-category', 'level-admin', 'quest-admin', 'role',
  'eco-admin', 'protect', 'quick-setup'
]);

const MOD_COMMAND_SET = new Set([
  'mod', 'ban', 'unban', 'kick', 'timeout', 'untimeout', 'warn', 'clear', 'slowmode',
  'judge', 'reports', 'suggestions', 'giveaway', 'announcement', 'reactionrole',
  'timeoutUserMenu', 'warnUserMenu', 'verify-analytics'
]);

// Prefiks Interaksi Komponen KHUSUS ADMIN (Owner, Administrator, atau Admin Role)
const ADMIN_ONLY_COMPONENT_PREFIXES = [
  'sec_', 'perm_', 'setup_', 'v_cfg_', 'v_reset', 'v_test', 'v_preview',
  'rr_setup_', 'antinuke_', 'qsetup_', 'chatdrop_', 'confess_setup_', 'log_',
  'btn_level_', 'level_setup_', 'level_sel_', 'level_msg_modal', 'confess_modal_cooldown',
];

// Prefiks Interaksi Komponen STAF/MODERATOR (Admin + Mod Role / Staff Roles)
const MOD_COMPONENT_PREFIXES = [
  'tc_admin_', 'rep_admin_', 'sug_admin_', 'lvl_admin_', 'confess_mod_',
  'mod_panel_', 'mod_act_', 'mod_modal_',
];

// Subcommand terbatas di dalam perintah publik (contoh: /ticket panel/config/cleanup)
const RESTRICTED_SUBCOMMANDS = {
  ticket: {
    admin: new Set(['panel', 'config', 'cleanup']),
    mod: new Set(['claim', 'unclaim', 'reopen', 'stats', 'transcript']),
  },
};

// Cache Debounce Log Percobaan Tidak Sah (Anti-Spam Audit Log)
const attemptLogCooldown = new Map();

/**
 * Mengonversi bitfield izin menjadi daftar label yang mudah dibaca
 * @param {bigint|string} bitfield
 * @returns {Array<{ label: string, emoji: string, level: string }>}
 */
function resolveReadablePermissions(bitfield) {
  if (!bitfield) return [];
  const bits = new PermissionsBitField(bitfield);
  const result = [];

  for (const [bitStr, meta] of Object.entries(PERMISSION_METADATA)) {
    if (bits.has(BigInt(bitStr))) {
      result.push(meta);
    }
  }

  if (result.length === 0) {
    result.push({ label: 'Administrator / Staff Server', emoji: '🛡️', level: 'HIGH' });
  }

  return result;
}

/**
 * Validasi otorisasi eksekusi perintah Discord (Guard Check)
 * 
 * @param {import('discord.js').Interaction} interaction
 * @param {object} command
 * @returns {{ allowed: boolean, reason?: string, embed?: EmbedBuilder, components?: ActionRowBuilder[] }}
 */
function checkCommandRestriction(interaction, command) {
  const guild = interaction.guild;
  const commandName = command?.data?.name || interaction.commandName;

  if (!guild) {
    // Blokir seluruh perintah Admin/Mod jika dijalankan di DM
    if (ADMIN_COMMAND_SET.has(commandName) || MOD_COMMAND_SET.has(commandName)) {
      return {
        allowed: false,
        reason: 'Guild Only Command',
        embed: BotEmbed.error('Khusus Server', `Perintah \`/${commandName}\` hanya dapat digunakan di dalam server Discord.`),
        components: [],
      };
    }
    return { allowed: true };
  }

  const member = interaction.member;
  if (!member) {
    return {
      allowed: false,
      reason: 'Member data unavailable',
      embed: BotEmbed.error('Akses Ditolak', 'Data akun member Anda tidak dapat diverifikasi oleh server.'),
      components: [],
    };
  }

  // 1. Pemilik Server (Guild Owner) memiliki akses mutlak tanpa batas
  if (guild.ownerId === interaction.user.id) {
    return { allowed: true };
  }

  // 2. Member dengan Izin Hak Akses Administrator Discord
  if (member.permissions.has(PermissionFlagsBits.Administrator)) {
    return { allowed: true };
  }

  const subcommand = interaction.options?.getSubcommand?.(false) || null;
  const subRules = RESTRICTED_SUBCOMMANDS[commandName];
  const isRestrictedSubAdmin = Boolean(subcommand && subRules?.admin?.has(subcommand));
  const isRestrictedSubMod = Boolean(subcommand && subRules?.mod?.has(subcommand));

  const rawPerms = command?.data?.default_member_permissions;
  const isAdminCmd = ADMIN_COMMAND_SET.has(commandName) || isRestrictedSubAdmin;
  const isModCmd = MOD_COMMAND_SET.has(commandName) || isRestrictedSubMod;

  // Jika bukan perintah admin/mod dan tidak membutuhkan default permissions khusus, izinkan
  if (!rawPerms && !isAdminCmd && !isModCmd) {
    return { allowed: true };
  }

  const serverConfig = getServerConfig(guild.id);

  // 3. Pengecekan Custom Admin Role dari Server Config
  if (serverConfig.adminRole && member.roles.cache.has(serverConfig.adminRole)) {
    return { allowed: true }; // Admin Role memiliki hak akses ke seluruh perintah bot
  }

  // 4. Pengecekan Custom Moderator Role / Staff Roles untuk Perintah Moderasi
  const hasModRole = serverConfig.modRole && member.roles.cache.has(serverConfig.modRole);
  const hasStaffRole = Array.isArray(serverConfig.staffRoles) && serverConfig.staffRoles.some((rId) => member.roles.cache.has(rId));

  if (isModCmd && (hasModRole || hasStaffRole)) {
    return { allowed: true };
  }

  // 5. Pengecekan Izin Spesifik Discord (Bitfield)
  let requiredPermissions = [];
  if (rawPerms) {
    const requiredBits = new PermissionsBitField(BigInt(rawPerms));
    requiredPermissions = resolveReadablePermissions(requiredBits.bitfield);

    // Jika member memiliki seluruh izin spesifik yang diminta perintah
    if (member.permissions.has(requiredBits)) {
      return { allowed: true };
    }
  } else if (isAdminCmd) {
    requiredPermissions = [PERMISSION_METADATA[PermissionFlagsBits.Administrator.toString()] || { label: 'Administrator Server', emoji: '👑' }];
  } else if (isModCmd) {
    requiredPermissions = [
      PERMISSION_METADATA[PermissionFlagsBits.ModerateMembers.toString()] || { label: 'Moderator Server', emoji: '🔨' }
    ];
  }

  // === AKSES DITOLAK (RESTRICTED ACCESS) ===
  const restrictedEmbed = buildRestrictedEmbed(interaction, commandName, requiredPermissions, serverConfig);
  const restrictedComponents = buildRestrictedComponents(commandName, serverConfig);

  // Catat Percobaan Akses Tidak Sah ke Log Audit Keamanan
  if (serverConfig.logRestrictedAttempts !== false) {
    logUnauthorizedAttempt(interaction, commandName, requiredPermissions, serverConfig);
  }

  return {
    allowed: false,
    reason: 'Insufficient Permissions',
    embed: restrictedEmbed,
    components: restrictedComponents,
  };
}

/**
 * Pengecekan hak akses untuk interaksi Komponen Admin (Tombol / Select Menu)
 * 
 * @param {import('discord.js').Interaction} interaction
 * @returns {{ allowed: boolean, embed?: EmbedBuilder, components?: ActionRowBuilder[] }}
 */
function checkComponentRestriction(interaction) {
  const guild = interaction.guild;
  if (!guild) return { allowed: true };

  const member = interaction.member;
  if (!member) return { allowed: true };

  // Bypass untuk Owner dan Administrator
  if (guild.ownerId === interaction.user.id || member.permissions.has(PermissionFlagsBits.Administrator)) {
    return { allowed: true };
  }

  const customId = interaction.customId || '';
  const isAdminOnlyComp = ADMIN_ONLY_COMPONENT_PREFIXES.some((prefix) => customId.startsWith(prefix));
  const isModComp = MOD_COMPONENT_PREFIXES.some((prefix) => customId.startsWith(prefix));

  if (!isAdminOnlyComp && !isModComp) {
    return { allowed: true };
  }

  const serverConfig = getServerConfig(guild.id);
  const hasAdminRole = serverConfig.adminRole && member.roles.cache.has(serverConfig.adminRole);
  if (hasAdminRole) {
    return { allowed: true };
  }

  // Komponen khusus Admin (Setup/Security/Logs/Menfess/ChatDrop): HANYA Owner, Administrator, atau Admin Role
  if (isAdminOnlyComp) {
    const requiredPermissions = [
      { label: 'Administrator Server', emoji: '👑', level: 'CRITICAL' },
      { label: 'Role Admin Resmi Server', emoji: '🛡️', level: 'HIGH' },
    ];
    return {
      allowed: false,
      embed: buildRestrictedEmbed(interaction, `Panel Admin (${customId.split('|')[0]})`, requiredPermissions, serverConfig),
      components: buildRestrictedComponents(customId.split('|')[0], serverConfig),
    };
  }

  // Komponen Staf/Mod: izinkan Mod Role, Staff Roles, atau izin ModerateMembers/ManageGuild
  const hasModRole = serverConfig.modRole && member.roles.cache.has(serverConfig.modRole);
  const hasStaffRole = Array.isArray(serverConfig.staffRoles) && serverConfig.staffRoles.some((rId) => member.roles.cache.has(rId));
  const hasModPerms = member.permissions.has(PermissionFlagsBits.ModerateMembers) || member.permissions.has(PermissionFlagsBits.ManageGuild);

  if (hasModRole || hasStaffRole || hasModPerms) {
    return { allowed: true };
  }

  const requiredPermissions = [
    { label: 'Moderator / Kelola Server', emoji: '🔨', level: 'HIGH' },
    { label: 'Role Staf / Moderator Resmi', emoji: '🛡️', level: 'HIGH' },
  ];

  return {
    allowed: false,
    embed: buildRestrictedEmbed(interaction, `Kontrol Staf (${customId.split('|')[0]})`, requiredPermissions, serverConfig),
    components: buildRestrictedComponents(customId.split('|')[0], serverConfig),
  };
}

/**
 * Membangun tampilan Discord Embed Restricted Access yang modern, aman, dan informatif
 */
function buildRestrictedEmbed(interaction, featureName, requiredPerms = [], serverConfig = {}) {
  const guild = interaction.guild;
  const user = interaction.user;

  const permsList = requiredPerms.length > 0
    ? requiredPerms.map((p) => `• ${p.emoji || '🔒'} **${p.label}**`).join('\n')
    : '• 👑 **Administrator Server**';

  const adminRoleMention = serverConfig.adminRole ? `<@&${serverConfig.adminRole}>` : '`Belum diatur`';
  const modRoleMention = serverConfig.modRole ? `<@&${serverConfig.modRole}>` : '`Belum diatur`';

  const embed = new EmbedBuilder()
    .setColor('#EF4444') // Crimson Red
    .setTitle('⛔ Akses Ditolak • Perintah Terbatas (Restricted Access)')
    .setDescription(
      `Halo ${user}, maaf perintah atau fitur **\`/${featureName}\`** ini berstatus **Terbatas (Restricted)** dan hanya dapat dijalankan oleh pihak Administrator atau Staf resmi server **${guild.name}**.\n\n` +
      `Demi menjaga integritas, stabilitas, dan keamanan sistem komunitas, tindakan pembatasan ini diterapkan secara otomatis oleh modul keamanan bot.`
    )
    .addFields(
      {
        name: '📌 Perintah / Modul Sasaran',
        value: `\`/${featureName}\``,
        inline: true,
      },
      {
        name: '🔒 Status Hak Akses',
        value: '`DITOLAK (UNAUTHORIZED)`',
        inline: true,
      },
      {
        name: '⏱️ Waktu Deteksi',
        value: `<t:${Math.floor(Date.now() / 1000)}:R>`,
        inline: true,
      },
      {
        name: '🛡️ Izin Discord yang Dibutuhkan',
        value: permsList,
        inline: false,
      },
      {
        name: '🎭 Role Staf Resmi yang Diizinkan',
        value: `• **Admin Role:** ${adminRoleMention}\n• **Moderator Role:** ${modRoleMention}`,
        inline: false,
      },
      {
        name: '❓ Membutuhkan Akses Ini?',
        value:
          serverConfig.allowRestrictedRequests !== false
            ? 'Jika Anda adalah bagian dari pengurus/staf server atau membutuhkan izin akses darurat, klik tombol **"Minta Akses ke Admin"** di bawah untuk mengirimkan permohonan resmi.'
            : 'Sistem permohonan akses saat ini dinonaktifkan oleh Administrator server.',
        inline: false,
      }
    )
    .setThumbnail('https://cdn-icons-png.flaticon.com/512/6711/6711656.png')
    .setFooter({
      text: `${guild.name} • Silhouette Restricted Command Protection`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();

  return embed;
}

/**
 * Membangun tombol interaktif untuk Embed Restricted Access
 */
function buildRestrictedComponents(featureName, serverConfig = {}) {
  const row = new ActionRowBuilder();

  // Tombol 1: Ajukan Permohonan Akses (Modal Trigger)
  if (serverConfig.allowRestrictedRequests !== false) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`restricted_req|${featureName}`)
        .setLabel('Minta Akses ke Admin')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('📩')
    );
  }

  // Tombol 2: Informasi Kebijakan Hak Akses
  row.addComponents(
    new ButtonBuilder()
      .setCustomId(`restricted_info|${featureName}`)
      .setLabel('Kebijakan Hak Akses')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('ℹ️')
  );

  return [row];
}

/**
 * Membuka formulir Modal interaktif untuk pengajuan permohonan akses
 * @param {import('discord.js').ButtonInteraction} interaction
 * @param {string} commandName
 */
async function showRequestAccessModal(interaction, commandName) {
  const modal = new ModalBuilder()
    .setCustomId(`restricted_modal_submit|${commandName}`)
    .setTitle(`Permohonan Akses: /${commandName}`);

  const inputName = new TextInputBuilder()
    .setCustomId('req_name')
    .setLabel('Nama Lengkap / Panggilan Anda:')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('Contoh: Budi (Divisi Acara / Staf Komunitas)')
    .setRequired(true)
    .setMaxLength(60);

  const inputPosition = new TextInputBuilder()
    .setCustomId('req_position')
    .setLabel('Peran / Jabatan Anda di Server:')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('Contoh: Event Organizer / Calon Moderator')
    .setRequired(true)
    .setMaxLength(60);

  const inputReason = new TextInputBuilder()
    .setCustomId('req_reason')
    .setLabel('Alasan Memerlukan Akses Perintah Ini:')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('Jelaskan tujuan dan keperluan Anda menggunakan perintah ini secara rinci...')
    .setRequired(true)
    .setMinLength(15)
    .setMaxLength(600);

  const inputNotes = new TextInputBuilder()
    .setCustomId('req_notes')
    .setLabel('Catatan Tambahan untuk Owner/Admin (Opsional):')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('Sebutkan jika ada persetujuan lisan atau instruksi dari Admin sebelumnya.')
    .setRequired(false)
    .setMaxLength(300);

  modal.addComponents(
    new ActionRowBuilder().addComponents(inputName),
    new ActionRowBuilder().addComponents(inputPosition),
    new ActionRowBuilder().addComponents(inputReason),
    new ActionRowBuilder().addComponents(inputNotes)
  );

  await interaction.showModal(modal);
}

/**
 * Menangani pengiriman formulir Modal permohonan akses
 * @param {import('discord.js').ModalSubmitInteraction} interaction
 * @param {string} commandName
 */
async function handleRequestAccessModal(interaction, commandName) {
  const guild = interaction.guild;
  const user = interaction.user;
  const member = interaction.member;

  const reqName = interaction.fields.getTextInputValue('req_name');
  const reqPosition = interaction.fields.getTextInputValue('req_position');
  const reqReason = interaction.fields.getTextInputValue('req_reason');
  const reqNotes = interaction.fields.getTextInputValue('req_notes') || '_Tidak ada catatan tambahan_';

  const serverConfig = getServerConfig(guild.id);
  const targetLogChannelId = serverConfig.logModChannel || serverConfig.logChannel || serverConfig.logServerChannel;

  // 1. Kirim Laporan Tiket Permohonan ke Saluran Log Staf/Admin
  if (targetLogChannelId) {
    const logChan = guild.channels.cache.get(targetLogChannelId);
    if (logChan) {
      const adminLogEmbed = new EmbedBuilder()
        .setColor('#F59E0B') // Amber / Warning
        .setTitle('📩 Permohonan Izin Akses Perintah Masuk')
        .setDescription(
          `Pengguna ${user} (\`${user.tag}\`) baru saja mengajukan permohonan izin untuk menjalankan perintah **\`/${commandName}\`**.`
        )
        .setThumbnail(user.displayAvatarURL({ dynamic: true }))
        .addFields(
          {
            name: '👤 Pemohon',
            value: `${user} (\`${user.id}\`)\nNama: **${reqName}**`,
            inline: true,
          },
          {
            name: '🏷️ Role Tertinggi',
            value: member?.roles?.highest ? `<@&${member.roles.highest.id}>` : '`None`',
            inline: true,
          },
          {
            name: '📌 Perintah Diminta',
            value: `\`/${commandName}\``,
            inline: true,
          },
          {
            name: '💼 Jabatan / Posisi Diklaim',
            value: reqPosition,
            inline: true,
          },
          {
            name: '⏱️ Usia Akun Discord',
            value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`,
            inline: true,
          },
          {
            name: '📥 Bergabung ke Server',
            value: member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : '`N/A`',
            inline: true,
          },
          {
            name: '📋 Alasan Permohonan Akses',
            value: `\`\`\`${reqReason}\`\`\``,
            inline: false,
          },
          {
            name: '💬 Catatan Tambahan',
            value: `> ${reqNotes}`,
            inline: false,
          }
        )
        .setFooter({
          text: `${guild.name} • Akses Permohonan Sistem Keamanan`,
          iconURL: guild.iconURL({ dynamic: true }) || undefined,
        })
        .setTimestamp();

      await logChan.send({ embeds: [adminLogEmbed] }).catch(() => {});
    }
  }

  // 2. Balasan Konfirmasi Sukses ke Pengguna
  const successEmbed = BotEmbed.card(
    {
      title: '✅ Permohonan Akses Berhasil Dikirimkan',
      description:
        `Terima kasih **${reqName}**, formulir permohonan Anda untuk menggunakan perintah **\`/${commandName}\`** telah berhasil diteruskan ke tim Administrator server **${guild.name}**.\n\n` +
        `**Status:** \`Menunggu Evaluasi Staf\` ⏳\n` +
        `Staf yang berwenang akan meninjau alasan Anda dan memberikan role atau izin terkait jika permohonan disetujui.`,
      color: '#10B981',
      fields: [
        { name: '📌 Perintah Sasaran', value: `\`/${commandName}\``, inline: true },
        { name: '💼 Posisi/Jabatan', value: reqPosition, inline: true },
        { name: '📬 Channel Notifikasi', value: targetLogChannelId ? `<#${targetLogChannelId}>` : '_Channel Audit Staf_', inline: true },
        { name: '📝 Ringkasan Alasan', value: reqReason.length > 200 ? `${reqReason.substring(0, 197)}...` : reqReason, inline: false },
      ],
      footer: 'Permohonan Anda tersimpan aman dalam sistem audit server.',
    },
    guild
  );

  await interaction.reply({
    embeds: [successEmbed],
    flags: MessageFlags.Ephemeral,
  });
}

/**
 * Menampilkan Embed Informasi Kebijakan Hak Akses Server
 * @param {import('discord.js').ButtonInteraction} interaction
 * @param {string} commandName
 */
async function showRestrictedInfo(interaction, commandName) {
  const guild = interaction.guild;

  const infoEmbed = BotEmbed.card(
    {
      title: 'ℹ️ Kebijakan Hak Akses & Keamanan Server',
      description:
        `Server **${guild.name}** menerapkan prinsip hak akses terendah (*Principle of Least Privilege*) untuk menjamin keamanan dari serangan raid, penyalahgunaan wewenang, dan insiden tak disengaja.`,
      color: '#38BDF8',
      fields: [
        {
          name: '🛡️ Mengapa Perintah Dibatasi?',
          value:
            `Perintah administratif seperti \`/${commandName}\` memiliki dampak langsung pada pengaturan server, data obrolan, status member, atau sistem bot. Oleh karena itu, perintah ini dikunci secara otomatis dari anggota umum.`,
          inline: false,
        },
        {
          name: '👑 Siapa Saja yang Memiliki Akses?',
          value:
            '• **Pemilik Server (Server Owner)**\n' +
            '• **Administrator Server** dengan izin `Administrator` aktif\n' +
            '• **Staf Resmi** yang memegang role khusus yang dikonfigurasi melalui `/setup modul:security`\n' +
            '• Member dengan izin Discord spesifik sesuai kebutuhan perintah terkait.',
          inline: false,
        },
        {
          name: '🚀 Cara Mendapatkan Akses Resmi',
          value:
            '1. Hubungi Administrator atau Owner server melalui saluran bantuan atau sistem tiket (`/setup modul:ticket`).\n' +
            '2. Gunakan tombol **"Minta Akses ke Admin"** untuk mengisi formulir permohonan resmi.\n' +
            '3. Ikuti rekrutmen staf resmi komunitas jika server sedang membuka lowongan moderator.',
          inline: false,
        },
      ],
      footer: `${guild.name} • Panduan Keamanan & Kebijakan Hak Akses`,
    },
    guild
  );

  await interaction.reply({
    embeds: [infoEmbed],
    flags: MessageFlags.Ephemeral,
  });
}

/**
 * Mencatat percobaan eksekusi tanpa izin ke saluran Audit Log Keamanan
 */
async function logUnauthorizedAttempt(interaction, featureName, requiredPerms, serverConfig) {
  try {
    const guild = interaction.guild;
    const user = interaction.user;
    const cooldownKey = `${guild.id}-${user.id}-${featureName}`;

    // Debounce log: Maksimal 1 log per 3 menit per user per command agar tidak spam log
    const now = Date.now();
    if (attemptLogCooldown.has(cooldownKey) && (now - attemptLogCooldown.get(cooldownKey) < 180000)) {
      return;
    }
    attemptLogCooldown.set(cooldownKey, now);

    const logChanId = serverConfig.logModChannel || serverConfig.logChannel || serverConfig.logServerChannel;
    if (!logChanId) return;

    const logChan = guild.channels.cache.get(logChanId);
    if (!logChan) return;

    const permsText = requiredPerms.map((p) => p.label).join(', ') || 'Administrator';

    const logEmbed = new EmbedBuilder()
      .setColor('#DC2626')
      .setTitle('⚠️ Percobaan Eksekusi Perintah Terbatas (Akses Ditolak)')
      .setThumbnail(user.displayAvatarURL({ dynamic: true }))
      .addFields(
        { name: 'Pengguna', value: `${user} (\`${user.tag}\`)`, inline: true },
        { name: 'ID Pengguna', value: `\`${user.id}\``, inline: true },
        { name: 'Saluran', value: `${interaction.channel}`, inline: true },
        { name: 'Perintah Dicoba', value: `\`/${featureName}\``, inline: true },
        { name: 'Izin yang Diperlukan', value: permsText, inline: true },
        { name: 'Tindakan Bot', value: '🛡️ Otomatis Diblokir & Ditolak', inline: true }
      )
      .setFooter({ text: `${guild.name} • Audit Log Keamanan Akses` })
      .setTimestamp();

    await logChan.send({ embeds: [logEmbed] }).catch(() => {});
  } catch (err) {
    console.error('[RESTRICTED LOG ERROR]', err);
  }
}

module.exports = {
  PERMISSION_METADATA,
  ADMIN_COMMAND_SET,
  MOD_COMMAND_SET,
  checkCommandRestriction,
  checkComponentRestriction,
  buildRestrictedEmbed,
  buildRestrictedComponents,
  showRequestAccessModal,
  handleRequestAccessModal,
  showRestrictedInfo,
};
