const {
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const config = require('../config.json');

/**
 * Membuat StringSelectMenu Navigasi Utama terpadu yang dapat digunakan di semua modul
 * @param {string} [currentModule='main']
 */
function buildNavigationRow(currentModule = 'main') {
  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('setup_main_menu')
    .setPlaceholder('🛠️ Pilih Modul Pengaturan untuk Dikelola...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Beranda Setup Utama')
        .setValue('main')
        .setDescription('Ringkasan status & pusat kontrol seluruh server')
        .setEmoji('🏠')
        .setDefault(currentModule === 'main'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Sistem Tiket Bantuan')
        .setValue('ticket')
        .setDescription('Layanan tiket laporan, bantuan umum & kerjasama')
        .setEmoji('🎫')
        .setDefault(currentModule === 'ticket'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Pesan Sambutan (Welcome)')
        .setValue('welcome')
        .setDescription('Kartu gambar sambutan otomatis & autorole member')
        .setEmoji('👋')
        .setDefault(currentModule === 'welcome'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Pesan Perpisahan (Leave)')
        .setValue('leave')
        .setDescription('Kartu gambar perpisahan saat member keluar')
        .setEmoji('🚪')
        .setDefault(currentModule === 'leave'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Verifikasi Member')
        .setValue('verify')
        .setDescription('Sistem verifikasi captcha, math, & proteksi bot')
        .setEmoji('✅')
        .setDefault(currentModule === 'verify'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Saluran Suara (Temp VC)')
        .setValue('voice')
        .setDescription('Saluran voice room dinamis otomatis (Auto-VC)')
        .setEmoji('🎙️')
        .setDefault(currentModule === 'voice'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Kotak Kritik & Saran')
        .setValue('suggestion')
        .setDescription('Sistem kritik, saran, voting publik & review staff')
        .setEmoji('💡')
        .setDefault(currentModule === 'suggestion'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Pengaturan Mini-Game')
        .setValue('games')
        .setDescription('Akses saluran & pembatasan fitur game server')
        .setEmoji('🎮')
        .setDefault(currentModule === 'games'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Proteksi Keamanan')
        .setValue('security')
        .setDescription('Anti-spam, anti-raid, filter invite & trap channel')
        .setEmoji('🛡️')
        .setDefault(currentModule === 'security'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Log Aktivitas & Audit')
        .setValue('logs')
        .setDescription('Pencatatan histori moderasi & pergerakan server')
        .setEmoji('📝')
        .setDefault(currentModule === 'logs'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Izin & Hak Akses Role (Permissions)')
        .setValue('permissions')
        .setDescription('Kelola hak akses & izin Discord setiap role server')
        .setEmoji('🔑')
        .setDefault(currentModule === 'permissions'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Manajemen Saluran & Kategori')
        .setValue('channels')
        .setDescription('Kunci massal kategori, nuke, slowmode, edit, & kelola saluran')
        .setEmoji('📁')
        .setDefault(currentModule === 'channels'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Sistem Laporan Pengaduan')
        .setValue('report')
        .setDescription('Saluran pengaduan member, role staf, auto-thread, & DM')
        .setEmoji('🚨')
        .setDefault(currentModule === 'report'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Sistem Leveling & XP')
        .setValue('level')
        .setDescription('Leveling chat/voice, role rewards, kartu rank, & leaderboard')
        .setEmoji('🏆')
        .setDefault(currentModule === 'level'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Menfess & Confession 3.0')
        .setValue('confession')
        .setDescription('Menfess anonim, pisah channel panel & feed, cooldown & log staf')
        .setEmoji('💌')
        .setDefault(currentModule === 'confession'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Random Chat Drop 2.0')
        .setValue('chatdrop')
        .setDescription('Event peti harta karun acak, 5 tier hadiah, & preset cepat')
        .setEmoji('🎁')
        .setDefault(currentModule === 'chatdrop'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Embed Builder Studio')
        .setValue('embed')
        .setDescription('Studio pembuat & editor pesan embed live dengan preset server')
        .setEmoji('📐')
        .setDefault(currentModule === 'embed')
    );

  return new ActionRowBuilder().addComponents(selectMenu);
}

/**
 * Membangun Main Setup Dashboard Super Lengkap dengan Status Realtime Setiap Modul
 * @param {string} guildId
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').Client} [client]
 */
function buildMainSetupDashboard(guildId, guild, client) {
  const serverConfig = getServerConfig(guildId);

  // Status Modul 1: Tiket
  const isTicketActive = Boolean(serverConfig.ticketMessageId && serverConfig.ticketPanelChannel);
  const ticketStatus = isTicketActive
    ? `🟢 **Aktif** (<#${serverConfig.ticketPanelChannel}>)`
    : serverConfig.ticketPanelChannel
      ? `🟡 **Siap Pasang** (<#${serverConfig.ticketPanelChannel}>)`
      : '⚪ *Belum Dikonfigurasi*';

  // Status Modul 2: Welcome
  const isWelcomeActive = Boolean(serverConfig.welcomeEnabled && serverConfig.welcomeChannel);
  const welcomeStatus = isWelcomeActive
    ? `🟢 **Aktif** (<#${serverConfig.welcomeChannel}>)`
    : serverConfig.welcomeChannel
      ? `🟡 **Nonaktif** (Saluran: <#${serverConfig.welcomeChannel}>)`
      : '⚪ *Belum Dikonfigurasi*';

  // Status Modul 3: Leave
  const isLeaveActive = Boolean(serverConfig.leaveEnabled && serverConfig.leaveChannel);
  const leaveStatus = isLeaveActive
    ? `🟢 **Aktif** (<#${serverConfig.leaveChannel}>)`
    : serverConfig.leaveChannel
      ? `🟡 **Nonaktif** (Saluran: <#${serverConfig.leaveChannel}>)`
      : '⚪ *Belum Dikonfigurasi*';

  // Status Modul 4: Verify
  const isVerifyActive = Boolean(serverConfig.verifyRole && serverConfig.verifyChannel);
  const verifyStatus = isVerifyActive
    ? `🟢 **Aktif** (<#${serverConfig.verifyChannel}> • \`${serverConfig.verifyMode || 'text'}\`)`
    : serverConfig.verifyChannel || serverConfig.verifyRole
      ? '🟡 **Kurang Lengkap** (Role/Saluran belum pas)'
      : '⚪ *Belum Dikonfigurasi*';

  // Status Modul 5: Temp VC
  const isVoiceActive = Boolean(serverConfig.tempVoiceEnabled && serverConfig.tempVoiceMasterChannel);
  const voiceStatus = isVoiceActive
    ? `🟢 **Aktif** (Hub: <#${serverConfig.tempVoiceMasterChannel}>)`
    : serverConfig.tempVoiceMasterChannel
      ? `🟡 **Nonaktif** (Hub: <#${serverConfig.tempVoiceMasterChannel}>)`
      : '⚪ *Belum Dikonfigurasi*';

  // Status Modul 6: Kritik & Saran
  const isSugActive = Boolean(serverConfig.suggestionFormMessageId || (serverConfig.suggestionFormChannel && serverConfig.suggestionChannel));
  const formChan = serverConfig.suggestionFormChannel || serverConfig.suggestionChannel;
  const staffChan = serverConfig.suggestionStaffChannel;
  let sugDetail = '⚪ *Belum Dikonfigurasi*';
  if (isSugActive) {
    sugDetail = `🟢 **Aktif** (Form: <#${formChan}>` + (staffChan ? ` • Review: <#${staffChan}>` : '') + ')';
  } else if (formChan) {
    sugDetail = `🟡 **Siap Pasang** (Saluran: <#${formChan}>)`;
  }

  // Status Modul 7: Game
  const isGameEnabled = serverConfig.gameEnabled !== false;
  const gameChannels = serverConfig.gameChannels || [];
  const isGameRestricted = gameChannels.length > 0;
  const gameStatus = !isGameEnabled
    ? '🔴 **Dinonaktifkan**'
    : isGameRestricted
      ? `🟢 **Aktif** (Khusus: ${gameChannels.filter(id => guild.channels.cache.has(id)).map(id => `<#${id}>`).join(', ') || 'Saluran terdaftar'})`
      : '🟢 **Aktif** (Bebas di Semua Saluran)';

  // Status Modul 8: Keamanan
  const secActiveList = [];
  if (serverConfig.antiSpam) secActiveList.push('Anti-Spam');
  if (serverConfig.antiInvite) secActiveList.push('Anti-Invite');
  if (serverConfig.antiRaid) secActiveList.push('Anti-Raid');
  if (serverConfig.antiMassMention) secActiveList.push('Anti-Mention');
  if (serverConfig.trapChannelEnabled && serverConfig.trapChannel) secActiveList.push('Trap');

  const isSecActive = secActiveList.length > 0;
  const secStatus = isSecActive
    ? `🟢 **Aktif** (\`${secActiveList.length}/5 Proteksi\`: ${secActiveList.join(', ')})`
    : '⚪ *Semua Proteksi Nonaktif*';

  // Status Modul 9: Log Aktivitas
  const isLogActive = Boolean(
    serverConfig.logChannel ||
    serverConfig.logJoinChannel ||
    serverConfig.logLeaveChannel ||
    serverConfig.logVerifyChannel
  );
  const logStatus = isLogActive
    ? `🟢 **Aktif** (<#${serverConfig.logChannel || serverConfig.logJoinChannel}>)`
    : '⚪ *Belum Dikonfigurasi*';

  // Status Modul 10: Sistem Laporan Pengaduan
  const isReportActive = Boolean(serverConfig.reportChannel || serverConfig.logModChannel || serverConfig.logChannel);
  const reportStatus = serverConfig.reportChannel
    ? `🟢 **Aktif** (<#${serverConfig.reportChannel}>)`
    : isReportActive
      ? `🟡 **Fallback Log** (<#${serverConfig.logModChannel || serverConfig.logChannel}>)`
      : '⚪ *Belum Dikonfigurasi*';

  // Status Modul 11: Menfess 3.0
  const isConfessActive = Boolean(serverConfig.confessionEnabled && serverConfig.confessionChannel);
  const confessStatus = isConfessActive
    ? `🟢 **Aktif** (<#${serverConfig.confessionChannel}>)`
    : serverConfig.confessionChannel
      ? `🟡 **Nonaktif** (<#${serverConfig.confessionChannel}>)`
      : '⚪ *Belum Dikonfigurasi*';

  // Status Modul 12: Random Chat Drop 2.0
  const isChatDropActive = Boolean(serverConfig.chatDropEnabled);
  const chatDropStatus = isChatDropActive
    ? `🟢 **Aktif** (Tiap \`${serverConfig.chatDropInterval || 35}\` pesan)`
    : '⚪ *Belum Diaktifkan*';

  // Hitung Skor Kelengkapan Setup
  const moduleChecks = [
    isTicketActive,
    isWelcomeActive,
    isLeaveActive,
    isVerifyActive,
    isVoiceActive,
    isSugActive,
    isGameEnabled,
    isSecActive,
    isLogActive,
    isReportActive,
    isConfessActive,
    isChatDropActive,
  ];
  const activeCount = moduleChecks.filter(Boolean).length;
  const totalCount = moduleChecks.length;
  const percentage = Math.round((activeCount / totalCount) * 100);
  const filledBlocks = Math.round((percentage / 100) * 10);
  const emptyBlocks = 10 - filledBlocks;
  const progressBar = '🟩'.repeat(filledBlocks) + '⬛'.repeat(emptyBlocks);

  let readinessBadge = '🔴 Setup Dasar (Banyak fitur belum aktif)';
  if (percentage >= 75) {
    readinessBadge = '🟢 Server Optimal & Terproteksi Penuh';
  } else if (percentage >= 50) {
    readinessBadge = '🔵 Konfigurasi Sebagian Siap';
  } else if (percentage >= 25) {
    readinessBadge = '🟡 Sedang Dikonfigurasi';
  }

  const pingText = client && client.ws ? `${client.ws.ping}ms` : 'Online';

  const embed = new EmbedBuilder()
    .setColor(percentage >= 75 ? config.colors.success : (config.colors.primary || '#5865F2'))
    .setTitle(`⚙️ Pusat Kontrol & Navigasi Setup — ${guild.name}`)
    .setDescription(
      `Selamat datang di **Pusat Pengaturan Utama Server**!\n` +
      `Gunakan dashboard ini untuk memantau status kesiapan bot dan mengonfigurasi seluruh fitur server secara terpadu melalui menu navigasi di bawah.`
    )
    .addFields(
      {
        name: '📊 Indikator Kesiapan Server',
        value:
          `• **Kelengkapan Fitur:** **${activeCount}** dari **${totalCount}** Modul Aktif (**${percentage}%**)\n` +
          `• **Status:** ${readinessBadge}\n` +
          `• **Progress:** ${progressBar} **${percentage}%**`,
        inline: false,
      },
      {
        name: '🚀 Modul Komunitas, Hiburan & Layanan',
        value:
          `• 🎫 **Tiket Bantuan:** ${ticketStatus}\n` +
          `• 👋 **Pesan Sambutan:** ${welcomeStatus}\n` +
          `• 🚪 **Pesan Perpisahan:** ${leaveStatus}\n` +
          `• 🎙️ **Temp Voice VC:** ${voiceStatus}\n` +
          `• 💡 **Kritik & Saran:** ${sugDetail}\n` +
          `• 💌 **Menfess 3.0:** ${confessStatus}\n` +
          `• 🎁 **Chat Drop 2.0:** ${chatDropStatus}\n` +
          `• 🎮 **Fitur Mini-Game:** ${gameStatus}`,
        inline: false,
      },
      {
        name: '🛡️ Modul Keamanan, Akses & Audit',
        value:
          `• ✅ **Verifikasi Member:** ${verifyStatus}\n` +
          `• 🚨 **Laporan Pengaduan:** ${reportStatus}\n` +
          `• 🛡️ **Proteksi Keamanan:** ${secStatus}\n` +
          `• 📝 **Log Audit & History:** ${logStatus}`,
        inline: false,
      },
      {
        name: 'ℹ️ Informasi Server & Bot',
        value:
          `• **Server:** \`${guild.name}\` (\`${guild.id}\`)\n` +
          `• **Total Anggota:** 👥 \`${guild.memberCount.toLocaleString()}\` member\n` +
          `• **Latensi Bot:** ⚡ \`${pingText}\` • **Database:** 💾 \`Tersinkronisasi Real-Time\``,
        inline: false,
      }
    )
    .setThumbnail(guild.iconURL({ dynamic: true }))
    .setFooter({
      text: `${guild.name} • Pilih menu di bawah untuk mulai mengonfigurasi modul`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();

  // Komponen 1: Dropdown Navigasi
  const navRow = buildNavigationRow('main');

  // Komponen 2: Baris Tombol Aksi Cepat
  const buttonRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('setup_btn_refresh')
      .setLabel('Segarkan Status')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄'),
    new ButtonBuilder()
      .setCustomId('setup_btn_guide')
      .setLabel('Panduan Cepat')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('📖'),
    new ButtonBuilder()
      .setCustomId('panel_btn_close')
      .setLabel('Tutup Panel')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('✖️')
  );

  return {
    embed,
    components: [navRow, buttonRow],
  };
}

module.exports = {
  buildMainSetupDashboard,
  buildNavigationRow,
};
