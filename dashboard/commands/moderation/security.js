const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const {
  buildAntiNukeDashboard,
  triggerEmergencyPanicLockdown,
  disableEmergencyPanicLockdown,
} = require('../../utils/antinukeManager.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildSecurityDashboard } = require('../../utils/securityDashboard.js');
const { buildLogSetupDashboard } = require('../../utils/logDashboard.js');
const { buildPermissionDashboard } = require('../../utils/permissionDashboard.js');
const { validateExecutor } = require('../../utils/permissionGuard.js');
const { autoFixEveryoneRole } = require('../../utils/permissionScanner.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('security')
    .setDescription('Pusat Komando Keamanan & Pertahanan Server Terpadu')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((sub) =>
      sub
        .setName('menu')
        .setDescription('Buka Pusat Navigasi Pertahanan & Keamanan Server (Mode Member & Admin)')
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
    // 1. ANTINUKE
    .addSubcommand((sub) =>
      sub
        .setName('antinuke')
        .setDescription('Pusat Pertahanan Siber Anti-Nuke, Karantina Otomatis & Emergency Panic Shield')
        .addStringOption((opt) =>
          opt
            .setName('tindakan')
            .setDescription('Pilih aksi pertahanan')
            .setRequired(false)
            .addChoices(
              { name: '🛡️ Buka Dashboard Pertahanan (Default)', value: 'panel' },
              { name: '🚨 Kunci Server Sekarang (Emergency Panic)', value: 'panic_on' },
              { name: '🟢 Buka Kembali & Normalkan Server', value: 'panic_off' },
              { name: '➕ Tambah Akun/Bot ke Whitelist', value: 'whitelist_add' },
              { name: '➖ Hapus dari Whitelist', value: 'whitelist_remove' },
              { name: '📋 Lihat Daftar Whitelist', value: 'whitelist_list' }
            )
        )
        .addUserOption((opt) => opt.setName('target').setDescription('Target pengguna atau bot untuk whitelist').setRequired(false))
        .addBooleanOption((opt) => opt.setName('aktif').setDescription('Aktifkan atau nonaktifkan perisai Anti-Nuke').setRequired(false))
        .addStringOption((opt) =>
          opt
            .setName('mode_aksi')
            .setDescription('Tindakan saat ada serangan nuking terdeteksi')
            .setRequired(false)
            .addChoices(
              { name: '🛑 Karantina & Cabut Semua Role (Quarantine)', value: 'quarantine' },
              { name: '🎭 Cabut Role Tanpa Karantina', value: 'role_strip' },
              { name: '⏳ Timeout 24 Jam', value: 'timeout' },
              { name: '🔨 Ban Otomatis Permanen', value: 'ban' },
              { name: '👢 Kick Otomatis', value: 'kick' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('sensitivitas')
            .setDescription('Tingkat kepekaan deteksi')
            .setRequired(false)
            .addChoices(
              { name: '🔥 Sangat Ketat (High - 2 Aksi / 10s)', value: 'high' },
              { name: '⚖️ Seimbang (Medium - 3 Aksi / 10s)', value: 'medium' },
              { name: '🛡️ Santai (Relaxed - 5 Aksi / 10s)', value: 'relaxed' }
            )
        )
    )
    // 2. RESTRICTED
    .addSubcommand((sub) =>
      sub
        .setName('restricted')
        .setDescription('Konfigurasi Modul Keamanan Restricted (Role Admin/Mod & Kebijakan Hak Akses)')
        .addRoleOption((opt) =>
          opt.setName('role_admin').setDescription('Role yang memiliki izin penuh mengeksekusi semua perintah admin bot').setRequired(false)
        )
        .addRoleOption((opt) =>
          opt.setName('role_mod').setDescription('Role yang memiliki izin mengeksekusi perintah moderasi bot').setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt.setName('log_percobaan').setDescription('Catat percobaan eksekusi tanpa izin ke saluran log audit keamanan').setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt.setName('izinkan_permohonan').setDescription('Tampilkan tombol & modal formulir permohonan akses untuk member').setRequired(false)
        )
    )
    // 3. PERMISSIONS
    .addSubcommand((sub) =>
      sub
        .setName('permissions')
        .setDescription('Panel Kontrol & Audit Keamanan Izin Discord (Permissions Matrix, Audit & Snapshot)')
        .addStringOption((opt) =>
          opt
            .setName('tindakan')
            .setDescription('Pilih menu atau aksi audit yang ingin dijalankan')
            .setRequired(false)
            .addChoices(
              { name: '📋 Buka Panel Izin Role (Default)', value: 'panel' },
              { name: '🛡️ Audit Keamanan & Scan Celah Server', value: 'audit' },
              { name: '💾 Cadangan & Snapshot Izin (Anti-Nuke)', value: 'snapshot' },
              { name: '⚡ Amankan & Karantina Celah @everyone', value: 'autofix' }
            )
        )
        .addRoleOption((opt) => opt.setName('role').setDescription('Role yang ingin langsung dikonfigurasi izinnya (opsional)').setRequired(false))
    )
    // 4. FILTERS
    .addSubcommand((sub) =>
      sub
        .setName('filters')
        .setDescription('Panel Kontrol & Pengaturan Filter Automod (Anti-Invite, Anti-Spam & Anti-Raid)')
        .addBooleanOption((opt) =>
          opt.setName('anti_invite').setDescription('Aktifkan/Nonaktifkan filter link invite Discord lain').setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt.setName('anti_spam').setDescription('Aktifkan/Nonaktifkan filter spam pesan cepat berulang').setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt.setName('anti_raid').setDescription('Aktifkan/Nonaktifkan proteksi akun baru (<3 hari)').setRequired(false)
        )
        .addChannelOption((opt) =>
          opt.setName('log_channel').setDescription('Channel tempat pencatatan audit log server').addChannelTypes(ChannelType.GuildText).setRequired(false)
        )
    )
    // 5. LOGS
    .addSubcommand((sub) =>
      sub
        .setName('logs')
        .setDescription('Panel Kontrol & Pengaturan Saluran Audit Log Terpadu & Terpisah (Pro)')
        .addChannelOption((opt) => opt.setName('moderasi').setDescription('Saluran tindakan moderasi (Ban, Kick, Timeout, Warn, Lockdown)').addChannelTypes(ChannelType.GuildText).setRequired(false))
        .addChannelOption((opt) => opt.setName('pesan').setDescription('Saluran pencatatan pesan dihapus, diedit, dan purge').addChannelTypes(ChannelType.GuildText).setRequired(false))
        .addChannelOption((opt) => opt.setName('masuk').setDescription('Saluran pencatatan member baru bergabung & anti-raid').addChannelTypes(ChannelType.GuildText).setRequired(false))
        .addChannelOption((opt) => opt.setName('keluar').setDescription('Saluran pencatatan member keluar, kick, & ban').addChannelTypes(ChannelType.GuildText).setRequired(false))
        .addChannelOption((opt) => opt.setName('verifikasi').setDescription('Saluran pencatatan verifikasi member').addChannelTypes(ChannelType.GuildText).setRequired(false))
        .addChannelOption((opt) => opt.setName('voice').setDescription('Saluran aktivitas voice chat').addChannelTypes(ChannelType.GuildText).setRequired(false))
        .addChannelOption((opt) => opt.setName('server').setDescription('Saluran perubahan server, channel & role').addChannelTypes(ChannelType.GuildText).setRequired(false))
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // ==========================================
    // 0. SUBCOMMAND: MENU (NAVIGASI TERPADU)
    // ==========================================
    if (subcommand === 'menu') {
      const tampilan = interaction.options.getString('tampilan') || 'auto';
      const { buildSecurityNavigation } = require('../../utils/featureNavigation.js');
      const nav = buildSecurityNavigation(interaction.guild, interaction.member, tampilan);
      return interaction.reply({
        embeds: [nav.embed],
        components: nav.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 1. SUBCOMMAND: ANTINUKE
    // ==========================================
    if (subcommand === 'antinuke') {
      const tindakan = interaction.options.getString('tindakan') || 'panel';
      const targetUser = interaction.options.getUser('target');
      const aktif = interaction.options.getBoolean('aktif');
      const modeAksi = interaction.options.getString('mode_aksi');
      const sensitivitas = interaction.options.getString('sensitivitas');

      // Terapkan pengaturan jika ada
      const updates = {};
      if (aktif !== null) updates.antiNukeEnabled = aktif;
      if (modeAksi) updates.antiNukePunishment = modeAksi;
      if (sensitivitas) updates.antiNukeSensitivity = sensitivitas;

      if (Object.keys(updates).length > 0) {
        updateServerConfig(interaction.guildId, updates);
      }

      if (tindakan === 'panic_on') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const res = await triggerEmergencyPanicLockdown(interaction.guild, interaction.user);
        return interaction.editReply({
          embeds: [
            BotEmbed.warning(
              '🚨 EMERGENCY PANIC LOCKDOWN DIAKTIFKAN',
              `Seluruh saluran server telah **DIKUNCI TOTAL** demi keselamatan server.\n\n` +
              `• Saluran Terkunci : **${res.lockedCount}** saluran\n` +
              `• Petugas Eksekusi : ${interaction.user}\n\n` +
              `_Gunakan \`/security antinuke tindakan:Buka Kembali & Normalkan Server\` untuk memulihkan saluran._`
            ),
          ],
        });
      }

      if (tindakan === 'panic_off') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const res = await disableEmergencyPanicLockdown(interaction.guild, interaction.user);
        return interaction.editReply({
          embeds: [
            BotEmbed.success(
              '🟢 SERVER TELAH DINORMALKAN KEMBALI',
              `Kunci darurat (Panic Lockdown) telah dicabut. Izin saluran dikembalikan ke status normal.\n\n` +
              `• Saluran Dipulihkan : **${res.unlockedCount}** saluran\n` +
              `• Petugas Eksekusi   : ${interaction.user}`
            ),
          ],
        });
      }

      if (tindakan === 'whitelist_add') {
        if (!targetUser) {
          return interaction.reply({
            embeds: [BotEmbed.error('Target Diperlukan', 'Harap sebutkan target akun/bot yang ingin ditambahkan ke whitelist!')],
            flags: MessageFlags.Ephemeral,
          });
        }
        const cfg = getServerConfig(interaction.guildId);
        const list = Array.isArray(cfg.antiNukeWhitelist) ? [...cfg.antiNukeWhitelist] : [];
        if (!list.includes(targetUser.id)) {
          list.push(targetUser.id);
          updateServerConfig(interaction.guildId, { antiNukeWhitelist: list });
        }
        return interaction.reply({
          embeds: [BotEmbed.success('Whitelist Diperbarui', `Akun ${targetUser} (\`${targetUser.id}\`) telah ditambahkan ke daftar kebal Anti-Nuke.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (tindakan === 'whitelist_remove') {
        if (!targetUser) {
          return interaction.reply({
            embeds: [BotEmbed.error('Target Diperlukan', 'Harap sebutkan target akun/bot yang ingin dihapus dari whitelist!')],
            flags: MessageFlags.Ephemeral,
          });
        }
        const cfg = getServerConfig(interaction.guildId);
        const list = Array.isArray(cfg.antiNukeWhitelist) ? cfg.antiNukeWhitelist.filter((id) => id !== targetUser.id) : [];
        updateServerConfig(interaction.guildId, { antiNukeWhitelist: list });
        return interaction.reply({
          embeds: [BotEmbed.success('Whitelist Diperbarui', `Akun ${targetUser} (\`${targetUser.id}\`) telah dihapus dari daftar whitelist.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (tindakan === 'whitelist_list') {
        const cfg = getServerConfig(interaction.guildId);
        const list = Array.isArray(cfg.antiNukeWhitelist) ? cfg.antiNukeWhitelist : [];
        const content = list.length > 0 ? list.map((id, idx) => `${idx + 1}. <@${id}> (\`${id}\`)`).join('\n') : '_Belum ada akun di whitelist._';
        return interaction.reply({
          embeds: [BotEmbed.info('📋 Daftar Whitelist Anti-Nuke', content)],
          flags: MessageFlags.Ephemeral,
        });
      }

      // Default: Tampilkan Dashboard Anti-Nuke
      const dashboard = buildAntiNukeDashboard(interaction.guildId, interaction.guild);
      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 2. SUBCOMMAND: RESTRICTED
    // ==========================================
    if (subcommand === 'restricted') {
      const roleAdmin = interaction.options.getRole('role_admin');
      const roleMod = interaction.options.getRole('role_mod');
      const logPercobaan = interaction.options.getBoolean('log_percobaan');
      const izinkanPermohonan = interaction.options.getBoolean('izinkan_permohonan');

      const updates = {};
      if (roleAdmin) updates.adminRole = roleAdmin.id;
      if (roleMod) updates.modRole = roleMod.id;
      if (logPercobaan !== null) updates.logRestrictedAttempts = logPercobaan;
      if (izinkanPermohonan !== null) updates.allowRestrictedRequests = izinkanPermohonan;

      let updatedConfig = getServerConfig(interaction.guildId);
      if (Object.keys(updates).length > 0) {
        updatedConfig = updateServerConfig(interaction.guildId, updates);
      }

      const adminRoleTag = updatedConfig.adminRole ? `<@&${updatedConfig.adminRole}>` : '`Belum Diatur (Hanya Owner & Admin Server)`';
      const modRoleTag = updatedConfig.modRole ? `<@&${updatedConfig.modRole}>` : '`Belum Diatur (Hanya Staff Berizin)`';
      const logStatus = updatedConfig.logRestrictedAttempts !== false ? '🟢 **Aktif**' : '🔴 **Nonaktif**';
      const reqStatus = updatedConfig.allowRestrictedRequests !== false ? '🟢 **Diizinkan**' : '🔴 **Ditutup**';

      const panelEmbed = new EmbedBuilder()
        .setColor(config.colors.danger || '#EF4444')
        .setAuthor({
          name: '🛡️ Pusat Kendali Keamanan Restricted Server',
          iconURL: interaction.guild.iconURL({ dynamic: true }) || undefined,
        })
        .setTitle('Konfigurasi Hak Akses & Perisai Pembatasan Admin/Mod')
        .setDescription(
          `Modul Restricted Guard melindungi seluruh perintah rahasia bot dan tombol sensitif agar tidak disalahgunakan oleh pihak yang tidak bertanggung jawab.\n\n` +
          `### 📌 Status Pengaturan Saat Ini:\n` +
          `• **Role Admin Penuh:** ${adminRoleTag}\n` +
          `• **Role Moderator:** ${modRoleTag}\n` +
          `• **Catatan Audit Percobaan Tidak Sah:** ${logStatus}\n` +
          `• **Formulir Permohonan Akses:** ${reqStatus}\n\n` +
          `> Member tanpa role di atas akan otomatis diblokir dengan kartu penolakan Crimson (#EF4444), audit log ke channel keamanan, dan formulir permohonan ke admin.`
        )
        .setFooter({ text: 'Restricted Guard v2.0 • Zero-Trust Security Architecture' })
        .setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('sec_restricted_test_modal').setLabel('Uji Coba Tampilan Blokir').setStyle(ButtonStyle.Secondary).setEmoji('🔍'),
        new ButtonBuilder().setCustomId('sec_restricted_refresh').setLabel('Segarkan Status').setStyle(ButtonStyle.Primary).setEmoji('🔄')
      );

      return interaction.reply({
        embeds: [panelEmbed],
        components: [row],
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 3. SUBCOMMAND: PERMISSIONS
    // ==========================================
    if (subcommand === 'permissions') {
      const auth = validateExecutor(interaction, null);
      if (!auth.allowed) {
        return interaction.reply({
          embeds: [auth.errorEmbed],
          flags: MessageFlags.Ephemeral,
        });
      }

      const role = interaction.options.getRole('role');
      const tindakan = interaction.options.getString('tindakan') || 'panel';

      if (tindakan === 'autofix') {
        const fixResult = await autoFixEveryoneRole(interaction.guild, interaction.user);
        const dashboard = buildPermissionDashboard(interaction.guildId, interaction.guild, null, 'audit');

        return interaction.reply({
          content: `✅ **Berhasil Mengamankan Server:** Seluruh celah izin berbahaya pada role **@everyone** telah dicabut (-${fixResult.removedCount} izin berbahaya dilepas).`,
          embeds: [dashboard.embed],
          components: dashboard.components,
          flags: MessageFlags.Ephemeral,
        });
      }

      const initialTab = tindakan === 'audit' ? 'audit' : tindakan === 'snapshot' ? 'snapshot' : 'matrix';
      const dashboard = buildPermissionDashboard(interaction.guildId, interaction.guild, role ? role.id : null, initialTab);

      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 4. SUBCOMMAND: FILTERS
    // ==========================================
    if (subcommand === 'filters') {
      const logChannel = interaction.options.getChannel('log_channel');
      const antiInvite = interaction.options.getBoolean('anti_invite');
      const antiSpam = interaction.options.getBoolean('anti_spam');
      const antiRaid = interaction.options.getBoolean('anti_raid');

      const updates = {};
      if (logChannel) updates.logChannel = logChannel.id;
      if (antiInvite !== null) updates.antiInvite = antiInvite;
      if (antiSpam !== null) updates.antiSpam = antiSpam;
      if (antiRaid !== null) updates.antiRaid = antiRaid;

      if (Object.keys(updates).length > 0) {
        updateServerConfig(interaction.guildId, updates);
      }

      const dashboard = buildSecurityDashboard(interaction.guildId, interaction.guild);

      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 5. SUBCOMMAND: LOGS
    // ==========================================
    if (subcommand === 'logs') {
      const modChan = interaction.options.getChannel('moderasi');
      const msgChan = interaction.options.getChannel('pesan');
      const joinChan = interaction.options.getChannel('masuk');
      const leaveChan = interaction.options.getChannel('keluar');
      const verifyChan = interaction.options.getChannel('verifikasi');
      const voiceChan = interaction.options.getChannel('voice');
      const serverChan = interaction.options.getChannel('server');

      const updates = {};
      if (modChan) updates.logModChannel = modChan.id;
      if (msgChan) updates.logMessageChannel = msgChan.id;
      if (joinChan) updates.logJoinChannel = joinChan.id;
      if (leaveChan) updates.logLeaveChannel = leaveChan.id;
      if (verifyChan) updates.logVerifyChannel = verifyChan.id;
      if (voiceChan) updates.logVoiceChannel = voiceChan.id;
      if (serverChan) updates.logServerChannel = serverChan.id;

      if (Object.keys(updates).length > 0) {
        updateServerConfig(interaction.guildId, updates);
      }

      const dashboard = buildLogSetupDashboard(interaction.guildId, interaction.guild);

      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
