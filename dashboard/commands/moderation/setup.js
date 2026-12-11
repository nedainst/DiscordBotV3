const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildMainSetupDashboard } = require('../../utils/mainSetupDashboard.js');
const { buildWelcomeDashboard } = require('../../utils/welcomeDashboard.js');
const { buildLeaveDashboard } = require('../../utils/leaveDashboard.js');
const { buildTicketDashboard, generateTicketPanel } = require('../../utils/ticketDashboard.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');
const {
  setupStatsTracker,
  updateStatsTracker,
  deleteStatsTracker,
  fetchGuildLiveStats,
  buildStatsTrackerEmbed,
  buildStatsTrackerButtons,
} = require('../../utils/serverStatsManager.js');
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
    // 6. STATS
    .addSubcommand((sub) =>
      sub
        .setName('stats')
        .setDescription('Kelola Server Status Tracker (Channel suara terkunci untuk statistik realtime)')
        .addStringOption((opt) =>
          opt
            .setName('tindakan')
            .setDescription('Pilih aksi tracker status')
            .setRequired(false)
            .addChoices(
              { name: '📊 Buka Panel Kontrol Tracker (Default)', value: 'panel' },
              { name: '🚀 Pasang Saluran Statistik Otomatis', value: 'setup' },
              { name: '🔄 Perbarui/Sinkronkan Angka Sekarang', value: 'update' },
              { name: '🗑️ Hapus Tracker & Saluran Statistik', value: 'delete' }
            )
        )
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
    ),

  async execute(interaction, client) {
    const subcommand = interaction.options.getSubcommand();

    // ==========================================
    // 0. SUBCOMMAND: MENU (NAVIGASI TERPADU)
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
    // 6. STATS
    // ==========================================
    if (subcommand === 'stats') {
      const tindakan = interaction.options.getString('tindakan') || 'panel';
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      try {
        if (tindakan === 'panel') {
          const liveStats = await fetchGuildLiveStats(interaction.guild);
          const embed = buildStatsTrackerEmbed(interaction.guild, liveStats);
          const components = buildStatsTrackerButtons();
          return interaction.editReply({ embeds: [embed], components });
        }

        if (tindakan === 'setup') {
          const res = await setupStatsTracker(interaction.guild);
          const liveStats = await fetchGuildLiveStats(interaction.guild);
          const embed = buildStatsTrackerEmbed(interaction.guild, liveStats);
          const components = buildStatsTrackerButtons();
          return interaction.editReply({
            content: `✅ **Berhasil:** ${res.message}`,
            embeds: [embed],
            components,
          });
        }

        if (tindakan === 'update') {
          const res = await updateStatsTracker(interaction.guild);
          const liveStats = await fetchGuildLiveStats(interaction.guild);
          const embed = buildStatsTrackerEmbed(interaction.guild, liveStats);
          const components = buildStatsTrackerButtons();
          return interaction.editReply({
            content: `🔄 **Pembaruan Selesai:** ${res.message}`,
            embeds: [embed],
            components,
          });
        }

        if (tindakan === 'delete') {
          const res = await deleteStatsTracker(interaction.guild);
          return interaction.editReply({
            content: `🗑️ **Tracker Dihapus:** ${res.message}`,
            embeds: [],
            components: [],
          });
        }
      } catch (err) {
        console.error('[STATS ERROR]', err);
        return interaction.editReply({
          embeds: [BotEmbed.error('Terjadi Kesalahan', `Gagal memproses Server Stats Tracker: ${err.message}`)],
        });
      }
      return;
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
  },
};
