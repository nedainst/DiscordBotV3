const {
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../config/database.js');
const { generateLivePanel } = require('./verifyDashboard.js');
const { buildConfessionPanel } = require('./confessionManager.js');

const QUICK_SETUP_PRESETS = {
  community: {
    key: 'community',
    name: '🏘️ Komunitas & Hangout (Lengkap)',
    shortLabel: 'Komunitas Lengkap',
    emoji: '🏘️',
    description:
      'Cocok untuk server baru! Otomatis membuat kategori, channel Welcome, Verifikasi, Obrolan, Menfess, Starboard, Ticket, dan Log Staf + menyalakan semua fitur inti bot.',
  },
  gaming: {
    key: 'gaming',
    name: '🎮 Gaming & Party Server',
    shortLabel: 'Gaming & Voice',
    emoji: '🎮',
    description:
      'Otomatis membuat area Lobby, Verifikasi, Gaming/Arcade, Hub Temp Voice pribadi, Ticket, dan Log Staf + mengaktifkan Leveling, Chat Drop, dan AutoMod.',
  },
  security: {
    key: 'security',
    name: '🛡️ Keamanan & Anti-Raid Maksimal',
    shortLabel: 'Keamanan Maksimal',
    emoji: '🛡️',
    description:
      'Fokus proteksi ketat: membuat `#audit-logs` privat, `#trap-anti-spam`, dan `#verifikasi`, lalu menyalakan Anti-Nuke, Anti-Raid, Anti-Phishing, Badwords, Strike Escalation, dan Strict Verify.',
  },
  bot_only: {
    key: 'bot_only',
    name: '⚡ Setup Bot Saja (Tanpa Buat Channel)',
    shortLabel: 'Bot Saja (Tanpa Channel)',
    emoji: '⚡',
    description:
      'Cocok untuk server yang sudah punya channel sendiri! Tidak membuat channel/role baru — langsung menyalakan setelan AutoMod, Anti-Raid, Strike Escalation, & Strict Verify terbaik.',
  },
};

function normalizeName(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Cari atau buat role (idempotent, tidak membuat duplikat)
 */
async function findOrCreateRole(guild, name, options = {}) {
  const targetNorm = normalizeName(name);
  const existing = guild.roles.cache.find((r) => normalizeName(r.name) === targetNorm);
  if (existing) return { role: existing, created: false };

  const created = await guild.roles.create({
    name,
    color: options.color || '#5865F2',
    reason: 'Quick Setup Otomatis',
  });
  return { role: created, created: true };
}

/**
 * Cari atau buat kategori (idempotent)
 */
async function findOrCreateCategory(guild, name, permissionOverwrites = []) {
  const targetNorm = normalizeName(name);
  const existing = guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildCategory && normalizeName(c.name) === targetNorm
  );
  if (existing) return { channel: existing, created: false };

  const created = await guild.channels.create({
    name,
    type: ChannelType.GuildCategory,
    permissionOverwrites,
    reason: 'Quick Setup Otomatis',
  });
  return { channel: created, created: true };
}

/**
 * Cari atau buat channel teks/voice di dalam kategori (idempotent)
 */
async function findOrCreateChannel(guild, name, type, parentId = null, options = {}) {
  const targetNorm = normalizeName(name);
  const existing = guild.channels.cache.find(
    (c) => c.type === type && normalizeName(c.name) === targetNorm
  );
  if (existing) return { channel: existing, created: false };

  const created = await guild.channels.create({
    name,
    type,
    parent: parentId || undefined,
    topic: options.topic || undefined,
    permissionOverwrites: options.permissionOverwrites || undefined,
    reason: 'Quick Setup Otomatis',
  });
  return { channel: created, created: true };
}

/**
 * Membangun Dashboard Wizard Quick Setup interaktif
 */
function buildQuickSetupDashboard(guild) {
  const cfg = getServerConfig(guild.id);
  const botMember = guild.members.me;

  const hasManageChannels = botMember?.permissions?.has(PermissionFlagsBits.ManageChannels);
  const hasManageRoles = botMember?.permissions?.has(PermissionFlagsBits.ManageRoles);
  const hasAdmin = botMember?.permissions?.has(PermissionFlagsBits.Administrator);

  const configuredCount = [
    Boolean(cfg.verifyChannel && cfg.verifyRole),
    Boolean(cfg.logChannel || cfg.logModChannel),
    Boolean(cfg.welcomeEnabled && cfg.welcomeChannel),
    Boolean(cfg.antiRaid && cfg.antiPhishing && cfg.antiSpam),
    Boolean(cfg.starboardEnabled && cfg.starboardChannel),
    Boolean(cfg.confessionEnabled && cfg.confessionChannel),
    Boolean(cfg.ticketPanelChannel),
    Boolean(cfg.tempVoiceEnabled && cfg.tempVoiceMasterChannel),
  ].filter(Boolean).length;

  const embed = new EmbedBuilder()
    .setColor('#5865F2')
    .setTitle(`⚡ Quick Setup Wizard • ${guild.name}`)
    .setDescription(
      'Siapkan server Discord baru maupun konfigurasi bot ini hanya dalam **1 klik**!\n' +
      'Semua proses bersifat **aman (tidak menghapus channel/role yang sudah ada)** dan otomatis menghindari duplikasi.\n\n' +
      '**📦 Pilih Preset Setup di Bawah:**\n' +
      `• ${QUICK_SETUP_PRESETS.community.name}\n  _${QUICK_SETUP_PRESETS.community.description}_\n` +
      `• ${QUICK_SETUP_PRESETS.gaming.name}\n  _${QUICK_SETUP_PRESETS.gaming.description}_\n` +
      `• ${QUICK_SETUP_PRESETS.security.name}\n  _${QUICK_SETUP_PRESETS.security.description}_\n` +
      `• ${QUICK_SETUP_PRESETS.bot_only.name}\n  _${QUICK_SETUP_PRESETS.bot_only.description}_`
    )
    .addFields(
      {
        name: '📊 Status Kesiapan Server Saat Ini',
        value:
          `• **Modul Terkonfigurasi:** \`${configuredCount}/8\` modul utama\n` +
          `• **Verifikasi:** ${cfg.verifyChannel && cfg.verifyRole ? `🟢 <#${cfg.verifyChannel}>` : '🔴 Belum'}\n` +
          `• **Audit Log:** ${cfg.logChannel ? `🟢 <#${cfg.logChannel}>` : '🔴 Belum'}\n` +
          `• **Welcome:** ${cfg.welcomeEnabled && cfg.welcomeChannel ? `🟢 <#${cfg.welcomeChannel}>` : '🔴 Belum'}\n` +
          `• **Proteksi AutoMod:** ${cfg.antiPhishing && cfg.antiSpam && cfg.antiRaid ? '🟢 Aktif' : '🟡 Sebagian'}`,
        inline: true,
      },
      {
        name: '🔑 Cek Izin Bot',
        value:
          `• **Administrator:** ${hasAdmin ? '✅ Ya' : '⚠️ Tidak'}\n` +
          `• **Manage Channels:** ${hasManageChannels ? '✅ Ya' : '❌ Kurang'}\n` +
          `• **Manage Roles:** ${hasManageRoles ? '✅ Ya' : '❌ Kurang'}\n\n` +
          `_Pastikan posisi role bot berada di atas role member._`,
        inline: true,
      }
    )
    .setFooter({ text: 'Klik salah satu tombol preset di bawah untuk memulai Quick Setup secara otomatis' })
    .setTimestamp();

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('qsetup_run|community')
      .setLabel(QUICK_SETUP_PRESETS.community.shortLabel)
      .setStyle(ButtonStyle.Primary)
      .setEmoji(QUICK_SETUP_PRESETS.community.emoji),
    new ButtonBuilder()
      .setCustomId('qsetup_run|gaming')
      .setLabel(QUICK_SETUP_PRESETS.gaming.shortLabel)
      .setStyle(ButtonStyle.Primary)
      .setEmoji(QUICK_SETUP_PRESETS.gaming.emoji),
    new ButtonBuilder()
      .setCustomId('qsetup_run|security')
      .setLabel(QUICK_SETUP_PRESETS.security.shortLabel)
      .setStyle(ButtonStyle.Danger)
      .setEmoji(QUICK_SETUP_PRESETS.security.emoji)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('qsetup_run|bot_only')
      .setLabel(QUICK_SETUP_PRESETS.bot_only.shortLabel)
      .setStyle(ButtonStyle.Success)
      .setEmoji(QUICK_SETUP_PRESETS.bot_only.emoji),
    new ButtonBuilder()
      .setCustomId('qsetup_refresh')
      .setLabel('Refresh Status')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄')
  );

  return { embed, components: [row1, row2] };
}

