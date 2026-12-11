const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildVerifyDashboard, generateLivePanel } = require('../../utils/verifyDashboard.js');
const VerifyIntelligence = require('../../utils/verifyIntelligence.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('verify')
    .setDescription('Sistem Verifikasi Tingkat Lanjut (Panel Setup, Konfigurasi & Analitik)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('menu')
        .setDescription('Buka Pusat Navigasi Verifikasi Interaktif (Mode Member & Admin)')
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
    .addSubcommand((sub) =>
      sub
        .setName('setup')
        .setDescription('Pasang panel verifikasi ke saluran atau inisialisasi pengaturan dasar')
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Saluran tempat pesan/panel tombol verifikasi akan dipasang')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
        .addRoleOption((opt) =>
          opt
            .setName('role')
            .setDescription('Role terverifikasi yang diberikan saat member berhasil lolos')
            .setRequired(false)
        )
        .addRoleOption((opt) =>
          opt
            .setName('role_unverified')
            .setDescription('Role unverified yang dicabut otomatis setelah lolos verifikasi')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('Metode verifikasi yang digunakan member')
            .setRequired(false)
            .addChoices(
              { name: '🖼️ Canvas Image Captcha (Tinggi / Anti-Bot Mutakhir)', value: 'image' },
              { name: '🎯 Emoji Match Picker (Mudah / 1-Klik Ponsel)', value: 'emoji' },
              { name: '➕ Hitungan Matematika (Soal Aritmatika Pintar)', value: 'math' },
              { name: '🔤 Kode Teks Acak (Ketik Ulang Alfanumerik)', value: 'text' },
              { name: '⚡ 1-Klik Langsung (Tanpa Tantangan)', value: 'direct' },
              { name: '📜 Persetujuan Rules Interaktif (Wajib Baca & Setuju)', value: 'rules' },
              { name: '✍️ Review Pendaftaran Staf (Antrean Manual Intake)', value: 'manual' }
            )
        )
        .addIntegerOption((opt) =>
          opt
            .setName('min_age_days')
            .setDescription('Batas minimal usia akun Discord dalam hari (Anti-Alt/Anti-Raid, contoh: 3)')
            .setMinValue(0)
            .setMaxValue(365)
            .setRequired(false)
        )
        .addChannelOption((opt) =>
          opt
            .setName('log_channel')
            .setDescription('Saluran log untuk mencatat aktivitas verifikasi masuk')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('pasang_langsung')
            .setDescription('Kirim panel verifikasi interaktif langsung ke saluran?')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('settings')
        .setDescription('Buka panel kontrol konfigurasi lengkap & parameter keamanan verifikasi')
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('Pilih metode verifikasi keamanan yang aktif')
            .setRequired(false)
            .addChoices(
              { name: '🖼️ Canvas Image Captcha (Tinggi / Anti-Bot Mutakhir)', value: 'image' },
              { name: '🎯 Emoji Match Picker (Mudah / 1-Klik Ponsel)', value: 'emoji' },
              { name: '➕ Hitungan Matematika (Soal Penjumlahan / Perkalian)', value: 'math' },
              { name: '🔤 Kode Teks Acak (Ketik Ulang Alfanumerik)', value: 'text' },
              { name: '⚡ 1-Klik Langsung (Tanpa Tantangan)', value: 'direct' },
              { name: '📜 Persetujuan Rules Interaktif (Wajib Baca & Setuju)', value: 'rules' },
              { name: '✍️ Review Pendaftaran Staf (Antrean Manual Intake)', value: 'manual' }
            )
        )
        .addRoleOption((opt) =>
          opt.setName('role').setDescription('Role yang diberikan saat lolos verifikasi').setRequired(false)
        )
        .addRoleOption((opt) =>
          opt.setName('role_unverified').setDescription('Role unverified yang dicabut otomatis').setRequired(false)
        )
        .addChannelOption((opt) =>
          opt.setName('channel').setDescription('Saluran tempat panel verifikasi dipasang').addChannelTypes(ChannelType.GuildText).setRequired(false)
        )
        .addChannelOption((opt) =>
          opt.setName('log_channel').setDescription('Saluran audit log pencatatan verifikasi').addChannelTypes(ChannelType.GuildText).setRequired(false)
        )
        .addChannelOption((opt) =>
          opt.setName('channel_antrean').setDescription('Saluran review pendaftaran manual untuk staf').addChannelTypes(ChannelType.GuildText).setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt.setName('min_trust_score').setDescription('Batas minimal Skor Kepercayaan akun Discord (0 = nonaktif, 1-100)').setMinValue(0).setMaxValue(100).setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt.setName('min_age_days').setDescription('Filter batas usia minimal akun Discord dalam hari').setMinValue(0).setMaxValue(365).setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt.setName('max_attempts').setDescription('Maksimal percobaan gagal sebelum lockout (1 - 5)').setMinValue(1).setMaxValue(5).setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt.setName('dm_welcome').setDescription('Kirim pesan sambutan otomatis via DM setelah verifikasi?').setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt.setName('pasang_langsung').setDescription('Kirim/perbarui panel langsung ke saluran setelah disimpan?').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('analytics')
        .setDescription('Tampilkan Dashboard Analitik, Rasio Kelulusan, & Deteksi Alt Akun Verifikasi')
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();
    const botMember = interaction.guild.members.me;

    // Subcommand: MENU (Navigasi Terpadu Member & Admin)
    if (subcommand === 'menu') {
      const tampilan = interaction.options.getString('tampilan') || 'auto';
      const { buildVerifyNavigation } = require('../../utils/featureNavigation.js');
      const nav = buildVerifyNavigation(interaction.guild, interaction.member, tampilan);
      return interaction.reply({
        embeds: [nav.embed],
        components: nav.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // Subcommand: ANALYTICS
    if (subcommand === 'analytics') {
      const embed = VerifyIntelligence.buildAnalyticsDashboard(interaction.guildId, interaction.guild);
      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // Subcommand: SETUP & SETTINGS
    const role = interaction.options.getRole('role');
    const unverifiedRole = interaction.options.getRole('role_unverified');
    const channel = interaction.options.getChannel('channel');
    const logChannel = interaction.options.getChannel('log_channel');
    const channelAntrean = interaction.options.getChannel('channel_antrean');
    const mode = interaction.options.getString('mode');
    const minTrustScore = interaction.options.getInteger('min_trust_score');
    const minAgeDays = interaction.options.getInteger('min_age_days');
    const maxAttempts = interaction.options.getInteger('max_attempts');
    const dmWelcome = interaction.options.getBoolean('dm_welcome');
    const autoDeploy = interaction.options.getBoolean('pasang_langsung');

    // Validasi Hierarki Role
    if (role && role.position >= botMember.roles.highest.position) {
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Hierarki Role Tidak Cukup',
            `Role ${role} posisinya sama atau lebih tinggi dari role bot (${botMember.roles.highest}).\nGeser posisi role bot ke atas role ${role} di Server Settings -> Roles!`
          ),
        ],
      });
    }

    if (unverifiedRole && unverifiedRole.position >= botMember.roles.highest.position) {
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Hierarki Role Tidak Cukup',
            `Role unverified ${unverifiedRole} posisinya sama atau lebih tinggi dari role bot (${botMember.roles.highest}).\nGeser posisi role bot ke atas role ${unverifiedRole} di Server Settings -> Roles!`
          ),
        ],
      });
    }

    // Persiapkan Pembaruan Konfigurasi
    const updates = {};
    if (channel) updates.verifyChannel = channel.id;
    if (role) updates.verifyRole = role.id;
    if (unverifiedRole) updates.verifyRemoveRole = unverifiedRole.id;
    if (mode) updates.verifyMode = mode;
    if (minTrustScore !== null && minTrustScore !== undefined) updates.verifyMinTrustScore = minTrustScore;
    if (minAgeDays !== null && minAgeDays !== undefined) updates.verifyMinAccountAgeDays = minAgeDays;
    if (maxAttempts !== null && maxAttempts !== undefined) updates.verifyMaxAttempts = maxAttempts;
    if (dmWelcome !== null && dmWelcome !== undefined) updates.verifyDmWelcome = dmWelcome;
    if (channelAntrean) updates.verifyStaffReviewChannel = channelAntrean.id;
    if (logChannel) {
      updates.logVerifyChannel = logChannel.id;
      updates.logChannel = updates.logChannel || logChannel.id;
    }

    if (Object.keys(updates).length > 0) {
      updateServerConfig(interaction.guildId, updates);
    }

    // Pasang panel langsung ke saluran jika diminta
    let deployedNotice = '';
    if (autoDeploy) {
      const cfg = getServerConfig(interaction.guildId);
      const targetChanId = cfg.verifyChannel || (channel ? channel.id : null);
      if (targetChanId) {
        const targetChan = interaction.guild.channels.cache.get(targetChanId);
        if (targetChan && targetChan.isTextBased()) {
          try {
            const livePanel = generateLivePanel(interaction.guildId, interaction.guild);
            await targetChan.send({
              embeds: [livePanel.embed],
              components: livePanel.components,
            });
            deployedNotice = `\n\n🚀 **Panel verifikasi berhasil dipasang ke saluran <#${targetChan.id}>!**`;
          } catch (deployErr) {
            console.error('[VERIFY DEPLOY ERROR]', deployErr);
            deployedNotice = `\n\n⚠️ Gagal mengirim panel ke <#${targetChanId}>: ${deployErr.message}`;
          }
        }
      }
    }

    // Tampilkan Dashboard Verifikasi Interaktif
    const dashboard = buildVerifyDashboard(interaction.guildId, interaction.guild);
    if (deployedNotice) {
      dashboard.embed.setDescription(dashboard.embed.data.description + deployedNotice);
    }

    return interaction.editReply({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
