const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
  EmbedBuilder,
} = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildMainSetupDashboard } = require('../../utils/mainSetupDashboard.js');
const { buildQuickSetupDashboard, executeQuickSetup } = require('../../utils/quickSetupManager.js');
const { spawnChatDrop } = require('../../utils/chatDropManager.js');
const { buildChatDropDashboard } = require('../../utils/chatDropDashboard.js');
const { deployOrRefreshPanel } = require('../../utils/confessionManager.js');
const { buildConfessionDashboard } = require('../../utils/confessionDashboard.js');
const { buildWelcomeDashboard } = require('../../utils/welcomeDashboard.js');
const { buildLeaveDashboard } = require('../../utils/leaveDashboard.js');
const { buildTicketDashboard, generateTicketPanel } = require('../../utils/ticketDashboard.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');
const { createPanel, buildStudioDashboard } = require('../../utils/reactionRoleManager.js');
const { buildReportSetupDashboard } = require('../../utils/reportDashboard.js');
const { buildLevelDashboard } = require('../../utils/levelDashboard.js');
const { buildGameDashboard } = require('../../utils/gameDashboard.js');
const { buildSuggestionDashboard } = require('../../utils/suggestionDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Pusat Kontrol Setup Seluruh Fitur Server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    // 0. QUICK SETUP (1-KLIK WIZARD)
    .addSubcommand((sub) =>
      sub
        .setName('quick')
        .setDescription('⚡ Wizard 1-Klik untuk setup server baru maupun konfigurasi cepat bot!')
        .addStringOption((opt) =>
          opt
            .setName('preset')
            .setDescription('Langsung jalankan preset tertentu (kosongkan untuk buka menu wizard)')
            .addChoices(
              { name: '🏘️ Komunitas & Hangout (Buat Channel + Semua Fitur)', value: 'community' },
              { name: '🎮 Gaming & Party Server (Arcade + Voice Hub)', value: 'gaming' },
              { name: '🛡️ Keamanan & Anti-Raid Maksimal', value: 'security' },
              { name: '⚡ Setup Bot Saja (Tanpa Buat Channel Baru)', value: 'bot_only' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('menu')
        .setDescription('Buka Pusat Navigasi Konfigurasi Server (Mode Member & Admin)')
        .addStringOption((opt) =>
          opt
            .setName('tampilan')
            .setDescription('Pilih mode tampilan panel (Otomatis menyesuaikan izin Anda)')
            .setRequired(false)
            .addChoices(
              { name: '👥 Mode Member', value: 'member' },
              { name: '👑 Mode Admin', value: 'admin' }
            )
        )
    )
    // 1. DASHBOARD
    .addSubcommand((sub) =>
      sub
        .setName('dashboard')
        .setDescription('Buka Pusat Navigasi Kontrol Setup Utama Server')
    )
    // 2. WELCOME
    .addSubcommand((sub) =>
      sub
        .setName('welcome')
        .setDescription('Panel Pengaturan Sambutan (Welcome) Member dengan Embed Modern & Banner')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Saluran tempat pesan sambutan (welcome) dikirimkan')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
    )
    // 3. LEAVE
    .addSubcommand((sub) =>
      sub
        .setName('leave')
        .setDescription('Panel Pengaturan Perpisahan (Leave) Member dengan Embed Modern & Banner')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Saluran tempat pesan perpisahan (leave) dikirimkan')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
    )
    // 4. TICKET
    .addSubcommand((sub) =>
      sub
        .setName('ticket')
        .setDescription('Panel Kontrol & Pengaturan Sistem Tiket Bantuan Interaktif')
        .addChannelOption((opt) => opt.setName('channel').setDescription('Saluran tempat panel tiket dipasang').addChannelTypes(ChannelType.GuildText).setRequired(false))
        .addChannelOption((opt) => opt.setName('kategori').setDescription('Kategori tempat saluran tiket baru dibuat').addChannelTypes(ChannelType.GuildCategory).setRequired(false))
        .addRoleOption((opt) => opt.setName('role_staff').setDescription('Role staf yang menangani tiket').setRequired(false))
        .addBooleanOption((opt) => opt.setName('pasang_langsung').setDescription('Kirim/pasang panel tiket langsung ke saluran setelah disimpan?').setRequired(false))
    )
    // 5. VOICE
    .addSubcommand((sub) =>
      sub
        .setName('voice')
        .setDescription('Panel Kontrol & Pengaturan Voice Chat Pribadi (Join-To-Create)')
        .addBooleanOption((opt) => opt.setName('buat_otomatis').setDescription('Langsung buatkan Kategori dan Channel Hub pembuat voice otomatis').setRequired(false))
        .addChannelOption((opt) => opt.setName('hub_channel').setDescription('Channel Voice yang diklik member untuk membuat room pribadi').addChannelTypes(ChannelType.GuildVoice).setRequired(false))
        .addChannelOption((opt) => opt.setName('kategori').setDescription('Kategori tempat room baru ditempatkan').addChannelTypes(ChannelType.GuildCategory).setRequired(false))
    )
    // 7. REACTIONROLE
    .addSubcommand((sub) =>
      sub
        .setName('reactionrole')
        .setDescription('Panel Kontrol & Studio Desain Reaction Roles (Tombol, Menu & Emoji)')
        .addChannelOption((opt) => opt.setName('channel').setDescription('Saluran tempat panel dipasang').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(false))
        .addStringOption((opt) => opt.setName('judul').setDescription('Judul utama panel embed').setRequired(false))
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('Tampilan komponen role')
            .addChoices(
              { name: '🔘 Tombol Interaktif (Button Roles - Rekomendasi)', value: 'button' },
              { name: '🔽 Menu Dropdown (Select Menu Roles)', value: 'menu' },
              { name: '✨ Reaksi Emoji Klasik (Emoji Reactions)', value: 'reaction' }
            )
            .setRequired(false)
        )
    )
    // 8. REPORT
    .addSubcommand((sub) =>
      sub
        .setName('report')
        .setDescription('Panel Kontrol & Konfigurasi Sistem Laporan Pengaduan Terpadu')
        .addChannelOption((opt) => opt.setName('saluran').setDescription('Saluran khusus tempat semua laporan dikirimkan').addChannelTypes(ChannelType.GuildText).setRequired(false))
        .addRoleOption((opt) => opt.setName('role_staf').setDescription('Role staf khusus yang menangani laporan').setRequired(false))
        .addBooleanOption((opt) => opt.setName('auto_thread').setDescription('Buat thread investigasi rahasia otomatis?').setRequired(false))
        .addBooleanOption((opt) => opt.setName('notifikasi_dm').setDescription('Kirimkan notifikasi ke DM pelapor?').setRequired(false))
        .addBooleanOption((opt) => opt.setName('ping_staf').setDescription('Sebut role staf ketika ada laporan masuk?').setRequired(false))
    )
    // 9. SUGGESTION
    .addSubcommand((sub) =>
      sub
        .setName('suggestion')
        .setDescription('Konfigurasi sistem kritik, saran, voting publik, review staf, dan auto-thread')
        .addChannelOption((opt) => opt.setName('form_channel').setDescription('Saluran panel formulir saran').addChannelTypes(ChannelType.GuildText).setRequired(false))
        .addChannelOption((opt) => opt.setName('vote_channel').setDescription('Saluran tempat voting publik').addChannelTypes(ChannelType.GuildText).setRequired(false))
        .addChannelOption((opt) => opt.setName('staff_channel').setDescription('Saluran tinjauan staf').addChannelTypes(ChannelType.GuildText).setRequired(false))
        .addRoleOption((opt) => opt.setName('role_staf').setDescription('Role pengelola saran').setRequired(false))
        .addBooleanOption((opt) => opt.setName('auto_thread').setDescription('Otomatis buat thread diskusi?').setRequired(false))
        .addBooleanOption((opt) => opt.setName('langsung_voting').setDescription('Langsung publikasikan tanpa review staf?').setRequired(false))
        .addBooleanOption((opt) => opt.setName('izinkan_anonim').setDescription('Izinkan pengiriman saran secara anonim?').setRequired(false))
    )
    // 10. LEVEL
    .addSubcommand((sub) =>
      sub
        .setName('level')
        .setDescription('Panel Kontrol & Pengaturan Sistem Leveling, Role Rewards, & XP Chat/Voice')
        .addBooleanOption((opt) => opt.setName('aktif').setDescription('Aktifkan atau nonaktifkan sistem level server').setRequired(false))
        .addChannelOption((opt) => opt.setName('saluran_pengumuman').setDescription('Saluran khusus notifikasi level up').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(false))
        .addStringOption((opt) =>
          opt
            .setName('mode_pengumuman')
            .setDescription('Lokasi pengiriman pengumuman level up')
            .setRequired(false)
            .addChoices(
              { name: '💬 Saluran Tempat Pesan Dikirim (Current)', value: 'current' },
              { name: '📢 Saluran Pengumuman Khusus', value: 'channel' },
              { name: '📩 Pesan Langsung (Direct Message / DM)', value: 'dm' },
              { name: '🔕 Hening (Tanpa Notifikasi)', value: 'none' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('format_tampilan')
            .setDescription('Format visual tampilan level up')
            .setRequired(false)
            .addChoices(
              { name: '🖼️ Kartu Canvas Modern (Gambar Grafis Mewah)', value: 'card' },
              { name: '🌟 Discord Rich Embed (Thumbnail & Aksen)', value: 'embed' },
              { name: '📝 Pesan Teks Sederhana', value: 'text' }
            )
        )
        .addBooleanOption((opt) => opt.setName('voice_xp').setDescription('Aktifkan perolehan XP saat aktif di Voice Channel').setRequired(false))
    )
    // 11. GAMES
    .addSubcommand((sub) =>
      sub
        .setName('games')
        .setDescription('Buka Panel Pengaturan Game & Pembatasan Saluran Khusus Mini-Game')
    )
    // 12. STARBOARD
    .addSubcommand((sub) =>
      sub
        .setName('starboard')
        .setDescription('⭐ Atur papan sorotan pesan populer (Starboard)')
        .addStringOption((opt) =>
          opt
            .setName('aksi')
            .setDescription('Pilih aksi Starboard')
            .addChoices(
              { name: '✅ Aktifkan / Atur Channel', value: 'set' },
              { name: '🔴 Matikan Starboard', value: 'off' },
              { name: '📊 Lihat Status', value: 'status' }
            )
            .setRequired(true)
        )
        .addChannelOption((opt) =>
          opt.setName('channel').setDescription('Channel tujuan Starboard (wajib untuk aksi Aktifkan)').addChannelTypes(ChannelType.GuildText).setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt.setName('threshold').setDescription('Minimal jumlah bintang (default: 3)').setMinValue(1).setMaxValue(50).setRequired(false)
        )
        .addStringOption((opt) => opt.setName('emoji').setDescription('Emoji reaksi (default: ⭐)').setRequired(false))
        .addBooleanOption((opt) => opt.setName('selfstar').setDescription('Izinkan bintang ke pesan sendiri? (default: false)').setRequired(false))
    )
    // 13. CHATDROP
    .addSubcommand((sub) =>
      sub
        .setName('chatdrop')
        .setDescription('🎁 Buka Panel Interaktif Random Chat Drop (atau jalankan aksi cepat)')
        .addStringOption((opt) =>
          opt
            .setName('aksi')
            .setDescription('Aksi opsional (kosongkan untuk membuka Panel Pengaturan Interaktif)')
            .addChoices(
              { name: '🎛️ Buka Panel Interaktif (Default)', value: 'panel' },
              { name: '✅ Aktifkan Chat Drop', value: 'on' },
              { name: '🔴 Matikan Chat Drop', value: 'off' },
              { name: '🎁 Jatuhkan Peti Sekarang', value: 'spawn' },
              { name: '📊 Lihat Status', value: 'status' }
            )
            .setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt.setName('interval').setDescription('Jumlah pesan sebelum peti muncul (default: 35)').setMinValue(10).setMaxValue(500).setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt.setName('cooldown').setDescription('Jeda antar drop dalam detik (default: 600)').setMinValue(60).setMaxValue(7200).setRequired(false)
        )
        .addChannelOption((opt) =>
          opt.setName('channel').setDescription('Batasi 1 channel tertentu (kosongkan = semua channel aktif)').addChannelTypes(ChannelType.GuildText).setRequired(false)
        )
    )
    // 14. CONFESSION / MENFESS
    .addSubcommand((sub) =>
      sub
        .setName('confession')
        .setDescription('💌 Buka Panel Interaktif Menfess / Confession (atau jalankan aksi cepat)')
        .addStringOption((opt) =>
          opt
            .setName('aksi')
            .setDescription('Aksi opsional (kosongkan untuk membuka Panel Pengaturan Interaktif)')
            .addChoices(
              { name: '🎛️ Buka Panel Pengaturan Interaktif (Default)', value: 'dashboard' },
              { name: '✅ Aktifkan / Atur Channel', value: 'set' },
              { name: '📌 Pasang Panel Tombol Menfess', value: 'panel' },
              { name: '🔴 Matikan Menfess', value: 'off' },
              { name: '⛔ Blokir Member', value: 'ban' },
              { name: '🔓 Buka Blokir Member', value: 'unban' },
              { name: '📊 Lihat Status', value: 'status' }
            )
            .setRequired(false)
        )
        .addChannelOption((opt) =>
          opt.setName('channel').setDescription('Channel Feed Menfess (tempat pesan tampil)').addChannelTypes(ChannelType.GuildText).setRequired(false)
        )
        .addChannelOption((opt) =>
          opt.setName('panel_channel').setDescription('Channel khusus Panel Kirim agar terpisah dari Feed (opsional)').addChannelTypes(ChannelType.GuildText).setRequired(false)
        )
        .addChannelOption((opt) =>
          opt.setName('log_channel').setDescription('Channel privat staf untuk log pengirim asli').addChannelTypes(ChannelType.GuildText).setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt.setName('cooldown').setDescription('Cooldown kirim menfess baru dalam detik (default: 60)').setMinValue(5).setMaxValue(3600).setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt.setName('cooldown_balas').setDescription('Cooldown balas anonim dalam detik (default: 15)').setMinValue(3).setMaxValue(3600).setRequired(false)
        )
        .addBooleanOption((opt) => opt.setName('izinkan_balas').setDescription('Izinkan Balas Anonim di Thread? (default: true)').setRequired(false))
        .addUserOption((opt) => opt.setName('user').setDescription('Member target (untuk aksi Blokir / Buka Blokir)').setRequired(false))
    ),

  async execute(interaction, client) {
    const subcommand = interaction.options.getSubcommand();

    // ==========================================
    // 0. QUICK SETUP (1-KLIK WIZARD)
    // ==========================================
    if (subcommand === 'quick') {
      const presetKey = interaction.options.getString('preset');

      if (!presetKey) {
        const dash = buildQuickSetupDashboard(interaction.guild);
        return interaction.reply({
          embeds: [dash.embed],
          components: dash.components,
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const result = await executeQuickSetup(interaction.guild, presetKey);
      if (!result.success) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Quick Setup Gagal', result.error)],
        });
      }

      const reportEmbed = new EmbedBuilder()
        .setColor('#10B981')
        .setTitle(`✅ Quick Setup Selesai • ${result.preset.name}`)
        .setDescription(`Konfigurasi cepat untuk **${interaction.guild.name}** berhasil diterapkan!`)
        .addFields(
          { name: '🚀 Fitur yang Diaktifkan', value: result.enabledFeatures.join('\n').substring(0, 1000) || '-', inline: false },
          ...(result.createdItems.length > 0
            ? [{ name: `✨ Dibuat Baru (${result.createdItems.length})`, value: result.createdItems.join(', ').substring(0, 1000), inline: false }]
            : []),
          ...(result.reusedItems.length > 0
            ? [{ name: `♻️ Menggunakan yang Sudah Ada (${result.reusedItems.length})`, value: result.reusedItems.join(', ').substring(0, 1000), inline: false }]
            : []),
          { name: '📌 Langkah Berikutnya', value: result.nextSteps, inline: false }
        )
        .setFooter({ text: 'Quick Setup Wizard • Aman & Anti-Duplikasi' })
        .setTimestamp();

      return interaction.editReply({ embeds: [reportEmbed] });
    }

    // ==========================================
    // 0b. SUBCOMMAND: MENU (NAVIGASI TERPADU)
    // ==========================================
    if (subcommand === 'menu') {
      const tampilan = interaction.options.getString('tampilan') || 'auto';
      const { buildSetupNavigation } = require('../../utils/featureNavigation.js');
      const nav = buildSetupNavigation(interaction.guild, interaction.member, tampilan);
      return interaction.reply({
        embeds: [nav.embed],
        components: nav.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 1. DASHBOARD
    // ==========================================
    if (subcommand === 'dashboard') {
      const dashboard = buildMainSetupDashboard(interaction.guildId, interaction.guild, client);
      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 2. WELCOME
    // ==========================================
    if (subcommand === 'welcome') {
      const channel = interaction.options.getChannel('channel');
      if (channel) {
        updateServerConfig(interaction.guildId, {
          welcomeChannel: channel.id,
          welcomeEnabled: true,
        });
      }
      const dashboard = buildWelcomeDashboard(interaction.guildId, interaction.guild);
      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 3. LEAVE
    // ==========================================
    if (subcommand === 'leave') {
      const channel = interaction.options.getChannel('channel');
      if (channel) {
        updateServerConfig(interaction.guildId, {
          leaveChannel: channel.id,
          leaveEnabled: true,
        });
      }
      const dashboard = buildLeaveDashboard(interaction.guildId, interaction.guild);
      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 4. TICKET
    // ==========================================
    if (subcommand === 'ticket') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const targetChannel = interaction.options.getChannel('channel');
      const category = interaction.options.getChannel('kategori');
      const staffRole = interaction.options.getRole('role_staff');
      const autoDeploy = interaction.options.getBoolean('pasang_langsung');

      const updates = {};
      if (targetChannel) updates.ticketPanelChannel = targetChannel.id;
      if (category) updates.ticketCategory = category.id;
      if (staffRole) updates.ticketStaffRole = staffRole.id;

      if (Object.keys(updates).length > 0) {
        updateServerConfig(interaction.guildId, updates);
      }

      let deployedNotice = '';
      if (autoDeploy) {
        const cfg = getServerConfig(interaction.guildId);
        const deployChanId = cfg.ticketPanelChannel || (targetChannel ? targetChannel.id : null);
        if (deployChanId) {
          const deployChan = interaction.guild.channels.cache.get(deployChanId);
          if (deployChan && deployChan.isTextBased()) {
            try {
              const livePanel = generateTicketPanel(interaction.guildId, interaction.guild);
              await deployChan.send({
                embeds: [livePanel.embed],
                components: livePanel.components,
              });
              deployedNotice = `\n\n🚀 **Panel tiket berhasil dipasang ke saluran <#${deployChan.id}>!**`;
            } catch (deployErr) {
              console.error('[TICKET DEPLOY ERROR]', deployErr);
              deployedNotice = `\n\n⚠️ Gagal mengirim panel ke <#${deployChanId}>: ${deployErr.message}`;
            }
          }
        }
      }

      const dashboard = buildTicketDashboard(interaction.guildId, interaction.guild);
      if (deployedNotice) {
        dashboard.embed.setDescription(dashboard.embed.data.description + deployedNotice);
      }

      return interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // ==========================================
    // 5. VOICE
    // ==========================================
    if (subcommand === 'voice') {
      const autoSetup = interaction.options.getBoolean('buat_otomatis');
      const hubChannel = interaction.options.getChannel('hub_channel');
      const category = interaction.options.getChannel('kategori');

      if (autoSetup) {
        try {
          const newCategory = await interaction.guild.channels.create({
            name: '🔊 VOICE PRIBADI',
            type: ChannelType.GuildCategory,
          });

          const newHub = await interaction.guild.channels.create({
            name: '➕ Buat Voice Pribadi',
            type: ChannelType.GuildVoice,
            parent: newCategory.id,
          });

          updateServerConfig(interaction.guildId, {
            tempVoiceMasterChannel: newHub.id,
            tempVoiceCategory: newCategory.id,
            tempVoiceEnabled: true,
          });
        } catch (err) {
          console.error('[AUTO SETUP VOICE ERROR]', err);
        }
      } else {
        const updates = {};
        if (hubChannel) updates.tempVoiceMasterChannel = hubChannel.id;
        if (category) updates.tempVoiceCategory = category.id;
        if (Object.keys(updates).length > 0) {
          updates.tempVoiceEnabled = true;
          updateServerConfig(interaction.guildId, updates);
        }
      }

      const dashboard = buildVoiceDashboard(interaction.guildId, interaction.guild);
      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 7. REACTIONROLE
    // ==========================================
    if (subcommand === 'reactionrole') {
      const targetChannel = interaction.options.getChannel('channel') || interaction.channel;
      const title = interaction.options.getString('judul') || '🎭 Ambil Role Server';
      const mode = interaction.options.getString('mode') || 'button';

      const panel = createPanel(interaction.guildId, {
        channelId: targetChannel.id,
        title,
        description: 'Pilih role yang Anda inginkan di bawah ini untuk mendapatkan notifikasi dan akses saluran khusus.',
        mode,
        type: 'toggle',
        color: '#5865F2',
      });

      const { studioEmbed, previewEmbed, components } = buildStudioDashboard(panel, interaction.guild);
      return interaction.reply({
        embeds: [studioEmbed, previewEmbed],
        components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 8. REPORT
    // ==========================================
    if (subcommand === 'report') {
      const reportChan = interaction.options.getChannel('saluran');
      const staffRole = interaction.options.getRole('role_staf');
      const autoThread = interaction.options.getBoolean('auto_thread');
      const notifDm = interaction.options.getBoolean('notifikasi_dm');
      const pingStaf = interaction.options.getBoolean('ping_staf');

      const updates = {};
      if (reportChan) updates.reportChannel = reportChan.id;
      if (staffRole) updates.reportStaffRole = staffRole.id;
      if (autoThread !== null) updates.reportAutoThread = autoThread;
      if (notifDm !== null) updates.reportNotifyReporter = notifDm;
      if (pingStaf !== null) updates.reportPingStaff = pingStaf;

      if (Object.keys(updates).length > 0) {
        updateServerConfig(interaction.guildId, updates);
      }

      const dashboard = buildReportSetupDashboard(interaction.guildId, interaction.guild);
      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 9. SUGGESTION
    // ==========================================
    if (subcommand === 'suggestion') {
      const formChan = interaction.options.getChannel('form_channel');
      const voteChan = interaction.options.getChannel('vote_channel');
      const staffChan = interaction.options.getChannel('staff_channel');
      const staffRole = interaction.options.getRole('role_staf');
      const autoThread = interaction.options.getBoolean('auto_thread');
      const directVoting = interaction.options.getBoolean('langsung_voting');
      const allowAnon = interaction.options.getBoolean('izinkan_anonim');

      const updates = {};
      if (formChan) updates.suggestionFormChannel = formChan.id;
      if (voteChan) updates.suggestionChannel = voteChan.id;
      if (staffChan) updates.suggestionStaffChannel = staffChan.id;
      if (staffRole) updates.suggestionStaffRole = staffRole.id;
      if (autoThread !== null) updates.suggestionAutoThread = autoThread;
      if (directVoting !== null) updates.suggestionDirectVoting = directVoting;
      if (allowAnon !== null) updates.suggestionAllowAnonymous = allowAnon;

      if (Object.keys(updates).length > 0) {
        updateServerConfig(interaction.guildId, updates);
      }

      const dashboard = buildSuggestionDashboard(interaction.guildId, interaction.guild);
      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 10. LEVEL
    // ==========================================
    if (subcommand === 'level') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const enabled = interaction.options.getBoolean('aktif');
      const announceChannel = interaction.options.getChannel('saluran_pengumuman');
      const announceMode = interaction.options.getString('mode_pengumuman');
      const displayFormat = interaction.options.getString('format_tampilan');
      const voiceXp = interaction.options.getBoolean('voice_xp');

      const updates = {};
      if (enabled !== null) updates.levelingEnabled = enabled;
      if (announceChannel) updates.levelChannel = announceChannel.id;
      if (announceMode) updates.levelNotifyMode = announceMode;
      if (displayFormat) updates.levelDisplayFormat = displayFormat;
      if (voiceXp !== null) updates.levelVoiceXpEnabled = voiceXp;

      if (Object.keys(updates).length > 0) {
        updateServerConfig(interaction.guildId, updates);
      }

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // ==========================================
    // 11. GAMES
    // ==========================================
    if (subcommand === 'games') {
      const dashboard = buildGameDashboard(interaction.guildId, interaction.guild);
      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 12. STARBOARD
    // ==========================================
    if (subcommand === 'starboard') {
      const aksi = interaction.options.getString('aksi');
      const guildId = interaction.guildId;

      if (aksi === 'set') {
        const channel = interaction.options.getChannel('channel');
        if (!channel) {
          return interaction.reply({
            embeds: [BotEmbed.error('Channel Diperlukan', 'Pilih opsi `channel` tujuan Starboard saat mengaktifkan fitur ini.')],
            flags: MessageFlags.Ephemeral,
          });
        }
        const threshold = interaction.options.getInteger('threshold') || 3;
        const emoji = (interaction.options.getString('emoji') || '⭐').trim();
        const selfStar = interaction.options.getBoolean('selfstar') ?? false;

        updateServerConfig(guildId, {
          starboardEnabled: true,
          starboardChannel: channel.id,
          starboardThreshold: threshold,
          starboardEmoji: emoji,
          starboardSelfStar: selfStar,
        });

        return interaction.reply({
          embeds: [
            BotEmbed.success(
              '⭐ Starboard Berhasil Diaktifkan',
              `Pesan dengan minimal **${threshold}x ${emoji}** akan otomatis tampil di <#${channel.id}>.\n• **Self-Star:** ${selfStar ? 'Diizinkan' : 'Tidak diizinkan'}`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (aksi === 'off') {
        updateServerConfig(guildId, { starboardEnabled: false });
        return interaction.reply({
          embeds: [BotEmbed.info('Starboard Dinonaktifkan', 'Sistem Starboard telah dimatikan untuk server ini.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const cfg = getServerConfig(guildId);
      return interaction.reply({
        embeds: [
          BotEmbed.info(
            '⭐ Status Konfigurasi Starboard',
            `• **Status:** ${cfg.starboardEnabled ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
            `• **Channel:** ${cfg.starboardChannel ? `<#${cfg.starboardChannel}>` : '`Belum diatur`'}\n` +
            `• **Ambang Batas:** \`${cfg.starboardThreshold || 3}x\` ${cfg.starboardEmoji || '⭐'}\n` +
            `• **Self-Star:** ${cfg.starboardSelfStar ? 'Diizinkan' : 'Tidak diizinkan'}`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 13. CHATDROP
    // ==========================================
    if (subcommand === 'chatdrop') {
      const aksi = interaction.options.getString('aksi') || 'panel';
      const guildId = interaction.guildId;

      if (aksi === 'panel') {
        const dash = buildChatDropDashboard(guildId, interaction.guild);
        return interaction.reply({
          embeds: [dash.embed],
          components: dash.components,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (aksi === 'on') {
        const interval = interaction.options.getInteger('interval') || 35;
        const cooldown = interaction.options.getInteger('cooldown') || 600;
        const channel = interaction.options.getChannel('channel');

        updateServerConfig(guildId, {
          chatDropEnabled: true,
          chatDropInterval: interval,
          chatDropCooldownSec: cooldown,
          chatDropChannels: channel ? [channel.id] : [],
        });

        return interaction.reply({
          embeds: [
            BotEmbed.success(
              '🎁 Random Chat Drop Diaktifkan!',
              `Peti harta karun acak akan muncul setiap **${interval} pesan** (cooldown **${Math.floor(cooldown / 60)} menit**).\n` +
              `• **Target Saluran:** ${channel ? `<#${channel.id}>` : 'Semua channel teks aktif'}`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (aksi === 'off') {
        updateServerConfig(guildId, { chatDropEnabled: false });
        return interaction.reply({
          embeds: [BotEmbed.info('Random Chat Drop Dimatikan', 'Event peti harta karun acak telah dinonaktifkan.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (aksi === 'spawn') {
        await interaction.reply({ content: '🎁 Menjatuhkan peti harta karun di channel ini...', flags: MessageFlags.Ephemeral });
        await spawnChatDrop(interaction.channel, guildId, 60);
        return;
      }

      const cfg = getServerConfig(guildId);
      const chanText = cfg.chatDropChannels?.length > 0 ? cfg.chatDropChannels.map((id) => `<#${id}>`).join(', ') : 'Semua channel teks aktif';
      return interaction.reply({
        embeds: [
          BotEmbed.info(
            '🎁 Status Random Chat Drop',
            `• **Status:** ${cfg.chatDropEnabled ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
            `• **Interval Pesan:** \`${cfg.chatDropInterval || 35} pesan\`\n` +
            `• **Cooldown:** \`${cfg.chatDropCooldownSec || 600} detik\`\n` +
            `• **Target Saluran:** ${chanText}`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 14. CONFESSION / MENFESS
    // ==========================================
    if (subcommand === 'confession') {
      const aksi = interaction.options.getString('aksi') || 'dashboard';
      const guildId = interaction.guildId;

      if (aksi === 'dashboard') {
        const dash = buildConfessionDashboard(guildId, interaction.guild);
        return interaction.reply({
          embeds: [dash.embed],
          components: dash.components,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (aksi === 'set') {
        const channel = interaction.options.getChannel('channel');
        if (!channel) {
          return interaction.reply({
            embeds: [BotEmbed.error('Channel Diperlukan', 'Pilih opsi `channel` publik Menfess saat mengaktifkan fitur ini.')],
            flags: MessageFlags.Ephemeral,
          });
        }
        const panelChannel = interaction.options.getChannel('panel_channel');
        const logChannel = interaction.options.getChannel('log_channel');
        const cooldown = interaction.options.getInteger('cooldown') || 60;
        const replyCooldown = interaction.options.getInteger('cooldown_balas') || 15;
        const allowReplies = interaction.options.getBoolean('izinkan_balas') ?? true;

        updateServerConfig(guildId, {
          confessionEnabled: true,
          confessionChannel: channel.id,
          confessionPanelChannel: panelChannel ? panelChannel.id : null,
          confessionLogChannel: logChannel ? logChannel.id : null,
          confessionCooldownSec: cooldown,
          confessionReplyCooldownSec: replyCooldown,
          confessionAllowReplies: allowReplies,
        });

        return interaction.reply({
          embeds: [
            BotEmbed.success(
              '💌 Sistem Menfess Berhasil Diaktifkan!',
              `• **Channel Feed Menfess:** <#${channel.id}>\n` +
              `• **Channel Panel Kirim:** ${panelChannel ? `<#${panelChannel.id}> *(Terpisah)*` : '`Ikut Channel Feed`'}\n` +
              `• **Log Rahasia Staf:** ${logChannel ? `<#${logChannel.id}>` : '`Tidak diatur`'}\n` +
              `• **Cooldown Kirim / Balas:** \`${cooldown}d\` / \`${replyCooldown}d\`\n` +
              `• **Balas Anonim (Thread):** ${allowReplies ? '🟢 Aktif' : '🔴 Nonaktif'}\n\n` +
              `_Tips: Jalankan \`/setup confession\` untuk memasang panel 1-klik._`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (aksi === 'panel') {
        const deployed = await deployOrRefreshPanel(interaction.guild);
        if (!deployed.ok) {
          return interaction.reply({
            embeds: [BotEmbed.error('Gagal Memasang Panel', deployed.error)],
            flags: MessageFlags.Ephemeral,
          });
        }
        return interaction.reply({
          embeds: [
            BotEmbed.success(
              '📮 Panel Menfess Terpasang',
              `Panel interaktif Menfess berhasil dikirim ke <#${deployed.channel.id}>!\n🔗 [Lihat Panel](${deployed.message.url})`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (aksi === 'off') {
        updateServerConfig(guildId, { confessionEnabled: false });
        return interaction.reply({
          embeds: [BotEmbed.info('Menfess Dinonaktifkan', 'Sistem Menfess anonim telah dimatikan.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (aksi === 'ban' || aksi === 'unban') {
        const target = interaction.options.getUser('user');
        if (!target) {
          return interaction.reply({
            embeds: [BotEmbed.error('User Diperlukan', 'Pilih opsi `user` yang ingin diblokir atau dibuka blokirnya.')],
            flags: MessageFlags.Ephemeral,
          });
        }
        const cfg = getServerConfig(guildId);
        if (aksi === 'ban') {
          const banned = new Set(cfg.confessionBannedUsers || []);
          banned.add(target.id);
          updateServerConfig(guildId, { confessionBannedUsers: Array.from(banned) });
          return interaction.reply({
            embeds: [BotEmbed.warning('Member Diblokir dari Menfess', `${target} (\`${target.tag}\`) tidak dapat mengirim menfess lagi.`)],
            flags: MessageFlags.Ephemeral,
          });
        } else {
          const banned = (cfg.confessionBannedUsers || []).filter((id) => id !== target.id);
          updateServerConfig(guildId, { confessionBannedUsers: banned });
          return interaction.reply({
            embeds: [BotEmbed.success('Blokir Menfess Dibuka', `${target} (\`${target.tag}\`) dapat mengirim menfess kembali.`)],
            flags: MessageFlags.Ephemeral,
          });
        }
      }

      const cfg = getServerConfig(guildId);
      return interaction.reply({
        embeds: [
          BotEmbed.info(
            '💌 Status Sistem Menfess / Confession',
            `• **Status:** ${cfg.confessionEnabled ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
            `• **Channel Menfess:** ${cfg.confessionChannel ? `<#${cfg.confessionChannel}>` : '`Belum diatur`'}\n` +
            `• **Log Rahasia Staf:** ${cfg.confessionLogChannel ? `<#${cfg.confessionLogChannel}>` : '`Belum diatur`'}\n` +
            `• **Cooldown Kirim / Balas:** \`${cfg.confessionCooldownSec || 60} detik\` / \`${cfg.confessionReplyCooldownSec || 15} detik\`\n` +
            `• **User Diblokir:** \`${(cfg.confessionBannedUsers || []).length} akun\``
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
