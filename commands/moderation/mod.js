const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');
const { LogManager } = require('../../utils/logManager.js');
const moderationCaseManager = require('../../utils/moderationCaseManager.js');
const {
  validateModerator,
  validateHierarchy,
  parseDuration,
  formatDurationMs,
  sanitizeReason,
} = require('../../utils/security/modSecurity.js');
const { messageRenderer } = require('../../utils/messages/messageRenderer.js');
const botConfig = require('../../config.json');

module.exports = {
  moduleName: 'moderation',
  data: new SlashCommandBuilder()
    .setName('mod')
    .setDescription('Pusat Perintah Moderasi & Keamanan Server Terpadu')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    // 0. MENU
    .addSubcommand((sub) =>
      sub
        .setName('menu')
        .setDescription('Buka Pusat Navigasi Moderasi Server (Mode Member & Admin)')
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
    // 1. BAN
    .addSubcommand((sub) =>
      sub
        .setName('ban')
        .setDescription('Memblokir (banned) member secara permanen dari server')
        .addUserOption((opt) => opt.setName('target').setDescription('Member yang ingin di-ban').setRequired(true))
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan tindakan pemblokiran').setRequired(false))
        .addIntegerOption((opt) =>
          opt
            .setName('hapus_pesan_hari')
            .setDescription('Hapus riwayat pesan target beberapa hari terakhir (0-7 hari)')
            .setMinValue(0)
            .setMaxValue(7)
            .setRequired(false)
        )
    )
    // 2. UNBAN
    .addSubcommand((sub) =>
      sub
        .setName('unban')
        .setDescription('Membatalkan pemblokiran (unban) member berdasarkan ID Pengguna Discord')
        .addStringOption((opt) =>
          opt
            .setName('user_id')
            .setDescription('ID Pengguna Discord yang ingin di-unban (17-20 digit angka)')
            .setRequired(true)
        )
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan pembatalan pemblokiran').setRequired(false))
    )
    // 3. KICK
    .addSubcommand((sub) =>
      sub
        .setName('kick')
        .setDescription('Mengeluarkan member dari server')
        .addUserOption((opt) => opt.setName('target').setDescription('Member yang ingin dikeluarkan').setRequired(true))
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan tindakan kick').setRequired(false))
    )
    // 4. TIMEOUT
    .addSubcommand((sub) =>
      sub
        .setName('timeout')
        .setDescription('Membatasi (mute/timeout) member agar tidak dapat chat atau masuk voice')
        .addUserOption((opt) => opt.setName('target').setDescription('Member yang ingin di-timeout').setRequired(true))
        .addIntegerOption((opt) =>
          opt
            .setName('durasi')
            .setDescription('Pilihan cepat durasi pembatasan')
            .setRequired(false)
            .addChoices(
              { name: '60 Detik', value: 60 * 1000 },
              { name: '5 Menit', value: 5 * 60 * 1000 },
              { name: '10 Menit', value: 10 * 60 * 1000 },
              { name: '1 Jam', value: 60 * 60 * 1000 },
              { name: '1 Hari', value: 24 * 60 * 60 * 1000 },
              { name: '1 Minggu', value: 7 * 24 * 60 * 60 * 1000 }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('durasi_kustom')
            .setDescription('Durasi fleksibel (contoh: 15m, 2h, 1d, 7d, maks 28d)')
            .setRequired(false)
        )
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan timeout').setRequired(false))
    )
    // 5. UNTIMEOUT
    .addSubcommand((sub) =>
      sub
        .setName('untimeout')
        .setDescription('Mencabut pembatasan (timeout/mute) dari seorang member')
        .addUserOption((opt) => opt.setName('target').setDescription('Member yang ingin dicabut status timeout-nya').setRequired(true))
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan pencabutan status timeout').setRequired(false))
    )
    // 6. WARN
    .addSubcommand((sub) =>
      sub
        .setName('warn')
        .setDescription('Sistem catatan peringatan (warning) untuk anggota server')
        .addStringOption((opt) =>
          opt
            .setName('aksi')
            .setDescription('Pilih aksi tindakan peringatan')
            .setRequired(true)
            .addChoices(
              { name: '➕ Berikan Peringatan Baru (Add)', value: 'add' },
              { name: '📋 Lihat Catatan Riwayat (List)', value: 'list' },
              { name: '🗑️ Hapus Peringatan Tertentu (Remove)', value: 'remove' },
              { name: '🧹 Bersihkan Semua Peringatan (Clear)', value: 'clear' }
            )
        )
        .addUserOption((opt) => opt.setName('target').setDescription('Member terkait').setRequired(true))
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan peringatan (diperlukan untuk Add & Clear)').setRequired(false))
        .addStringOption((opt) => opt.setName('warn_id').setDescription('ID Peringatan (diperlukan untuk Remove)').setRequired(false))
    )
    // 7. CLEAR
    .addSubcommand((sub) =>
      sub
        .setName('clear')
        .setDescription('Menghapus sejumlah pesan di saluran ini secara massal (Purge)')
        .addIntegerOption((opt) =>
          opt
            .setName('jumlah')
            .setDescription('Jumlah pesan yang ingin dihapus (1-100)')
            .setMinValue(1)
            .setMaxValue(100)
            .setRequired(true)
        )
        .addUserOption((opt) => opt.setName('target').setDescription('Hanya hapus pesan dari member ini (opsional)').setRequired(false))
        .addStringOption((opt) =>
          opt
            .setName('filter')
            .setDescription('Filter jenis pesan yang dihapus (opsional)')
            .setRequired(false)
            .addChoices(
              { name: '🌐 Semua Pesan (Default)', value: 'all' },
              { name: '🤖 Hanya Pesan Bot', value: 'bots' },
              { name: '👤 Hanya Pesan Pengguna Biasa', value: 'users' },
              { name: '📎 Hanya Pesan Berlampiran/Gambar', value: 'attachments' },
              { name: '🔗 Hanya Pesan Bertautan Link', value: 'links' }
            )
        )
    )
    // 8. PURGE (Alias dari Clear)
    .addSubcommand((sub) =>
      sub
        .setName('purge')
        .setDescription('Menghapus pesan secara massal dengan filter lanjutan (Purge)')
        .addIntegerOption((opt) =>
          opt
            .setName('jumlah')
            .setDescription('Jumlah pesan yang ingin dihapus (1-100)')
            .setMinValue(1)
            .setMaxValue(100)
            .setRequired(true)
        )
        .addUserOption((opt) => opt.setName('target').setDescription('Hanya hapus pesan dari member ini (opsional)').setRequired(false))
        .addStringOption((opt) =>
          opt
            .setName('filter')
            .setDescription('Filter jenis pesan yang dihapus (opsional)')
            .setRequired(false)
            .addChoices(
              { name: '🌐 Semua Pesan (Default)', value: 'all' },
              { name: '🤖 Hanya Pesan Bot', value: 'bots' },
              { name: '👤 Hanya Pesan Pengguna Biasa', value: 'users' },
              { name: '📎 Hanya Pesan Berlampiran/Gambar', value: 'attachments' },
              { name: '🔗 Hanya Pesan Bertautan Link', value: 'links' }
            )
        )
    )
    // 9. SLOWMODE
    .addSubcommand((sub) =>
      sub
        .setName('slowmode')
        .setDescription('Mengatur jeda waktu pengiriman pesan (slowmode) pada saluran')
        .addIntegerOption((opt) =>
          opt
            .setName('detik')
            .setDescription('Durasi jeda antar pesan dalam detik (0 untuk mematikan, maks 21600)')
            .setMinValue(0)
            .setMaxValue(21600)
            .setRequired(true)
        )
        .addChannelOption((opt) =>
          opt
            .setName('saluran')
            .setDescription('Saluran yang diatur (biarkan kosong untuk saluran saat ini)')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
    )
    // 10. LOCKDOWN
    .addSubcommand((sub) =>
      sub
        .setName('lockdown')
        .setDescription('Mengunci saluran darurat agar member biasa tidak dapat mengirim pesan')
        .addChannelOption((opt) =>
          opt
            .setName('saluran')
            .setDescription('Saluran yang ingin dikunci (biarkan kosong untuk saluran saat ini)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan penguncian saluran').setRequired(false))
    )
    // 11. UNLOCK
    .addSubcommand((sub) =>
      sub
        .setName('unlock')
        .setDescription('Membuka kembali saluran yang sebelumnya dikunci (Lockdown)')
        .addChannelOption((opt) =>
          opt
            .setName('saluran')
            .setDescription('Saluran yang ingin dibuka (biarkan kosong untuk saluran saat ini)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan pembukaan kunci saluran').setRequired(false))
    )
    // 12. CASE
    .addSubcommand((sub) =>
      sub
        .setName('case')
        .setDescription('Melihat detail dan status kasus sanksi moderasi (Case ID)')
        .addIntegerOption((opt) => opt.setName('nomor').setDescription('Nomor kasus (contoh: 1, 2, 3)').setRequired(true))
    )
    // 13. HISTORY
    .addSubcommand((sub) =>
      sub
        .setName('history')
        .setDescription('Melihat seluruh catatan kasus pelanggaran/sanksi seorang member')
        .addUserOption((opt) => opt.setName('target').setDescription('Member yang ingin dilihat riwayatnya').setRequired(true))
    )
    // 14. APPEAL
    .addSubcommand((sub) =>
      sub
        .setName('appeal')
        .setDescription('Mengajukan banding atas sanksi hukuman yang Anda terima')
        .addIntegerOption((opt) => opt.setName('nomor').setDescription('Nomor kasus yang ingin diajukan banding').setRequired(true))
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan dan penjelasan pengajuan banding').setRequired(true))
    )
    // 15. MODLOG
    .addSubcommand((sub) =>
      sub
        .setName('modlog')
        .setDescription('Mengonfigurasi saluran khusus pencatatan log tindakan moderasi server')
        .addChannelOption((opt) =>
          opt
            .setName('saluran')
            .setDescription('Pilih saluran teks tujuan log moderasi')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
        )
    )
    // 16. CONFIG
    .addSubcommand((sub) =>
      sub
        .setName('config')
        .setDescription('Melihat atau mengatur konfigurasi peran staf moderator server')
        .addRoleOption((opt) =>
          opt
            .setName('mod_role')
            .setDescription('Tentukan peran (role) khusus untuk staf moderator server')
            .setRequired(false)
        )
    ),

  async execute(interaction) {
    if (!interaction.inGuild()) {
      return interaction.reply({
        embeds: [BotEmbed.error('Operasi Ditolak', 'Perintah moderasi hanya dapat dijalankan di dalam server Discord.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const subcommand = interaction.options.getSubcommand();
    const botMember = interaction.guild.members.me;

    // ==========================================
    // 0. SUBCOMMAND: MENU (NAVIGASI TERPADU)
    // ==========================================
    if (subcommand === 'menu') {
      const tampilan = interaction.options.getString('tampilan') || 'auto';
      const { buildModNavigation } = require('../../utils/featureNavigation.js');
      const nav = buildModNavigation(interaction.guild, interaction.member, tampilan);
      return interaction.reply({
        embeds: [nav.embed],
        components: nav.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 1. SUBCOMMAND: BAN
    // ==========================================
    if (subcommand === 'ban') {
      const modCheck = validateModerator(interaction.member, PermissionFlagsBits.BanMembers);
      if (!modCheck.allowed) {
        return interaction.reply({ embeds: [modCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const targetUser = interaction.options.getUser('target');
      const reason = sanitizeReason(interaction.options.getString('alasan'));
      const deleteDays = interaction.options.getInteger('hapus_pesan_hari') || 0;

      const member = interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null));
      const hierCheck = validateHierarchy(interaction, targetUser, member, 'ban');
      if (!hierCheck.allowed) {
        return interaction.reply({ embeds: [hierCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      if (member) {
        try {
          const banDm = await messageRenderer.render(interaction.guildId, 'MOD_BAN_DM', {
            user: targetUser,
            member,
            guild: interaction.guild,
            moderator: interaction.user,
            reason,
          });
          await member.send(banDm).catch(() => {});
        } catch (_) {
          await member.send({
            embeds: [BotEmbed.error('Pemberitahuan Banned', `Anda telah diblokir secara permanen dari server **${interaction.guild.name}**.\n**Alasan:** ${reason}`)],
          }).catch(() => {});
        }
      }

      await interaction.guild.members.ban(targetUser.id, {
        deleteMessageSeconds: deleteDays * 24 * 60 * 60,
        reason: `${reason} | Moderator: ${interaction.user.tag}`,
      });

      // Catat Kasus Moderasi ke Database Relasional
      const modCase = await moderationCaseManager.createCase(interaction.guildId, {
        targetId: targetUser.id,
        targetTag: targetUser.tag,
        moderatorId: interaction.user.id,
        moderatorTag: interaction.user.tag,
        action: 'BAN',
        reason,
      });

      const banReply = await messageRenderer.render(interaction.guildId, 'MOD_BAN_SUCCESS', {
        user: targetUser,
        guild: interaction.guild,
        moderator: interaction.user,
        reason,
        caseId: modCase.caseNumber,
      }).catch(() => null);

      if (banReply && (banReply.embeds?.length > 0 || banReply.content)) {
        await interaction.reply(banReply);
      } else {
        await interaction.reply({
          embeds: [
            BotEmbed.success(
              `Member Berhasil Dibanned (Kasus #${modCase.caseNumber})`,
              `**Target:** ${targetUser.tag} (\`${targetUser.id}\`)\n**Moderator:** ${interaction.user}\n**Kasus:** #${modCase.caseNumber}\n**Hapus Pesan:** ${deleteDays} hari terakhir\n**Alasan:** ${reason}`
            ),
          ],
        });
      }

      await LogManager.logModeration(interaction.guild, {
        action: 'BAN',
        moderator: interaction.user,
        target: targetUser,
        reason,
        fields: [
          { name: 'Kasus', value: `#${modCase.caseNumber}`, inline: true },
          { name: 'Pesan Dihapus', value: `${deleteDays} Hari`, inline: true },
        ],
      });
      return;
    }

    // ==========================================
    // 2. SUBCOMMAND: UNBAN
    // ==========================================
    if (subcommand === 'unban') {
      const modCheck = validateModerator(interaction.member, PermissionFlagsBits.BanMembers);
      if (!modCheck.allowed) {
        return interaction.reply({ embeds: [modCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const userId = interaction.options.getString('user_id').trim();
      const reason = sanitizeReason(interaction.options.getString('alasan'), 'Pencabutan blokir oleh moderator');

      if (!/^\d{17,20}$/.test(userId)) {
        return interaction.reply({
          embeds: [BotEmbed.error('Format ID Tidak Valid', 'ID pengguna Discord harus berupa 17-20 digit angka!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const banInfo = await interaction.guild.bans.fetch(userId).catch(() => null);
      if (!banInfo) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Pengguna Tidak Diblokir', `Pengguna dengan ID \`${userId}\` tidak ditemukan di daftar pemblokiran server ini.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const bannedUser = banInfo.user;
      await interaction.guild.members.unban(userId, `${reason} | Moderator: ${interaction.user.tag}`);

      const modCase = await moderationCaseManager.createCase(interaction.guildId, {
        targetId: userId,
        targetTag: bannedUser.tag,
        moderatorId: interaction.user.id,
        moderatorTag: interaction.user.tag,
        action: 'UNBAN',
        reason,
      });

      const unbanReply = await messageRenderer.render(interaction.guildId, 'MOD_UNBAN_SUCCESS', {
        user: bannedUser,
        guild: interaction.guild,
        moderator: interaction.user,
        reason,
        caseId: modCase.caseNumber,
        userId,
      }).catch(() => null);

      if (unbanReply && (unbanReply.embeds?.length > 0 || unbanReply.content)) {
        await interaction.reply(unbanReply);
      } else {
        await interaction.reply({
          embeds: [
            BotEmbed.success(
              `Pemblokiran Dibatalkan (Kasus #${modCase.caseNumber})`,
              `**Target:** ${bannedUser.tag} (\`${bannedUser.id}\`)\n**Moderator:** ${interaction.user}\n**Kasus:** #${modCase.caseNumber}\n**Alasan:** ${reason}`
            ),
          ],
        });
      }

      await LogManager.logModeration(interaction.guild, {
        action: 'UNBAN',
        moderator: interaction.user,
        target: bannedUser,
        reason,
        fields: [{ name: 'Kasus', value: `#${modCase.caseNumber}`, inline: true }],
      });
      return;
    }

    // ==========================================
    // 3. SUBCOMMAND: KICK
    // ==========================================
    if (subcommand === 'kick') {
      const modCheck = validateModerator(interaction.member, PermissionFlagsBits.KickMembers);
      if (!modCheck.allowed) {
        return interaction.reply({ embeds: [modCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const targetUser = interaction.options.getUser('target');
      const reason = sanitizeReason(interaction.options.getString('alasan'));

      const member = interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null));
      if (!member) {
        return interaction.reply({
          embeds: [BotEmbed.error('Target Tidak Ditemukan', 'Member tersebut tidak ditemukan di server ini!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const hierCheck = validateHierarchy(interaction, targetUser, member, 'kick');
      if (!hierCheck.allowed) {
        return interaction.reply({ embeds: [hierCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      try {
        const kickDm = await messageRenderer.render(interaction.guildId, 'MOD_KICK_DM', {
          user: targetUser,
          member,
          guild: interaction.guild,
          moderator: interaction.user,
          reason,
        });
        await member.send(kickDm).catch(() => {});
      } catch (_) {
        await member.send({
          embeds: [BotEmbed.error('Pemberitahuan Kick', `Anda telah dikeluarkan dari server **${interaction.guild.name}**.\n**Alasan:** ${reason}`)],
        }).catch(() => {});
      }

      await member.kick(`${reason} | Moderator: ${interaction.user.tag}`);

      // Catat Kasus Moderasi ke Database
      const modCase = await moderationCaseManager.createCase(interaction.guildId, {
        targetId: targetUser.id,
        targetTag: targetUser.tag,
        moderatorId: interaction.user.id,
        moderatorTag: interaction.user.tag,
        action: 'KICK',
        reason,
      });

      const kickReply = await messageRenderer.render(interaction.guildId, 'MOD_KICK_SUCCESS', {
        user: targetUser,
        member,
        guild: interaction.guild,
        moderator: interaction.user,
        reason,
        caseId: modCase.caseNumber,
      }).catch(() => null);

      if (kickReply && (kickReply.embeds?.length > 0 || kickReply.content)) {
        await interaction.reply(kickReply);
      } else {
        await interaction.reply({
          embeds: [
            BotEmbed.success(
              `Member Berhasil Dikeluarkan (Kasus #${modCase.caseNumber})`,
              `**Target:** ${targetUser.tag} (\`${targetUser.id}\`)\n**Moderator:** ${interaction.user}\n**Kasus:** #${modCase.caseNumber}\n**Alasan:** ${reason}`
            ),
          ],
        });
      }

      await LogManager.logModeration(interaction.guild, {
        action: 'KICK',
        moderator: interaction.user,
        target: targetUser,
        reason,
        fields: [{ name: 'Kasus', value: `#${modCase.caseNumber}`, inline: true }],
      });
      return;
    }

    // ==========================================
    // 4. SUBCOMMAND: TIMEOUT
    // ==========================================
    if (subcommand === 'timeout') {
      const modCheck = validateModerator(interaction.member, PermissionFlagsBits.ModerateMembers);
      if (!modCheck.allowed) {
        return interaction.reply({ embeds: [modCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const targetUser = interaction.options.getUser('target');
      const reason = sanitizeReason(interaction.options.getString('alasan'));
      const choiceDur = interaction.options.getInteger('durasi');
      const customDurStr = interaction.options.getString('durasi_kustom');

      // Resolusi durasi (pilihan instan vs kustom string)
      let parsedDuration = null;
      if (customDurStr) {
        parsedDuration = parseDuration(customDurStr);
      } else if (choiceDur) {
        parsedDuration = parseDuration(choiceDur);
      } else {
        return interaction.reply({
          embeds: [BotEmbed.error('Durasi Diperlukan', 'Harap pilih salah satu opsi **durasi** atau masukkan **durasi_kustom** (contoh: `15m`, `2h`, `1d`).')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!parsedDuration.valid) {
        return interaction.reply({
          embeds: [BotEmbed.error('Durasi Tidak Valid', parsedDuration.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const member = interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null));
      if (!member) {
        return interaction.reply({
          embeds: [BotEmbed.error('Target Tidak Ditemukan', 'Member tidak ditemukan di server!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const hierCheck = validateHierarchy(interaction, targetUser, member, 'timeout');
      if (!hierCheck.allowed) {
        return interaction.reply({ embeds: [hierCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      await member.timeout(parsedDuration.durationMs, `${reason} | Moderator: ${interaction.user.tag}`);

      try {
        const timeoutDm = await messageRenderer.render(interaction.guildId, 'MOD_TIMEOUT_DM', {
          user: targetUser,
          member,
          guild: interaction.guild,
          moderator: interaction.user,
          reason,
          duration: parsedDuration.formatted,
        });
        await member.send(timeoutDm).catch(() => {});
      } catch (_) {
        await member.send({
          embeds: [BotEmbed.warning('Pemberitahuan Timeout', `Anda telah dibatasi (timeout) di server **${interaction.guild.name}** selama **${parsedDuration.formatted}**.\n**Alasan:** ${reason}`)],
        }).catch(() => {});
      }

      // Catat Kasus Moderasi ke Database
      const modCase = await moderationCaseManager.createCase(interaction.guildId, {
        targetId: targetUser.id,
        targetTag: targetUser.tag,
        moderatorId: interaction.user.id,
        moderatorTag: interaction.user.tag,
        action: 'TIMEOUT',
        reason,
        durationMs: parsedDuration.durationMs,
      });

      const timeoutReply = await messageRenderer.render(interaction.guildId, 'MOD_TIMEOUT_SUCCESS', {
        user: targetUser,
        member,
        guild: interaction.guild,
        moderator: interaction.user,
        reason,
        duration: parsedDuration.formatted,
        caseId: modCase.caseNumber,
      }).catch(() => null);

      if (timeoutReply && (timeoutReply.embeds?.length > 0 || timeoutReply.content)) {
        await interaction.reply(timeoutReply);
      } else {
        await interaction.reply({
          embeds: [
            BotEmbed.success(
              `Member Berhasil Dibatasi (Kasus #${modCase.caseNumber})`,
              `**Target:** ${targetUser.tag} (\`${targetUser.id}\`)\n**Moderator:** ${interaction.user}\n**Kasus:** #${modCase.caseNumber}\n**Durasi:** ${parsedDuration.formatted}\n**Alasan:** ${reason}`
            ),
          ],
        });
      }

      await LogManager.logModeration(interaction.guild, {
        action: 'TIMEOUT',
        moderator: interaction.user,
        target: targetUser,
        reason,
        fields: [
          { name: 'Kasus', value: `#${modCase.caseNumber}`, inline: true },
          { name: 'Durasi', value: parsedDuration.formatted, inline: true },
        ],
      });
      return;
    }

    // ==========================================
    // 5. SUBCOMMAND: UNTIMEOUT
    // ==========================================
    if (subcommand === 'untimeout') {
      const modCheck = validateModerator(interaction.member, PermissionFlagsBits.ModerateMembers);
      if (!modCheck.allowed) {
        return interaction.reply({ embeds: [modCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const targetUser = interaction.options.getUser('target');
      const reason = sanitizeReason(interaction.options.getString('alasan'), 'Pencabutan status pembatasan oleh moderator');

      const member = interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null));
      if (!member) {
        return interaction.reply({
          embeds: [BotEmbed.error('Target Tidak Ditemukan', 'Member tidak ditemukan di server ini!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!member.isCommunicationDisabled()) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Member Tidak Sedang Timeout', `Member ${member} saat ini tidak sedang dalam masa pembatasan (timeout).`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const hierCheck = validateHierarchy(interaction, targetUser, member, 'untimeout');
      if (!hierCheck.allowed) {
        return interaction.reply({ embeds: [hierCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      await member.timeout(null, `Pencabutan timeout: ${reason} | Moderator: ${interaction.user.tag}`);

      try {
        const untimeoutDm = await messageRenderer.render(interaction.guildId, 'MOD_UNTIMEOUT_DM', {
          user: targetUser,
          member,
          guild: interaction.guild,
          moderator: interaction.user,
          reason,
        });
        await member.send(untimeoutDm).catch(() => {});
      } catch (_) {
        await member.send({
          embeds: [BotEmbed.success('Pemberitahuan Pencabutan Timeout', `Status pembatasan (timeout) Anda di server **${interaction.guild.name}** telah dicabut oleh moderator.\n**Alasan:** ${reason}`)],
        }).catch(() => {});
      }

      const modCase = await moderationCaseManager.createCase(interaction.guildId, {
        targetId: targetUser.id,
        targetTag: targetUser.tag,
        moderatorId: interaction.user.id,
        moderatorTag: interaction.user.tag,
        action: 'UNTIMEOUT',
        reason,
      });

      const untimeoutReply = await messageRenderer.render(interaction.guildId, 'MOD_UNTIMEOUT_SUCCESS', {
        user: targetUser,
        member,
        guild: interaction.guild,
        moderator: interaction.user,
        reason,
        caseId: modCase.caseNumber,
      }).catch(() => null);

      if (untimeoutReply && (untimeoutReply.embeds?.length > 0 || untimeoutReply.content)) {
        await interaction.reply(untimeoutReply);
      } else {
        await interaction.reply({
          embeds: [
            BotEmbed.success(
              `Status Timeout Berhasil Dicabut (Kasus #${modCase.caseNumber})`,
              `**Target:** ${targetUser.tag} (\`${targetUser.id}\`)\n**Moderator:** ${interaction.user}\n**Kasus:** #${modCase.caseNumber}\n**Alasan:** ${reason}`
            ),
          ],
        });
      }

      await LogManager.logModeration(interaction.guild, {
        action: 'UNTIMEOUT',
        moderator: interaction.user,
        target: targetUser,
        reason,
        fields: [{ name: 'Kasus', value: `#${modCase.caseNumber}`, inline: true }],
      });
      return;
    }

    // ==========================================
    // 6. SUBCOMMAND: WARN
    // ==========================================
    if (subcommand === 'warn') {
      const modCheck = validateModerator(interaction.member, PermissionFlagsBits.ModerateMembers);
      if (!modCheck.allowed) {
        return interaction.reply({ embeds: [modCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const aksi = interaction.options.getString('aksi');
      const targetUser = interaction.options.getUser('target');

      // A. TAMBAH PERINGATAN (ADD)
      if (aksi === 'add') {
        const rawReason = interaction.options.getString('alasan');
        if (!rawReason) {
          return interaction.reply({
            embeds: [BotEmbed.error('Alasan Diperlukan', 'Harap masukkan opsi `alasan` saat memberikan peringatan baru!')],
            flags: MessageFlags.Ephemeral,
          });
        }

        const reason = sanitizeReason(rawReason);
        const member = interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null));
        const hierCheck = validateHierarchy(interaction, targetUser, member, 'warn');
        if (!hierCheck.allowed) {
          return interaction.reply({ embeds: [hierCheck.errorEmbed], flags: MessageFlags.Ephemeral });
        }

        const { warning, modCase } = await moderationCaseManager.addWarning(interaction.guildId, {
          targetId: targetUser.id,
          targetTag: targetUser.tag,
          moderatorId: interaction.user.id,
          moderatorTag: interaction.user.tag,
          reason,
        });

        if (member) {
          try {
            const warnDm = await messageRenderer.render(interaction.guildId, 'MOD_WARN_DM', {
              user: targetUser,
              member,
              guild: interaction.guild,
              moderator: interaction.user,
              reason,
              caseId: modCase.caseNumber,
            });
            await member.send(warnDm).catch(() => {});
          } catch (_) {
            member.send({
              embeds: [
                BotEmbed.warning(
                  'Peringatan Resmi Diterima',
                  `Anda telah menerima peringatan resmi di **${interaction.guild.name}**.\n` +
                  `**ID Peringatan:** \`${warning.id}\`\n` +
                  `**Nomor Kasus:** \`#${modCase.caseNumber}\`\n` +
                  `**Alasan:** ${reason}\n\n` +
                  `_Harap patuhi peraturan server untuk menghindari sanksi lebih lanjut (Mute/Kick/Ban)._`
                ),
              ],
            }).catch(() => {});
          }
        }

        const activeWarnings = await moderationCaseManager.getWarnings(interaction.guildId, targetUser.id);

        const warnReply = await messageRenderer.render(interaction.guildId, 'MOD_WARN_SUCCESS', {
          user: targetUser,
          member,
          guild: interaction.guild,
          moderator: interaction.user,
          reason,
          caseId: modCase.caseNumber,
        }).catch(() => null);

        if (warnReply && (warnReply.embeds?.length > 0 || warnReply.content)) {
          await interaction.reply(warnReply);
        } else {
          await interaction.reply({
            embeds: [
              BotEmbed.success(
                `Peringatan Berhasil Dicatat (Kasus #${modCase.caseNumber})`,
                `**Target:** ${targetUser.tag} (\`${targetUser.id}\`)\n` +
                `**Moderator:** ${interaction.user}\n` +
                `**Nomor Kasus:** \`#${modCase.caseNumber}\`\n` +
                `**ID Peringatan:** \`${warning.id}\`\n` +
                `**Alasan:** ${reason}\n` +
                `**Total Peringatan Aktif:** ${activeWarnings.length}`
              ),
            ],
          });
        }

        await LogManager.logModeration(interaction.guild, {
          action: 'WARN',
          moderator: interaction.user,
          target: targetUser,
          reason,
          fields: [
            { name: 'Nomor Kasus', value: `#${modCase.caseNumber}`, inline: true },
            { name: 'ID Peringatan', value: `\`${warning.id}\``, inline: true },
            { name: 'Total Aktif', value: `${activeWarnings.length}`, inline: true },
          ],
        });
        return;
      }

      // B. LIHAT DAFTAR PERINGATAN (LIST)
      if (aksi === 'list') {
        const warnings = await moderationCaseManager.getWarnings(interaction.guildId, targetUser.id);
        if (warnings.length === 0) {
          return interaction.reply({
            embeds: [BotEmbed.info('Catatan Bersih', `Pengguna ${targetUser.tag} tidak memiliki riwayat peringatan aktif di database server ini.`)],
            flags: MessageFlags.Ephemeral,
          });
        }

        const embed = new EmbedBuilder()
          .setColor(botConfig.colors.warning || '#F59E0B')
          .setTitle(`📋 Riwayat Peringatan Aktif - ${targetUser.tag}`)
          .setDescription(`Total Peringatan Aktif: **${warnings.length}**`)
          .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
          .setFooter({ text: 'Sistem Moderasi Database Server', iconURL: interaction.guild.iconURL() })
          .setTimestamp();

        warnings.forEach((w, index) => {
          const timeStr = `<t:${Math.floor(new Date(w.createdAt).getTime() / 1000)}:R>`;
          embed.addFields({
            name: `${index + 1}. ID: \`${w.id.substring(0, 8)}...\` (${timeStr})`,
            value: `• **Alasan:** ${w.reason}\n• **Moderator:** <@${w.moderatorId}>`,
            inline: false,
          });
        });

        return interaction.reply({ embeds: [embed] });
      }

      // C. HAPUS PERINGATAN (REMOVE)
      if (aksi === 'remove') {
        const warnId = interaction.options.getString('warn_id');
        if (!warnId) {
          return interaction.reply({
            embeds: [BotEmbed.error('ID Diperlukan', 'Harap masukkan opsi `warn_id` untuk menghapus peringatan tertentu!')],
            flags: MessageFlags.Ephemeral,
          });
        }

        const success = await moderationCaseManager.removeWarning(interaction.guildId, targetUser.id, warnId, interaction.user.id);
        if (!success) {
          return interaction.reply({
            embeds: [BotEmbed.error('Tidak Ditemukan', `Peringatan dengan ID \`${warnId}\` tidak ditemukan atau sudah tidak aktif.`)],
            flags: MessageFlags.Ephemeral,
          });
        }

        return interaction.reply({
          embeds: [
            BotEmbed.success(
              'Peringatan Dihapus',
              `Berhasil menghapus status aktif peringatan \`${warnId}\` dari riwayat ${targetUser.tag}.`
            ),
          ],
        });
      }

      // D. BERSIHKAN SEMUA PERINGATAN (CLEAR)
      if (aksi === 'clear') {
        const reason = sanitizeReason(interaction.options.getString('alasan'), 'Pembersihan catatan oleh staf');
        const clearedCount = await moderationCaseManager.clearWarnings(interaction.guildId, targetUser.id, interaction.user.id, reason);

        return interaction.reply({
          embeds: [
            BotEmbed.success(
              'Semua Peringatan Dibersihkan',
              `Berhasil membersihkan **${clearedCount}** catatan peringatan dari riwayat ${targetUser.tag}.\n**Alasan:** ${reason}`
            ),
          ],
        });
      }
      return;
    }

    // ==========================================
    // 7. SUBCOMMAND: CLEAR / PURGE
    // ==========================================
    if (subcommand === 'clear' || subcommand === 'purge') {
      const modCheck = validateModerator(interaction.member, PermissionFlagsBits.ManageMessages);
      if (!modCheck.allowed) {
        return interaction.reply({ embeds: [modCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const amount = interaction.options.getInteger('jumlah');
      const target = interaction.options.getUser('target');
      const filter = interaction.options.getString('filter') || 'all';

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      try {
        const messages = await interaction.channel.messages.fetch({ limit: amount });
        let filtered = Array.from(messages.values());

        // Filter Pengguna Tertentu
        if (target) {
          filtered = filtered.filter((m) => m.author.id === target.id);
        }

        // Filter Jenis Pesan Khusus
        if (filter === 'bots') {
          filtered = filtered.filter((m) => m.author.bot);
        } else if (filter === 'users') {
          filtered = filtered.filter((m) => !m.author.bot);
        } else if (filter === 'attachments') {
          filtered = filtered.filter((m) => m.attachments.size > 0);
        } else if (filter === 'links') {
          const urlRegex = /(https?:\/\/[^\s]+)/gi;
          filtered = filtered.filter((m) => urlRegex.test(m.content));
        }

        // Aturan Discord: Pesan yang berusia lebih dari 14 hari tidak dapat di-bulk delete
        const twoWeeksAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
        const validMessages = filtered.filter((m) => m.createdTimestamp > twoWeeksAgo);

        if (validMessages.length === 0) {
          return interaction.editReply({
            embeds: [
              BotEmbed.warning(
                'Tidak Ada Pesan yang Memenuhi Syarat',
                'Tidak ditemukan pesan yang cocok dengan filter atau semua pesan berusia lebih dari 14 hari (tidak dapat dihapus massal oleh Discord API).'
              ),
            ],
          });
        }

        const deleted = await interaction.channel.bulkDelete(validMessages, true);

        // Catat ke Audit Trail Database & Event Bus
        await moderationCaseManager.recordPurge(interaction.guildId, {
          channelId: interaction.channelId,
          moderatorId: interaction.user.id,
          moderatorTag: interaction.user.tag,
          count: deleted.size,
          filter,
          reason: `Purge ${deleted.size} pesan (Filter: ${filter})`,
        });

        await interaction.editReply({
          embeds: [
            BotEmbed.success(
              'Pembersihan Pesan Massal Berhasil (Purge)',
              `Berhasil menghapus **${deleted.size}** pesan di ${interaction.channel}.\n` +
              `• **Filter:** \`${filter}\`\n` +
              `• **Target:** ${target ? target.tag : 'Semua Anggota'}\n` +
              `• **Catatan:** Pesan >14 hari otomatis diabaikan sesuai limitasi Discord.`
            ),
          ],
        });

        await LogManager.logModeration(interaction.guild, {
          action: 'CLEAR MESSAGES',
          moderator: interaction.user,
          target: target ? target.tag : 'Semua Pengguna',
          reason: `Membersihkan ${deleted.size} pesan di saluran ${interaction.channel} (Filter: ${filter})`,
          fields: [
            { name: 'Saluran', value: `${interaction.channel}`, inline: true },
            { name: 'Jumlah Dihapus', value: `**${deleted.size}** Pesan`, inline: true },
          ],
        });
      } catch (error) {
        console.error('[PURGE ERROR]', error);
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Menghapus Pesan', `Terjadi kesalahan sistem: ${error.message}`)],
        });
      }
      return;
    }

    // ==========================================
    // 8. SUBCOMMAND: SLOWMODE
    // ==========================================
    if (subcommand === 'slowmode') {
      const modCheck = validateModerator(interaction.member, PermissionFlagsBits.ManageChannels);
      if (!modCheck.allowed) {
        return interaction.reply({ embeds: [modCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const seconds = interaction.options.getInteger('detik');
      const targetChan = interaction.options.getChannel('saluran') || interaction.channel;

      try {
        await targetChan.setRateLimitPerUser(seconds);

        if (seconds === 0) {
          return interaction.reply({
            embeds: [BotEmbed.success('Slowmode Dinonaktifkan', `Member sekarang dapat mengirim pesan tanpa jeda waktu di ${targetChan}.`)],
          });
        }

        return interaction.reply({
          embeds: [
            BotEmbed.success(
              'Slowmode Diaktifkan',
              `Jeda waktu pengiriman pesan di ${targetChan} telah diatur ke **${seconds} detik** per member.`
            ),
          ],
        });
      } catch (error) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Mengatur Slowmode', 'Bot tidak memiliki izin yang cukup untuk mengedit saluran ini!')],
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // ==========================================
    // 9. SUBCOMMAND: LOCKDOWN
    // ==========================================
    if (subcommand === 'lockdown') {
      const modCheck = validateModerator(interaction.member, PermissionFlagsBits.ManageChannels);
      if (!modCheck.allowed) {
        return interaction.reply({ embeds: [modCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const targetChannel = interaction.options.getChannel('saluran') || interaction.channel;
      const reason = sanitizeReason(interaction.options.getString('alasan'), 'Situasi darurat / Pengamanan server');

      if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
        return interaction.reply({
          embeds: [BotEmbed.error('Izin Bot Kurang', 'Bot memerlukan izin **Manage Channels** untuk mengunci saluran!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      try {
        const everyoneRole = interaction.guild.roles.everyone;
        await targetChannel.permissionOverwrites.edit(
          everyoneRole,
          {
            SendMessages: false,
            AddReactions: false,
            CreatePublicThreads: false,
            CreatePrivateThreads: false,
          },
          { reason: `LOCKDOWN: ${reason} | Moderator: ${interaction.user.tag}` }
        );

        const alertEmbed = new EmbedBuilder()
          .setColor(botConfig.colors.danger || '#EF4444')
          .setTitle('🔒 SALURAN DIKUNCI SEMENTARA (LOCKDOWN)')
          .setDescription(
            `Saluran ini telah dikunci sementara oleh moderator server.\n` +
            `Semua member biasa tidak dapat mengirim pesan hingga situasi kembali kondusif.\n\n` +
            `**Alasan:** ${reason}\n` +
            `**Petugas:** ${interaction.user}`
          )
          .setFooter({ text: 'Sistem Keamanan Server', iconURL: interaction.guild.iconURL() })
          .setTimestamp();

        await targetChannel.send({ embeds: [alertEmbed] });

        await interaction.reply({
          embeds: [BotEmbed.success('Saluran Berhasil Dikunci', `Saluran ${targetChannel} sekarang dalam mode **LOCKDOWN**.\n**Alasan:** ${reason}`)],
          flags: MessageFlags.Ephemeral,
        });

        await LogManager.logModeration(interaction.guild, {
          action: 'LOCKDOWN',
          moderator: interaction.user,
          target: targetChannel.name,
          reason,
          fields: [{ name: 'Saluran', value: `${targetChannel}`, inline: true }],
        });
      } catch (err) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Mengunci Saluran', `Terjadi kesalahan: ${err.message}`)],
          flags: MessageFlags.Ephemeral,
        });
      }
      return;
    }

    // ==========================================
    // 10. SUBCOMMAND: UNLOCK
    // ==========================================
    if (subcommand === 'unlock') {
      const modCheck = validateModerator(interaction.member, PermissionFlagsBits.ManageChannels);
      if (!modCheck.allowed) {
        return interaction.reply({ embeds: [modCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const targetChannel = interaction.options.getChannel('saluran') || interaction.channel;
      const reason = sanitizeReason(interaction.options.getString('alasan'), 'Situasi telah kondusif / Kembali normal');

      if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
        return interaction.reply({
          embeds: [BotEmbed.error('Izin Bot Kurang', 'Bot memerlukan izin **Manage Channels** untuk membuka kunci saluran!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      try {
        const everyoneRole = interaction.guild.roles.everyone;
        await targetChannel.permissionOverwrites.edit(
          everyoneRole,
          {
            SendMessages: null,
            AddReactions: null,
            CreatePublicThreads: null,
            CreatePrivateThreads: null,
          },
          { reason: `UNLOCK: ${reason} | Moderator: ${interaction.user.tag}` }
        );

        const unlockEmbed = new EmbedBuilder()
          .setColor(botConfig.colors.success || '#10B981')
          .setTitle('🔓 SALURAN TELAH DIBUKA KEMBALI')
          .setDescription(
            `Kunci pembatasan pada saluran ini telah dicabut.\n` +
            `Member sekarang dapat kembali mengirim pesan seperti biasa.\n\n` +
            `**Catatan:** ${reason}\n` +
            `**Petugas:** ${interaction.user}`
          )
          .setFooter({ text: 'Sistem Keamanan Server', iconURL: interaction.guild.iconURL() })
          .setTimestamp();

        await targetChannel.send({ embeds: [unlockEmbed] });

        await interaction.reply({
          embeds: [BotEmbed.success('Saluran Berhasil Dibuka', `Saluran ${targetChannel} telah kembali dibuka dan dapat digunakan.`)],
          flags: MessageFlags.Ephemeral,
        });

        await LogManager.logModeration(interaction.guild, {
          action: 'UNLOCK',
          moderator: interaction.user,
          target: targetChannel.name,
          reason,
          fields: [{ name: 'Saluran', value: `${targetChannel}`, inline: true }],
        });
      } catch (err) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Membuka Saluran', `Terjadi kesalahan: ${err.message}`)],
          flags: MessageFlags.Ephemeral,
        });
      }
      return;
    }

    // ==========================================
    // 11. SUBCOMMAND: CASE
    // ==========================================
    if (subcommand === 'case') {
      const caseNumber = interaction.options.getInteger('nomor');
      const modCase = await moderationCaseManager.getCase(interaction.guildId, caseNumber);

      if (!modCase) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Kasus Tidak Ditemukan', `Kasus **#${caseNumber}** tidak ditemukan di server ini.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const statusMap = {
        ACTIVE: '🟢 Aktif',
        EXPIRED: '⚪ Berakhir',
        REVOKED: '🟡 Dicabut (Revoked)',
        APPEALED: '🔵 Dalam Peninjauan Banding',
      };

      const embed = BotEmbed.info(
        `🛡️ Detail Kasus Moderasi #${modCase.caseNumber}`,
        `Informasi lengkap mengenai tindakan sanksi yang tercatat di database server.`
      ).addFields(
        { name: '📌 Jenis Tindakan', value: `\`${modCase.action}\``, inline: true },
        { name: '⚖️ Status Kasus', value: statusMap[modCase.status] || modCase.status, inline: true },
        { name: '👤 Target Member', value: `<@${modCase.targetId}> (\`${modCase.targetId}\`)`, inline: false },
        { name: '👮 Petugas Moderator', value: `<@${modCase.moderatorId}> (\`${modCase.moderatorId}\`)`, inline: false },
        { name: '📝 Alasan Tindakan', value: modCase.reason || 'Tidak ada alasan', inline: false },
        { name: '📅 Waktu Kasus', value: `<t:${Math.floor(new Date(modCase.createdAt).getTime() / 1000)}:F>`, inline: false }
      );

      if (modCase.durationMs) {
        embed.addFields({ name: '⏳ Durasi Sanksi', value: formatDurationMs(modCase.durationMs), inline: true });
      }

      if (modCase.appealReason) {
        embed.addFields({ name: '📩 Alasan Banding Member', value: modCase.appealReason, inline: false });
      }

      return interaction.reply({ embeds: [embed] });
    }

    // ==========================================
    // 12. SUBCOMMAND: HISTORY
    // ==========================================
    if (subcommand === 'history') {
      const targetUser = interaction.options.getUser('target');
      const cases = await moderationCaseManager.getUserCases(interaction.guildId, targetUser.id, 10);
      const activeWarnings = await moderationCaseManager.getWarnings(interaction.guildId, targetUser.id);

      if (cases.length === 0 && activeWarnings.length === 0) {
        return interaction.reply({
          embeds: [BotEmbed.success('Riwayat Bersih', `Member ${targetUser} (\`${targetUser.tag}\`) memiliki catatan 100% bersih tanpa kasus sanksi atau peringatan aktif di server ini.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const embed = BotEmbed.info(
        `📜 Riwayat Kasus Moderasi - ${targetUser.tag}`,
        `• Total Kasus Sanksi: **${cases.length}**\n• Peringatan Aktif: **${activeWarnings.length}**`
      ).setThumbnail(targetUser.displayAvatarURL({ dynamic: true }));

      cases.forEach((c) => {
        const timeStr = `<t:${Math.floor(new Date(c.createdAt).getTime() / 1000)}:R>`;
        embed.addFields({
          name: `Kasus #${c.caseNumber} • [${c.action}] (${c.status})`,
          value: `> **Alasan:** ${c.reason}\n> **Oleh:** <@${c.moderatorId}> (${timeStr})`,
          inline: false,
        });
      });

      return interaction.reply({ embeds: [embed] });
    }

    // ==========================================
    // 13. SUBCOMMAND: APPEAL
    // ==========================================
    if (subcommand === 'appeal') {
      const caseNumber = interaction.options.getInteger('nomor');
      const reason = sanitizeReason(interaction.options.getString('alasan'));

      try {
        const updated = await moderationCaseManager.submitAppeal(interaction.guildId, caseNumber, interaction.user.id, reason);

        // Notifikasi ke saluran log jika ada
        const serverConfig = getServerConfig(interaction.guildId);
        const logChannelId = serverConfig?.logModChannel || serverConfig?.logChannel;
        if (logChannelId) {
          const logChan = interaction.guild.channels.cache.get(logChannelId);
          if (logChan) {
            const appealAlert = BotEmbed.warning(
              `📩 Pengajuan Banding Kasus #${caseNumber}`,
              `Seorang member telah mengajukan banding atas sanksi hukuman yang diterimanya.`
            ).addFields(
              { name: 'Pemohon', value: `${interaction.user} (\`${interaction.user.id}\`)`, inline: true },
              { name: 'Jenis Sanksi', value: `\`${updated.action}\``, inline: true },
              { name: 'Alasan Banding', value: reason, inline: false }
            );
            await logChan.send({ embeds: [appealAlert] }).catch(() => {});
          }
        }

        return interaction.reply({
          embeds: [BotEmbed.success('Banding Berhasil Diajukan', `Pengajuan banding Anda untuk **Kasus #${caseNumber}** telah diterima dan akan ditinjau oleh tim moderator server.`)],
          flags: MessageFlags.Ephemeral,
        });
      } catch (err) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Mengajukan Banding', err.message)],
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // ==========================================
    // 14. SUBCOMMAND: MODLOG (CONFIG PER GUILD)
    // ==========================================
    if (subcommand === 'modlog') {
      const modCheck = validateModerator(interaction.member, PermissionFlagsBits.ManageGuild);
      if (!modCheck.allowed) {
        return interaction.reply({ embeds: [modCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const channel = interaction.options.getChannel('saluran');
      await moderationCaseManager.setModLogChannel(interaction.guildId, channel.id, interaction.user.id);

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Saluran Log Moderasi Berhasil Diperbarui',
            `Seluruh audit tindakan moderasi (**Ban, Kick, Timeout, Warn, Purge**) server ini kini akan dicatat secara otomatis ke ${channel}.`
          ).addFields(
            { name: '📍 Saluran Baru', value: `${channel} (\`${channel.id}\`)`, inline: true },
            { name: '👮 Dikonfigurasi Oleh', value: `${interaction.user}`, inline: true }
          ),
        ],
      });
    }

    // ==========================================
    // 15. SUBCOMMAND: CONFIG (CONFIG PER GUILD)
    // ==========================================
    if (subcommand === 'config') {
      const modCheck = validateModerator(interaction.member, PermissionFlagsBits.ManageGuild);
      if (!modCheck.allowed) {
        return interaction.reply({ embeds: [modCheck.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const modRole = interaction.options.getRole('mod_role');
      if (modRole) {
        await moderationCaseManager.setModRole(interaction.guildId, modRole.id, interaction.user.id);
      }

      const modCfg = await moderationCaseManager.getModerationConfig(interaction.guildId);

      const embed = BotEmbed.info(
        `⚙️ Konfigurasi Moderasi & Keamanan • ${interaction.guild.name}`,
        'Pengaturan terisolasi khusus untuk server ini yang tersimpan di database bot.'
      ).addFields(
        {
          name: '📋 Saluran Log Moderasi',
          value: modCfg.logModChannel ? `<#${modCfg.logModChannel}> (\`${modCfg.logModChannel}\`)` : '⚪ _Belum diatur (Gunakan `/mod modlog`)_',
          inline: false,
        },
        {
          name: '🛡️ Role Staf Moderator',
          value: modCfg.modRole ? `<@&${modCfg.modRole}> (\`${modCfg.modRole}\`)` : '⚪ _Hanya mengandalkan Izin Discord default_',
          inline: false,
        },
        {
          name: '🤖 Status Proteksi Otomatis (AutoMod & Anti-Raid)',
          value:
            `• Anti-Spam: ${modCfg.antiSpam ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
            `• Anti-Invite: ${modCfg.antiInvite ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
            `• Anti-Raid: ${modCfg.antiRaid ? '🟢 Aktif' : '🔴 Nonaktif'}\n` +
            `• Anti-Nuke: ${modCfg.antiNukeEnabled ? '🟢 Aktif' : '🔴 Nonaktif'}`,
          inline: false,
        }
      );

      return interaction.reply({ embeds: [embed] });
    }
  },
};