/**
 * Mengeksekusi Quick Setup sesuai preset yang dipilih
 */
async function executeQuickSetup(guild, presetKey) {
  const preset = QUICK_SETUP_PRESETS[presetKey];
  if (!preset) {
    return { success: false, error: 'Preset Quick Setup tidak dikenal.' };
  }

  const createdItems = [];
  const reusedItems = [];
  const enabledFeatures = [];

  // Mode Bot Saja: tidak membuat channel/role baru
  if (presetKey === 'bot_only') {
    updateServerConfig(guild.id, {
      antiPhishing: true,
      antiInvite: true,
      antiSpam: true,
      antiDuplicateSpam: true,
      antiMassMention: true,
      antiRaid: true,
      antiRaidMinAccountAgeDays: 3,
      antiRaidAction: 'timeout',
      autoModStrikeEscalation: true,
      verifyStrictMode: true,
      levelingEnabled: true,
      chatDropEnabled: true,
    });

    enabledFeatures.push(
      '🛡️ AutoMod Lengkap (Anti-Phishing, Anti-Invite, Anti-Spam, Anti-Duplicate, Anti-Mass Mention)',
      '🚨 Anti-Raid Shield (Akun <3 Hari & Deteksi Lonjakan Join)',
      '⚖️ Strike Escalation Otomatis (Warn → Timeout → Kick)',
      '🔐 Verify Strict Mode (Smart Step-Up untuk akun risiko tinggi)',
      '🏆 Sistem Leveling & XP + 🎁 Random Chat Drop'
    );

    return {
      success: true,
      preset,
      createdItems,
      reusedItems,
      enabledFeatures,
      nextSteps:
        '• Gunakan `/setup dashboard` untuk memilih channel Welcome, Log, Verify, atau Ticket yang sudah ada.\n' +
        '• Gunakan `/setup-starboard set` & `/setup-confession set` untuk memasang Starboard dan Menfess.',
    };
  }

  // Validasi izin bot sebelum membuat role/channel
  const botMember = guild.members.me || (await guild.members.fetchMe().catch(() => null));
  if (
    !botMember ||
    !botMember.permissions.has(PermissionFlagsBits.ManageChannels) ||
    !botMember.permissions.has(PermissionFlagsBits.ManageRoles)
  ) {
    return {
      success: false,
      error:
        'Bot memerlukan izin **Manage Channels** dan **Manage Roles** (atau **Administrator**) untuk menjalankan preset otomatis ini.\n' +
        'Jika tidak ingin bot membuat channel, gunakan tombol **⚡ Bot Saja (Tanpa Channel)**.',
    };
  }

  const track = (label, wasCreated) => {
    if (wasCreated) createdItems.push(label);
    else reusedItems.push(label);
  };

  // 1. Role Dasar (Staff & Verified)
  const staffRes = await findOrCreateRole(guild, '🛡️ Staff', { color: '#EF4444' });
  track(`Role ${staffRes.role}`, staffRes.created);

  const verifiedRes = await findOrCreateRole(guild, '✅ Verified', { color: '#10B981' });
  track(`Role ${verifiedRes.role}`, verifiedRes.created);

  const staffPrivateOverwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    { id: staffRes.role.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
    { id: botMember.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels] },
  ];

  // 2. Kategori & Channel Staf Privat (selalu ada di 3 preset full)
  const staffCat = await findOrCreateCategory(guild, '🛡️ ── STAFF & LOGS ──', staffPrivateOverwrites);
  track(`Kategori **${staffCat.channel.name}**`, staffCat.created);

  const auditLogChan = await findOrCreateChannel(guild, 'audit-logs', ChannelType.GuildText, staffCat.channel.id, {
    topic: 'Catatan otomatis moderasi, keamanan, anti-raid, dan aktivitas server.',
    permissionOverwrites: staffPrivateOverwrites,
  });
  track(`${auditLogChan.channel}`, auditLogChan.created);

  // 3. Kategori Info & Verifikasi
  const infoCat = await findOrCreateCategory(guild, '📌 ── INFO & VERIFIKASI ──');
  track(`Kategori **${infoCat.channel.name}**`, infoCat.created);

  const verifyChan = await findOrCreateChannel(guild, 'verifikasi', ChannelType.GuildText, infoCat.channel.id, {
    topic: 'Klik tombol verifikasi di bawah untuk membuka akses penuh ke server.',
    permissionOverwrites: [
      { id: guild.roles.everyone.id, allow: [PermissionFlagsBits.ViewChannel], deny: [PermissionFlagsBits.SendMessages] },
      { id: botMember.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks] },
    ],
  });
  track(`${verifyChan.channel}`, verifyChan.created);

  // Konfigurasi dasar yang selalu dinyalakan
  const configPatch = {
    logChannel: auditLogChan.channel.id,
    logModChannel: auditLogChan.channel.id,
    logJoinChannel: auditLogChan.channel.id,
    logLeaveChannel: auditLogChan.channel.id,
    logVerifyChannel: auditLogChan.channel.id,
    verifyChannel: verifyChan.channel.id,
    verifyRole: verifiedRes.role.id,
    verifyMode: presetKey === 'security' ? 'math' : 'image',
    verifyStrictMode: true,
    verifyAltDetectionEnabled: true,
    antiPhishing: true,
    antiInvite: true,
    antiSpam: true,
    antiDuplicateSpam: true,
    antiMassMention: true,
    antiRaid: true,
    antiRaidMinAccountAgeDays: 3,
    antiRaidAction: presetKey === 'security' ? 'kick' : 'timeout',
    autoModStrikeEscalation: true,
    adminRole: staffRes.role.id,
    modRole: staffRes.role.id,
  };

  enabledFeatures.push(
    `📋 Audit Log Otomatis → ${auditLogChan.channel}`,
    `🔐 Verifikasi Strict Mode → ${verifyChan.channel} (Role: ${verifiedRes.role})`,
    '🛡️ AutoMod + Anti-Phishing + Anti-Raid + Strike Escalation'
  );

  // Preset 1: Komunitas Lengkap
  if (presetKey === 'community') {
    const welcomeChan = await findOrCreateChannel(guild, 'selamat-datang', ChannelType.GuildText, infoCat.channel.id, {
      topic: 'Sambutan otomatis untuk setiap member baru yang bergabung!',
    });
    track(`${welcomeChan.channel}`, welcomeChan.created);

    const chatCat = await findOrCreateCategory(guild, '💬 ── KOMUNITAS & HIBURAN ──');
    track(`Kategori **${chatCat.channel.name}**`, chatCat.created);

    const generalChan = await findOrCreateChannel(guild, 'obrolan-umum', ChannelType.GuildText, chatCat.channel.id, {
      topic: 'Tempat ngobrol santai, kenalan, dan klaim Random Chat Drop!',
    });
    track(`${generalChan.channel}`, generalChan.created);

    const starboardChan = await findOrCreateChannel(guild, 'starboard', ChannelType.GuildText, chatCat.channel.id, {
      topic: 'Papan sorotan pesan terbaik dengan reaksi ⭐ dari komunitas!',
    });
    track(`${starboardChan.channel}`, starboardChan.created);

    const menfessChan = await findOrCreateChannel(guild, 'menfess', ChannelType.GuildText, chatCat.channel.id, {
      topic: 'Kirim pesan rahasia 100% anonim lewat tombol atau /confess!',
    });
    track(`${menfessChan.channel}`, menfessChan.created);

    const menfessLogChan = await findOrCreateChannel(guild, 'log-menfess-staf', ChannelType.GuildText, staffCat.channel.id, {
      topic: 'Log rahasia khusus staf untuk melacak pengirim menfess jika terjadi pelanggaran.',
      permissionOverwrites: staffPrivateOverwrites,
    });
    track(`${menfessLogChan.channel}`, menfessLogChan.created);

    const ticketCat = await findOrCreateCategory(guild, '🎫 ── BANTUAN & TIKET ──');
    track(`Kategori **${ticketCat.channel.name}**`, ticketCat.created);

    Object.assign(configPatch, {
      welcomeEnabled: true,
      welcomeChannel: welcomeChan.channel.id,
      leaveEnabled: true,
      leaveChannel: welcomeChan.channel.id,
      starboardEnabled: true,
      starboardChannel: starboardChan.channel.id,
      starboardThreshold: 3,
      confessionEnabled: true,
      confessionChannel: menfessChan.channel.id,
      confessionLogChannel: menfessLogChan.channel.id,
      ticketCategory: ticketCat.channel.id,
      ticketStaffRole: staffRes.role.id,
      levelingEnabled: true,
      chatDropEnabled: true,
      chatDropChannels: [generalChan.channel.id],
    });

    // Pasang panel Menfess otomatis jika belum ada pesan dari bot di channel tersebut
    const existingMenfessMsgs = await menfessChan.channel.messages.fetch({ limit: 5 }).catch(() => null);
    if (!existingMenfessMsgs || existingMenfessMsgs.size === 0) {
      const panel = buildConfessionPanel();
      await menfessChan.channel.send({ embeds: [panel.embed], components: panel.components }).catch(() => {});
    }

    enabledFeatures.push(
      `👋 Welcome & Leave → ${welcomeChan.channel}`,
      `⭐ Starboard (3⭐) → ${starboardChan.channel}`,
      `💌 Menfess Anonim → ${menfessChan.channel} (Log: ${menfessLogChan.channel})`,
      `🎁 Random Chat Drop & Leveling → ${generalChan.channel}`
    );
  }

  // Preset 2: Gaming & Party Server
  if (presetKey === 'gaming') {
    const welcomeChan = await findOrCreateChannel(guild, 'lobby-selamat-datang', ChannelType.GuildText, infoCat.channel.id, {
      topic: 'Sambutan otomatis untuk player baru!',
    });
    track(`${welcomeChan.channel}`, welcomeChan.created);

    const gameCat = await findOrCreateCategory(guild, '🎮 ── GAMING & ARCADE ──');
    track(`Kategori **${gameCat.channel.name}**`, gameCat.created);

    const arcadeChan = await findOrCreateChannel(guild, 'arcade-games', ChannelType.GuildText, gameCat.channel.id, {
      topic: 'Mainkan /game hub, /wordchain, Tebak Kata, dan kumpulkan koin!',
    });
    track(`${arcadeChan.channel}`, arcadeChan.created);

    const voiceCat = await findOrCreateCategory(guild, '🎙️ ── VOICE PARTY ──');
    track(`Kategori **${voiceCat.channel.name}**`, voiceCat.created);

    const voiceHub = await findOrCreateChannel(guild, '➕ Buat Room Voice', ChannelType.GuildVoice, voiceCat.channel.id);
    track(`${voiceHub.channel}`, voiceHub.created);

    Object.assign(configPatch, {
      welcomeEnabled: true,
      welcomeChannel: welcomeChan.channel.id,
      tempVoiceEnabled: true,
      tempVoiceCategory: voiceCat.channel.id,
      tempVoiceMasterChannel: voiceHub.channel.id,
      gameEnabled: true,
      levelingEnabled: true,
      chatDropEnabled: true,
      chatDropChannels: [arcadeChan.channel.id],
    });

    enabledFeatures.push(
      `👋 Welcome Lobby → ${welcomeChan.channel}`,
      `🎙️ Temp Voice Hub → ${voiceHub.channel}`,
      `🎮 Arcade & Chat Drop → ${arcadeChan.channel}`,
      '🏆 Sistem Leveling & XP Aktif'
    );
  }

  // Preset 3: Keamanan & Anti-Raid Maksimal
  if (presetKey === 'security') {
    const trapChan = await findOrCreateChannel(guild, 'dilarang-kirim-apapun', ChannelType.GuildText, infoCat.channel.id, {
      topic: '⚠️ HONEYPOT ANTI-SPAM: Akun reguler yang mengirim pesan di sini akan otomatis DI-KICK!',
    });
    track(`${trapChan.channel}`, trapChan.created);

    Object.assign(configPatch, {
      antiBadwords: true,
      antiRaidAutoLockdown: true,
      antiRaidMinTrustScore: 35,
      verifyMinAccountAgeDays: 3,
      verifyMinTrustScore: 30,
      trapChannel: trapChan.channel.id,
      trapChannelEnabled: true,
      antiNukeEnabled: true,
    });

    const trapMsgs = await trapChan.channel.messages.fetch({ limit: 3 }).catch(() => null);
    if (!trapMsgs || trapMsgs.size === 0) {
      await trapChan.channel.send({
        embeds: [
          new EmbedBuilder()
            .setColor('#DC2626')
            .setTitle('⚠️ CHANNEL JEBAKAN ANTI-SPAM (JANGAN KIRIM PESAN DI SINI)')
            .setDescription(
              'Channel ini adalah **Honeypot Anti-Bot/Scammer**.\n' +
              'Setiap member reguler yang mengirim pesan atau link apa pun di sini akan **OTOMATIS DI-KICK** oleh bot.'
            ),
        ],
      }).catch(() => {});
    }

    enabledFeatures.push(
      `🪤 Trap Channel Auto-Kick → ${trapChan.channel}`,
      '🚨 Anti-Nuke Shield + Anti-Raid Auto-Lockdown Aktif',
      '🤬 Filter Anti-Badwords + Anti-Phishing + Minimal Usia Akun 3 Hari'
    );
  }

  // Simpan seluruh konfigurasi server sekaligus
  updateServerConfig(guild.id, configPatch);

  // Pasang panel verifikasi otomatis di #verifikasi jika channel masih kosong
  const existingVerifyMsgs = await verifyChan.channel.messages.fetch({ limit: 5 }).catch(() => null);
  if (!existingVerifyMsgs || existingVerifyMsgs.size === 0) {
    try {
      const livePanel = generateLivePanel(guild.id, guild);
      const sentPanel = await verifyChan.channel.send({
        embeds: [livePanel.embed],
        components: livePanel.components,
      });
      updateServerConfig(guild.id, { verifyMessageId: sentPanel.id });
    } catch (_) {}
  }

  return {
    success: true,
    preset,
    createdItems,
    reusedItems,
    enabledFeatures,
    nextSteps:
      '• Pindahkan posisi role bot di **Server Settings → Roles** ke atas role `✅ Verified` & `🛡️ Staff`.\n' +
      '• Gunakan `/setup dashboard` kapan saja jika ingin mengubah detail tiap modul.',
  };
}

module.exports = {
  QUICK_SETUP_PRESETS,
  buildQuickSetupDashboard,
  executeQuickSetup,
};
