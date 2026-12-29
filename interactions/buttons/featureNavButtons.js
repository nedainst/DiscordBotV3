const {
  MessageFlags,
  PermissionFlagsBits,
  EmbedBuilder,
} = require('discord.js');
const {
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
} = require('../../utils/featureNavigation.js');
const {
  createAppealModal,
  createSanctionModal,
  createWarnModal,
  createClearModal,
  createReportThreatModal,
  createSecConfigModal,
  createVerifyConfigModal,
  createQuickSetupModal,
  createProfileBioModal,
  createAdminLookupModal,
  createEcoTransferModal,
  createEcoAdminFundsModal,
  createEcoAddItemModal,
  createLevelCustomCardModal,
  createLevelAdminSetModal,
  createGameChallengeModal,
  createGameAdminConfigModal,
  createProtectRequestAccessModal,
  createProtectConfigModal,
} = require('../../utils/navigationModals.js');
const { getServerConfig, updateServerConfig, getWarnings } = require('../../config/database.js');
const { getUser, claimDaily, getShopItems } = require('../../utils/economyManager.js');
const economyService = require('../../utils/economyService.js');
const { getUserData, getLevelProgress, getLeaderboard, getRankTier, getUserRank } = require('../../utils/levelManager.js');
const { generateRankCard } = require('../../utils/rankCard.js');
const { triggerEmergencyPanicLockdown, disableEmergencyPanicLockdown } = require('../../utils/antinukeManager.js');
const { playSlot, buildSlotEmbed, buildSlotComponents } = require('../../utils/games/slotGame.js');
const { createBlackjackGame, buildBlackjackEmbed, buildBlackjackComponents } = require('../../utils/games/blackjackGame.js');
const { createTriviaSession, buildTriviaEmbed, buildTriviaComponents } = require('../../utils/games/triviaGame.js');
const { buildArcadeHub } = require('../../utils/games/arcadeHub.js');
const { buildGameDashboard } = require('../../utils/gameDashboard.js');
const { buildTicketDashboard, generateTicketPanel } = require('../../utils/ticketDashboard.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');
const { buildPermissionDashboard } = require('../../utils/permissionDashboard.js');
const VerifyIntelligence = require('../../utils/verifyIntelligence.js');
const { generateLivePanel } = require('../../utils/verifyDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  customId: ['nav_view_toggle', 'nav_modal_open', 'nav_btn'],

  async execute(interaction, client) {
    const [prefix, p1, p2] = interaction.customId.split('|');

    // =========================================================================
    // A. TOGGLE VIEW: MEMBER <-> ADMIN
    // =========================================================================
    if (prefix === 'nav_view_toggle') {
      const feature = p1; // verify, mod, security, setup, info, eco, level, game
      const targetView = p2; // member or admin

      if (targetView === 'admin' && !isStaffMember(interaction.member)) {
        return interaction.reply({
          embeds: [BotEmbed.error('Akses Ditolak', 'Hanya Staf / Administrator server yang memiliki izin untuk membuka tampilan panel kontrol Admin!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      let nav;
      if (feature === 'verify') nav = buildVerifyNavigation(interaction.guild, interaction.member, targetView);
      else if (feature === 'mod') nav = buildModNavigation(interaction.guild, interaction.member, targetView);
      else if (feature === 'security' || feature === 'sec') nav = buildSecurityNavigation(interaction.guild, interaction.member, targetView);
      else if (feature === 'setup') nav = buildSetupNavigation(interaction.guild, interaction.member, targetView);
      else if (feature === 'info') nav = buildInfoNavigation(interaction.guild, interaction.member, targetView);
      else if (feature === 'eco') nav = buildEcoNavigation(interaction.guild, interaction.member, targetView);
      else if (feature === 'level') nav = buildLevelNavigation(interaction.guild, interaction.member, targetView);
      else if (feature === 'game') nav = buildGameNavigation(interaction.guild, interaction.member, targetView);
      else if (feature === 'protect' || feature === 'prot') nav = buildProtectNavigation(interaction.guild, interaction.member, targetView);

      if (nav) {
        return interaction.update({
          embeds: [nav.embed],
          components: nav.components,
        });
      }
      return;
    }

    // =========================================================================
    // B. OPEN INTERACTIVE MODALS (MUST NOT DEFER!)
    // =========================================================================
    if (prefix === 'nav_modal_open') {
      const modalType = p1;
      const cfg = getServerConfig(interaction.guildId);

      // 1. Verifikasi
      if (modalType === 'verify_admin_config') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Hanya admin yang dapat mengatur verifikasi.', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(createVerifyConfigModal(cfg));
      }
      if (modalType === 'verify_member') {
        const { startVerification } = require('../../utils/verifyManager.js');
        return startVerification(interaction, interaction.client);
      }

      // 2. Moderasi
      if (modalType === 'mod_appeal') {
        return interaction.showModal(createAppealModal());
      }
      if (modalType === 'mod_action') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Hanya staf yang dapat mengeksekusi sanksi.', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(createSanctionModal());
      }
      if (modalType === 'mod_warn') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Hanya staf yang dapat memberi peringatan.', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(createWarnModal());
      }
      if (modalType === 'mod_clear') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Hanya staf yang dapat membersihkan pesan.', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(createClearModal());
      }

      // 3. Keamanan
      if (modalType === 'sec_report_threat') {
        return interaction.showModal(createReportThreatModal());
      }
      if (modalType === 'sec_config') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Hanya admin yang dapat mengatur keamanan.', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(createSecConfigModal(cfg));
      }

      // 4. Setup
      if (modalType === 'setup_quick') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Hanya admin yang dapat melakukan setup.', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(createQuickSetupModal(cfg));
      }

      // 5. Info
      if (modalType === 'info_bio') {
        const lvlUser = getUserData(interaction.guildId, interaction.user.id);
        return interaction.showModal(createProfileBioModal(lvlUser.bio || ''));
      }
      if (modalType === 'info_lookup') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Hanya staf yang dapat melakukan lookup.', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(createAdminLookupModal());
      }

      // 6. Ekonomi
      if (modalType === 'eco_transfer') {
        return interaction.showModal(createEcoTransferModal());
      }
      if (modalType === 'eco_admin_funds') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Hanya admin yang dapat mengelola saldo.', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(createEcoAdminFundsModal());
      }
      if (modalType === 'eco_add_item') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Hanya admin yang dapat menambah item.', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(createEcoAddItemModal());
      }

      // 7. Level
      if (modalType === 'level_custom_card') {
        const lvlUser = getUserData(interaction.guildId, interaction.user.id);
        return interaction.showModal(createLevelCustomCardModal(lvlUser.accentColor, lvlUser.bannerUrl));
      }
      if (modalType === 'level_admin_set') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Hanya admin yang dapat mengatur level.', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(createLevelAdminSetModal());
      }

      // 8. Games
      if (modalType === 'game_ttt_challenge') {
        return interaction.showModal(createGameChallengeModal());
      }
      if (modalType === 'game_admin_config') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Hanya admin yang dapat mengatur taruhan.', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(createGameAdminConfigModal(cfg));
      }

      // 9. Proteksi
      if (modalType === 'protect_request_access') {
        return interaction.showModal(createProtectRequestAccessModal());
      }
      if (modalType === 'protect_config') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Hanya admin yang dapat mengatur konfigurasi proteksi.', flags: MessageFlags.Ephemeral });
        }
        return interaction.showModal(createProtectConfigModal(cfg));
      }

      return;
    }

    // =========================================================================
    // C. QUICK ACTION BUTTONS
    // =========================================================================
    if (prefix === 'nav_btn') {
      const action = p1;

      // 1. Verifikasi
      if (action === 'verify_admin_deploy') {
        const cfg = getServerConfig(interaction.guildId);
        if (!cfg.verifyChannel) {
          return interaction.reply({
            content: '⚠️ Saluran verifikasi belum disetel! Harap gunakan `/verify setup channel:#nama-channel` terlebih dahulu.',
            flags: MessageFlags.Ephemeral,
          });
        }
        const targetChan = interaction.guild.channels.cache.get(cfg.verifyChannel);
        if (!targetChan || !targetChan.isTextBased()) {
          return interaction.reply({
            content: `⚠️ Saluran dengan ID \`${cfg.verifyChannel}\` tidak ditemukan atau bukan saluran teks!`,
            flags: MessageFlags.Ephemeral,
          });
        }
        try {
          const livePanel = generateLivePanel(interaction.guildId, interaction.guild);
          await targetChan.send({ embeds: [livePanel.embed], components: livePanel.components, files: livePanel.files });
          return interaction.reply({
            content: `✅ **Berhasil:** Panel verifikasi interaktif telah dikirim ke saluran <#${targetChan.id}>!`,
            flags: MessageFlags.Ephemeral,
          });
        } catch (err) {
          return interaction.reply({ content: `❌ Gagal mengirim panel: ${err.message}`, flags: MessageFlags.Ephemeral });
        }
      }

      if (action === 'verify_admin_analytics') {
        const embed = VerifyIntelligence.buildAnalyticsDashboard(interaction.guildId, interaction.guild);
        return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      }

      if (action === 'verify_check_status') {
        const cfg = getServerConfig(interaction.guildId);
        const isVerified = cfg.verifyRole && interaction.member.roles.cache.has(cfg.verifyRole);
        return interaction.reply({
          content: isVerified
            ? `✅ Akun Anda **SUDAH TERVERIFIKASI** dengan role <@&${cfg.verifyRole}>!`
            : `⚠️ Akun Anda **BELUM TERVERIFIKASI**. Silakan klik tombol **Mulai Verifikasi** untuk mendapatkan akses penuh.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (action === 'verify_refresh') {
        const nav = buildVerifyNavigation(interaction.guild, interaction.member, 'admin');
        return interaction.update({ embeds: [nav.embed], components: nav.components });
      }

      // 2. Moderasi
      if (action === 'mod_my_warnings') {
        const warnings = getWarnings(interaction.guildId, interaction.user.id);
        if (warnings.length === 0) {
          return interaction.reply({
            embeds: [BotEmbed.info('Catatan Bersih', 'Anda tidak memiliki riwayat peringatan atau sanksi di server ini. Pertahankan!')],
            flags: MessageFlags.Ephemeral,
          });
        }
        const embed = new EmbedBuilder()
          .setColor(config.colors.warning)
          .setTitle(`📋 Riwayat Peringatan Anda (${warnings.length})`)
          .setDescription(warnings.map((w, i) => `${i + 1}. **Alasan:** ${w.reason} (ID: \`${w.id}\`)`).join('\n\n'))
          .setTimestamp();
        return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      }

      if (action === 'mod_lockdown_toggle') {
        if (!isStaffMember(interaction.member)) {
          return interaction.reply({ content: '❌ Izin tidak cukup.', flags: MessageFlags.Ephemeral });
        }
        const chan = interaction.channel;
        const everyone = interaction.guild.roles.everyone;
        const currentOverwrites = chan.permissionOverwrites.cache.get(everyone.id);
        const isCurrentlyLocked = currentOverwrites?.deny.has(PermissionFlagsBits.SendMessages);

        if (isCurrentlyLocked) {
          await chan.permissionOverwrites.edit(everyone, { SendMessages: null });
          return interaction.reply({ content: `🔓 **Saluran Dibuka:** Anggota sekarang dapat mengirim pesan di ${chan}.` });
        } else {
          await chan.permissionOverwrites.edit(everyone, { SendMessages: false });
          return interaction.reply({ content: `🔒 **SALURAN DIKUNCI:** Anggota biasa tidak dapat mengirim pesan di ${chan} sampai situasi kondusif.` });
        }
      }

      // 3. Keamanan
      if (action === 'sec_panic_toggle') {
        if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
          return interaction.reply({ content: '❌ Hanya Administrator yang dapat memicu Emergency Panic.', flags: MessageFlags.Ephemeral });
        }
        const cfg = getServerConfig(interaction.guildId);
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        if (cfg.emergencyPanicActive) {
          const res = await disableEmergencyPanicLockdown(interaction.guild, interaction.user);
          return interaction.editReply({ content: `🟢 **Panic Shield Dinonaktifkan:** ${res.unlockedCount} saluran telah dipulihkan ke normal.` });
        } else {
          const res = await triggerEmergencyPanicLockdown(interaction.guild, interaction.user);
          return interaction.editReply({ content: `🚨 **EMERGENCY PANIC AKTIF:** Seluruh ${res.lockedCount} saluran telah dikunci seketika!` });
        }
      }

      if (action === 'sec_check_status') {
        const cfg = getServerConfig(interaction.guildId);
        return interaction.reply({
          content: `🛡️ **Status Keamanan Server:**\n• Anti-Nuke: ${cfg.antiNukeEnabled !== false ? '🟢 Aktif' : '🔴 Nonaktif'}\n• Anti-Invite: ${cfg.antiInvite !== false ? '🟢 Aktif' : '🔴 Nonaktif'}\n• Anti-Spam: ${cfg.antiSpam !== false ? '🟢 Aktif' : '🔴 Nonaktif'}`,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (action === 'sec_audit_perms') {
        const dashboard = buildPermissionDashboard(interaction.guildId, interaction.guild, null, 'audit');
        return interaction.reply({ embeds: [dashboard.embed], components: dashboard.components, flags: MessageFlags.Ephemeral });
      }

      if (action === 'sec_refresh') {
        const nav = buildSecurityNavigation(interaction.guild, interaction.member, 'admin');
        return interaction.update({ embeds: [nav.embed], components: nav.components });
      }

      // 4. Setup
      if (action === 'setup_go_ticket') {
        const dashboard = buildTicketDashboard(interaction.guildId, interaction.guild);
        return interaction.reply({ embeds: [dashboard.embed], components: dashboard.components, flags: MessageFlags.Ephemeral });
      }

      if (action === 'setup_go_voice') {
        const dashboard = buildVoiceDashboard(interaction.guildId, interaction.guild);
        return interaction.reply({ embeds: [dashboard.embed], components: dashboard.components, flags: MessageFlags.Ephemeral });
      }

      if (action === 'setup_member_open_ticket') {
        const cfg = getServerConfig(interaction.guildId);
        if (cfg.ticketPanelChannel) {
          return interaction.reply({ content: `🎫 Silakan kunjungi saluran <#${cfg.ticketPanelChannel}> untuk membuat tiket resmi!`, flags: MessageFlags.Ephemeral });
        }
        return interaction.reply({ content: '🎫 Belum ada panel tiket yang dipasang oleh admin di server ini.', flags: MessageFlags.Ephemeral });
      }

      if (action === 'setup_member_suggest') {
        const { createSuggestionModal } = require('../../utils/suggestionModalBuilder.js');
        return interaction.showModal(createSuggestionModal(interaction.guildId));
      }

      if (action === 'setup_member_rules') {
        return interaction.reply({
          content: '📜 **Peraturan Utama Server:**\n1. Hormati semua member dan staf.\n2. Dilarang spamming, scamming, dan menyebarkan konten berbahaya.\n3. Gunakan saluran sesuai peruntukannya.\n4. Patuhi Discord Community Guidelines & ToS.',
          flags: MessageFlags.Ephemeral,
        });
      }

      if (action === 'setup_refresh') {
        const nav = buildSetupNavigation(interaction.guild, interaction.member, 'admin');
        return interaction.update({ embeds: [nav.embed], components: nav.components });
      }

      // 5. Info
      if (action === 'info_avatar_view') {
        const user = interaction.user;
        const fetched = await user.fetch().catch(() => user);
        const embed = new EmbedBuilder()
          .setColor(interaction.member.displayHexColor || config.colors.primary)
          .setTitle(`🖼️ Avatar & Banner: ${user.tag}`)
          .setImage(fetched.bannerURL({ dynamic: true, size: 4096 }) || fetched.displayAvatarURL({ dynamic: true, size: 4096 }))
          .setThumbnail(fetched.displayAvatarURL({ dynamic: true, size: 512 }))
          .setDescription(`• [Unduh Avatar PNG](${fetched.displayAvatarURL({ extension: 'png', size: 4096 })})\n• [Unduh Avatar JPG](${fetched.displayAvatarURL({ extension: 'jpg', size: 4096 })})`)
          .setTimestamp();
        return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      }

      if (action === 'info_ping') {
        return interaction.reply({
          content: `📡 **Status Latensi:**\n• WebSocket Discord: \`${interaction.client.ws.ping}ms\`\n• Status Gateway: 🟢 Online`,
          flags: MessageFlags.Ephemeral,
        });
      }

      // 6. Ekonomi
      if (action === 'eco_daily') {
        const reward = 500;
        const res = await economyService.claimDaily(interaction.guildId, interaction.user.id, reward);
        if (!res.success) {
          const h = Math.floor(res.remaining / 3600000);
          const m = Math.floor((res.remaining % 3600000) / 60000);
          return interaction.reply({ content: `⏳ Anda sudah mengambil hadiah harian hari ini. Kembali lagi dalam **${h} jam ${m} menit**!`, flags: MessageFlags.Ephemeral });
        }
        return interaction.reply({
          content: `🎁 **Selamat!** Anda berhasil mengklaim **+${reward} Koin** harian! Saldo Anda sekarang: **${res.newBalance.toLocaleString('id-ID')} Koin**.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (action === 'eco_shop') {
        const items = getShopItems(interaction.guildId);
        if (items.length === 0) {
          return interaction.reply({ content: '🛒 Saat ini belum ada barang yang dijual di toko server ini.', flags: MessageFlags.Ephemeral });
        }
        const embed = new EmbedBuilder()
          .setColor(config.colors.primary)
          .setTitle('🛒 Toko Server (Economy Shop)')
          .setDescription(items.map((it, i) => `${i + 1}. **${it.name}** — 💰 **${it.price.toLocaleString('id-ID')} Koin**\n> ${it.description}`).join('\n\n'))
          .setTimestamp();
        return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      }

      if (action === 'eco_refresh') {
        const nav = buildEcoNavigation(interaction.guild, interaction.member, 'admin');
        return interaction.update({ embeds: [nav.embed], components: nav.components });
      }

      // 7. Level
      if (action === 'level_canvas_card') {
        await interaction.deferReply();
        const userData = getUserData(interaction.guildId, interaction.user.id);
        const progress = getLevelProgress(userData.xp || 0);
        const { rank } = getUserRank(interaction.guildId, interaction.user.id);
        try {
          const card = await generateRankCard({
            username: interaction.user.username,
            displayName: interaction.member.displayName,
            avatarUrl: interaction.user.displayAvatarURL({ extension: 'png', size: 512, forceStatic: true }),
            level: progress.level,
            rank,
            currentXp: progress.currentXp,
            requiredXp: progress.requiredXp,
            percentage: progress.percentage,
            status: interaction.member.presence?.status || 'offline',
            accentColor: userData.accentColor || null,
            customBannerUrl: userData.bannerUrl || null,
          });
          return interaction.editReply({ files: [card] });
        } catch (e) {
          return interaction.editReply({ content: `⭐ Level Anda saat ini: **Level ${progress.level}** (\`${Number(progress.totalXp).toLocaleString('id-ID')} XP\`, Peringkat: #${rank})` });
        }
      }

      if (action === 'level_leaderboard') {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const { entries, currentPage, totalPages, totalMembers } = getLeaderboard(interaction.guildId, 1, 10);
        const medals = ['🥇', '🥈', '🥉'];
        const desc = entries.length === 0
          ? '*(Belum ada data member yang aktif mengumpulkan XP di server ini)*'
          : entries.map(e => `${medals[e.position - 1] || `#${e.position}`} <@${e.userId}>: **Lvl ${e.level}** (\`${Number(e.xp || 0).toLocaleString('id-ID')} XP\`)`).join('\n');
        const embed = new EmbedBuilder()
          .setColor('#8B5CF6')
          .setTitle(`🏆 Papan Peringkat Server (Hal 1/${totalPages})`)
          .setDescription(desc)
          .setFooter({ text: `Total ${totalMembers} Anggota` })
          .setTimestamp();
        return interaction.editReply({ embeds: [embed] });
      }

      if (action === 'level_admin_reset_menu') {
        return interaction.reply({
          content: '⚠️ Gunakan perintah `/level reset-server` jika Anda ingin menghapus seluruh progres XP server secara permanen dengan tombol konfirmasi.',
          flags: MessageFlags.Ephemeral,
        });
      }

      if (action === 'level_refresh') {
        const nav = buildLevelNavigation(interaction.guild, interaction.member, 'admin');
        return interaction.update({ embeds: [nav.embed], components: nav.components });
      }

      // 8. Games
      if (action === 'game_slot') {
        const userStats = getUser(interaction.guildId, interaction.user.id);
        if (userStats.balance < 100) {
          return interaction.reply({ content: '❌ Saldo koin Anda tidak mencukupi untuk bermain slot (Minimal 100 koin). Ambil daily terlebih dahulu!', flags: MessageFlags.Ephemeral });
        }
        const outcome = playSlot(interaction.guildId, interaction.user.id, 100);
        const embed = buildSlotEmbed(interaction.user, outcome, 100);
        const components = buildSlotComponents(outcome);
        return interaction.reply({ embeds: [embed], components, flags: MessageFlags.Ephemeral });
      }

      if (action === 'game_bj') {
        const userStats = getUser(interaction.guildId, interaction.user.id);
        if (userStats.balance < 100) {
          return interaction.reply({ content: '❌ Saldo koin tidak mencukupi untuk taruhan Blackjack (Minimal 100 koin).', flags: MessageFlags.Ephemeral });
        }
        const game = createBlackjackGame(interaction.guildId, interaction.user.id, 100);
        const embed = buildBlackjackEmbed(game);
        const components = buildBlackjackComponents(game);
        return interaction.reply({ embeds: [embed], components, flags: MessageFlags.Ephemeral });
      }

      if (action === 'game_trivia') {
        const trivia = createTriviaSession(interaction.guildId, interaction.user.id, null, 50);
        const embed = buildTriviaEmbed(trivia);
        const components = buildTriviaComponents(trivia);
        return interaction.reply({ embeds: [embed], components, flags: MessageFlags.Ephemeral });
      }

      if (action === 'game_hub_open') {
        const hub = buildArcadeHub(interaction.guildId, interaction.user.id);
        return interaction.reply({ embeds: [hub.embed], components: hub.components, flags: MessageFlags.Ephemeral });
      }

      if (action === 'game_setup_chan') {
        const dash = buildGameDashboard(interaction.guildId, interaction.guild);
        return interaction.reply({ embeds: [dash.embed], components: dash.components, flags: MessageFlags.Ephemeral });
      }

      if (action === 'game_refresh') {
        const nav = buildGameNavigation(interaction.guild, interaction.member, 'admin');
        return interaction.update({ embeds: [nav.embed], components: nav.components });
      }

      // 9. Proteksi
      if (action === 'protect_refresh') {
        const nav = buildProtectNavigation(interaction.guild, interaction.member, isStaffMember(interaction.member) ? 'admin' : 'member');
        return interaction.update({ embeds: [nav.embed], components: nav.components });
      }

      if (action === 'protect_my_perms') {
        const m = interaction.member;
        const perms = [];
        if (m.permissions.has(PermissionFlagsBits.Administrator)) perms.push('👑 Administrator (Akses Penuh)');
        if (m.permissions.has(PermissionFlagsBits.ManageGuild)) perms.push('⚙️ Kelola Server');
        if (m.permissions.has(PermissionFlagsBits.ModerateMembers)) perms.push('⏳ Timeout / Moderasi');
        if (m.permissions.has(PermissionFlagsBits.BanMembers)) perms.push('🔨 Ban Members');
        if (m.permissions.has(PermissionFlagsBits.KickMembers)) perms.push('👢 Kick Members');
        if (m.permissions.has(PermissionFlagsBits.ManageMessages)) perms.push('🧹 Kelola Pesan');
        if (m.permissions.has(PermissionFlagsBits.ManageChannels)) perms.push('📁 Kelola Saluran');
        if (m.permissions.has(PermissionFlagsBits.ManageRoles)) perms.push('🎭 Kelola Peran');

        const embed = new EmbedBuilder()
          .setColor('#3B82F6')
          .setTitle(`🔍 Audit Izin Akun: ${m.user.tag}`)
          .setDescription(
            `**ID Pengguna:** \`${m.id}\`\n` +
            `**Status Staf:** ${isStaffMember(m) ? '🟢 **STAF AKTIF**' : '⚪ **MEMBER BIASA**'}\n` +
            `**Role Tertinggi:** ${m.roles.highest}\n\n` +
            `**Daftar Izin Istimewa Terdeteksi:**\n` +
            (perms.length > 0 ? perms.map(p => `• ${p}`).join('\n') : '• `Tidak memiliki izin administratif (Hanya izin dasar obrolan)`')
          )
          .setTimestamp();

        return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      }

      if (action === 'protect_test_perms') {
        const m = interaction.member;
        const embed = new EmbedBuilder()
          .setColor('#10B981')
          .setTitle('🛡️ Diagnosis Keamanan Profil Staf')
          .setDescription(
            `**Akun Diperiksa:** ${m.user}\n` +
            `**Role Hierarki:** Posisi ${m.roles.highest.position} (${m.roles.highest.name})\n` +
            `**Akses Administrator Discord:** ${m.permissions.has(PermissionFlagsBits.Administrator) ? '✅ Ya' : '❌ Tidak'}\n` +
            `**Akses Moderator Discord:** ${m.permissions.has(PermissionFlagsBits.ModerateMembers) ? '✅ Ya' : '❌ Tidak'}\n` +
            `**Restricted Command Guard:** ${isStaffMember(m) ? '🟢 Terverifikasi Bypass Guard' : '🔴 Terkena Restriksi Guard'}`
          )
          .setFooter({ text: 'Restricted Guard Diagnostics' });
        return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
      }
    }
  },
};
