const {
  MessageFlags,
  EmbedBuilder,
  PermissionFlagsBits,
} = require('discord.js');
const { getServerConfig, updateServerConfig, addWarning, getWarnings } = require('../../config/database.js');
const { getUser, addBalance, removeBalance, transferBalance, addShopItem } = require('../../utils/economyManager.js');
const economyService = require('../../utils/economyService.js');
const { getUserData, updateUserProfile, addXp, setLevel, setXp } = require('../../utils/levelManager.js');
const { LogManager } = require('../../utils/logManager.js');
const { createTttGame, buildTttEmbed, buildTttComponents } = require('../../utils/games/tictactoeGame.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  customId: 'nav_modal',

  async execute(interaction, client) {
    const [, modalType] = interaction.customId.split('|');

    // =========================================================================
    // 1. MODERASI: Banding Member
    // =========================================================================
    if (modalType === 'mod_appeal') {
      const sanksiJenis = interaction.fields.getTextInputValue('sanksi_jenis');
      const alasanBanding = interaction.fields.getTextInputValue('alasan_banding');

      const appealEmbed = new EmbedBuilder()
        .setColor(config.colors.warning)
        .setTitle('⚖️ Permohonan Banding Sanksi Masuk')
        .setDescription(
          `**Pemohon:** ${interaction.user} (\`${interaction.user.id}\`)\n` +
          `**Jenis Sanksi:** \`${sanksiJenis}\`\n\n` +
          `**Alasan Banding:**\n> ${alasanBanding}`
        )
        .setFooter({ text: 'Sistem Permohonan Banding Silhouette Bot' })
        .setTimestamp();

      const cfg = getServerConfig(interaction.guildId);
      const logChanId = cfg.logModChannel || cfg.logChannel;
      if (logChanId) {
        const logChan = interaction.guild.channels.cache.get(logChanId);
        if (logChan && logChan.isTextBased()) {
          await logChan.send({ embeds: [appealEmbed] }).catch(() => {});
        }
      }

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Banding Berhasil Terkirim',
            'Permohonan banding Anda telah diteruskan ke tim moderator server untuk ditinjau. Harap tunggu keputusan staf.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // =========================================================================
    // 2. MODERASI: Sanksi Cepat Staf
    // =========================================================================
    if (modalType === 'mod_action') {
      const targetId = interaction.fields.getTextInputValue('target_id').trim();
      const tindakan = interaction.fields.getTextInputValue('tindakan').trim().toLowerCase();
      const durasiStr = interaction.fields.getTextInputValue('durasi').trim();
      const alasan = interaction.fields.getTextInputValue('alasan').trim();

      const member = interaction.guild.members.cache.get(targetId) || (await interaction.guild.members.fetch(targetId).catch(() => null));
      if (!member) {
        return interaction.reply({
          embeds: [BotEmbed.error('Target Tidak Ditemukan', `Member dengan ID \`${targetId}\` tidak ditemukan di server ini.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      // BAN
      if (tindakan === 'ban') {
        if (!member.bannable) {
          return interaction.reply({ content: '❌ Bot tidak memiliki hierarki izin untuk membanned member ini.', flags: MessageFlags.Ephemeral });
        }
        await member.ban({ reason: `${alasan} | Eksekusi Modal oleh ${interaction.user.tag}` });
        await LogManager.logModeration(interaction.guild, { action: 'BAN', moderator: interaction.user, target: member.user, reason: alasan });
        return interaction.reply({ embeds: [BotEmbed.success('Member Dibanned', `Berhasil membanned ${member.user.tag} secara permanen.`)], flags: MessageFlags.Ephemeral });
      }

      // KICK
      if (tindakan === 'kick') {
        if (!member.kickable) {
          return interaction.reply({ content: '❌ Bot tidak memiliki hierarki izin untuk mengeluarkan member ini.', flags: MessageFlags.Ephemeral });
        }
        await member.kick(`${alasan} | Eksekusi Modal oleh ${interaction.user.tag}`);
        await LogManager.logModeration(interaction.guild, { action: 'KICK', moderator: interaction.user, target: member.user, reason: alasan });
        return interaction.reply({ embeds: [BotEmbed.success('Member Dikeluarkan', `Berhasil mengeluarkan ${member.user.tag}.`)], flags: MessageFlags.Ephemeral });
      }

      // TIMEOUT
      if (tindakan === 'timeout') {
        let ms = 10 * 60 * 1000;
        if (durasiStr.endsWith('m')) ms = parseInt(durasiStr) * 60 * 1000;
        else if (durasiStr.endsWith('h')) ms = parseInt(durasiStr) * 3600 * 1000;
        else if (durasiStr.endsWith('d')) ms = parseInt(durasiStr) * 86400 * 1000;
        else if (durasiStr.endsWith('w')) ms = parseInt(durasiStr) * 7 * 86400 * 1000;

        await member.timeout(ms, `${alasan} | Moderator: ${interaction.user.tag}`);
        await LogManager.logModeration(interaction.guild, { action: 'TIMEOUT', moderator: interaction.user, target: member.user, reason: alasan, fields: [{ name: 'Durasi', value: durasiStr || '10m', inline: true }] });
        return interaction.reply({ embeds: [BotEmbed.success('Member Dibatasi', `Berhasil menerapkan timeout kepada ${member.user.tag} (${durasiStr || '10m'}).`)], flags: MessageFlags.Ephemeral });
      }

      // WARN
      if (tindakan === 'warn') {
        const newWarn = addWarning(interaction.guildId, targetId, { moderatorId: interaction.user.id, moderatorTag: interaction.user.tag, reason: alasan });
        await LogManager.logModeration(interaction.guild, { action: 'WARN', moderator: interaction.user, target: member.user, reason: alasan });
        return interaction.reply({ embeds: [BotEmbed.success('Peringatan Diberikan', `Berhasil memberikan peringatan resmi kepada ${member.user.tag} (ID: \`${newWarn.id}\`).`)], flags: MessageFlags.Ephemeral });
      }

      return interaction.reply({ content: '⚠️ Tindakan tidak dikenali. Pilih salah satu: `ban`, `kick`, `timeout`, atau `warn`.', flags: MessageFlags.Ephemeral });
    }

    // =========================================================================
    // 3. MODERASI: Warn
    // =========================================================================
    if (modalType === 'mod_warn') {
      const targetId = interaction.fields.getTextInputValue('target_id').trim();
      const alasan = interaction.fields.getTextInputValue('alasan').trim();

      const member = interaction.guild.members.cache.get(targetId) || (await interaction.guild.members.fetch(targetId).catch(() => null));
      const targetUser = member ? member.user : await client.users.fetch(targetId).catch(() => null);

      if (!targetUser) {
        return interaction.reply({ content: `❌ Pengguna dengan ID \`${targetId}\` tidak valid.`, flags: MessageFlags.Ephemeral });
      }

      const newWarn = addWarning(interaction.guildId, targetId, { moderatorId: interaction.user.id, moderatorTag: interaction.user.tag, reason: alasan });
      if (member) {
        member.send({
          embeds: [BotEmbed.warning('Peringatan Resmi Diterima', `Anda telah menerima peringatan di **${interaction.guild.name}**.\n**Alasan:** ${alasan}`)],
        }).catch(() => {});
      }

      await LogManager.logModeration(interaction.guild, { action: 'WARN', moderator: interaction.user, target: targetUser, reason: alasan });
      return interaction.reply({ embeds: [BotEmbed.success('Peringatan Tercatat', `Peringatan \`${newWarn.id}\` berhasil diberikan kepada ${targetUser.tag}.`)], flags: MessageFlags.Ephemeral });
    }

    // =========================================================================
    // 4. MODERASI: Purge / Clear Chat
    // =========================================================================
    if (modalType === 'mod_clear') {
      const jumlah = Math.min(100, Math.max(1, parseInt(interaction.fields.getTextInputValue('jumlah')) || 10));
      const targetId = interaction.fields.getTextInputValue('target_id').trim();

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const messages = await interaction.channel.messages.fetch({ limit: jumlah });
      let filtered = messages;
      if (targetId) {
        filtered = messages.filter((m) => m.author.id === targetId);
      }
      const twoWeeksAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
      const validMessages = filtered.filter((m) => m.createdTimestamp > twoWeeksAgo);

      const deleted = await interaction.channel.bulkDelete(validMessages, true);
      return interaction.editReply({ embeds: [BotEmbed.success('Pesan Dihapus', `Berhasil membersihkan **${deleted.size}** pesan di saluran ini.`)] });
    }

    // =========================================================================
    // 5. KEAMANAN: Lapor Ancaman / Celah
    // =========================================================================
    if (modalType === 'sec_report_threat') {
      const judul = interaction.fields.getTextInputValue('judul');
      const pelaku = interaction.fields.getTextInputValue('pelaku');
      const kronologi = interaction.fields.getTextInputValue('kronologi');

      const threatEmbed = new EmbedBuilder()
        .setColor(config.colors.danger)
        .setTitle(`🚨 LAPORAN ANCAMAN MASUK: ${judul}`)
        .setDescription(
          `**Pelapor:** ${interaction.user} (\`${interaction.user.id}\`)\n` +
          `**Terduga Pelaku:** ${pelaku || '`Tidak Dicantumkan`'}\n\n` +
          `**Kronologi & Bukti:**\n> ${kronologi}`
        )
        .setFooter({ text: 'Silhouette Bot Cyber Threat Intelligence' })
        .setTimestamp();

      const cfg = getServerConfig(interaction.guildId);
      const logChanId = cfg.logModChannel || cfg.logChannel;
      if (logChanId) {
        const logChan = interaction.guild.channels.cache.get(logChanId);
        if (logChan && logChan.isTextBased()) {
          await logChan.send({ embeds: [threatEmbed] }).catch(() => {});
        }
      }

      return interaction.reply({
        embeds: [BotEmbed.success('Laporan Diterima', 'Laporan ancaman keamanan Anda telah berhasil dikirimkan kepada tim administrator server.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // =========================================================================
    // 6. KEAMANAN: Konfigurasi Automod Admin
    // =========================================================================
    if (modalType === 'sec_config') {
      const antiInvite = interaction.fields.getTextInputValue('anti_invite').trim().toLowerCase() === 'true';
      const antiSpam = interaction.fields.getTextInputValue('anti_spam').trim().toLowerCase() === 'true';
      const antiRaidDays = parseInt(interaction.fields.getTextInputValue('anti_raid')) || 0;
      const logChannelId = interaction.fields.getTextInputValue('log_channel_id').trim();

      const updates = {
        antiInvite,
        antiSpam,
        antiRaidMinAgeDays: antiRaidDays,
      };
      if (logChannelId) updates.logChannel = logChannelId;

      updateServerConfig(interaction.guildId, updates);
      return interaction.reply({ embeds: [BotEmbed.success('Pengaturan Disimpan', 'Konfigurasi filter keamanan automod berhasil diperbarui.')], flags: MessageFlags.Ephemeral });
    }

    // =========================================================================
    // 7. VERIFIKASI: Konfigurasi Admin
    // =========================================================================
    if (modalType === 'verify_admin_config') {
      const roleId = interaction.fields.getTextInputValue('role_id').trim();
      const unverifiedRoleId = interaction.fields.getTextInputValue('unverified_role_id').trim();
      const minAge = parseInt(interaction.fields.getTextInputValue('min_age_days')) || 0;
      const minTrust = Math.min(100, Math.max(0, parseInt(interaction.fields.getTextInputValue('min_trust_score')) || 40));
      const maxAttempts = Math.min(5, Math.max(1, parseInt(interaction.fields.getTextInputValue('max_attempts')) || 3));

      const updates = {
        verifyRole: roleId,
        verifyMinAccountAgeDays: minAge,
        verifyMinTrustScore: minTrust,
        verifyMaxAttempts: maxAttempts,
      };
      if (unverifiedRoleId) updates.verifyRemoveRole = unverifiedRoleId;

      updateServerConfig(interaction.guildId, updates);
      return interaction.reply({ embeds: [BotEmbed.success('Parameter Disimpan', 'Parameter sistem verifikasi berhasil disimpan.')], flags: MessageFlags.Ephemeral });
    }

    // =========================================================================
    // 8. SETUP: Quick Setup
    // =========================================================================
    if (modalType === 'setup_quick') {
      const welcomeChan = interaction.fields.getTextInputValue('welcome_channel_id').trim();
      const leaveChan = interaction.fields.getTextInputValue('leave_channel_id').trim();
      const ticketCat = interaction.fields.getTextInputValue('ticket_category_id').trim();
      const staffRole = interaction.fields.getTextInputValue('staff_role_id').trim();

      const updates = {};
      if (welcomeChan) { updates.welcomeChannel = welcomeChan; updates.welcomeEnabled = true; }
      if (leaveChan) { updates.leaveChannel = leaveChan; updates.leaveEnabled = true; }
      if (ticketCat) updates.ticketCategory = ticketCat;
      if (staffRole) updates.ticketStaffRole = staffRole;

      updateServerConfig(interaction.guildId, updates);
      return interaction.reply({ embeds: [BotEmbed.success('Setup Cepat Selesai', 'Konfigurasi saluran dan peran server telah diperbarui.')], flags: MessageFlags.Ephemeral });
    }

    // =========================================================================
    // 9. INFO: Ubah Bio Profil
    // =========================================================================
    if (modalType === 'info_bio') {
      const bio = interaction.fields.getTextInputValue('bio').trim();
      const quote = interaction.fields.getTextInputValue('quote').trim();

      const finalBio = quote ? `${bio}\n💬 "${quote}"` : bio;
      updateUserProfile(interaction.guildId, interaction.user.id, { bio: finalBio });

      return interaction.reply({ embeds: [BotEmbed.success('Bio Diperbarui', 'Bio profil warga Anda telah berhasil disimpan dan tampil di `/info user`!')], flags: MessageFlags.Ephemeral });
    }

    // =========================================================================
    // 10. INFO: Lookup User Admin
    // =========================================================================
    if (modalType === 'info_lookup') {
      const targetId = interaction.fields.getTextInputValue('target_id').trim();
      const user = await client.users.fetch(targetId).catch(() => null);
      if (!user) {
        return interaction.reply({ content: `❌ Pengguna dengan ID \`${targetId}\` tidak ditemukan di Discord.`, flags: MessageFlags.Ephemeral });
      }
      const member = interaction.guild.members.cache.get(targetId);
      const eco = getUser(interaction.guildId, targetId);
      const lvl = getUserData(interaction.guildId, targetId);
      const warns = getWarnings(interaction.guildId, targetId);

      const embed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle(`🔍 Intelijen Akun: ${user.tag}`)
        .setThumbnail(user.displayAvatarURL({ dynamic: true }))
        .setDescription(
          `• **ID Akun:** \`${user.id}\`\n` +
          `• **Dibuat:** <t:${Math.floor(user.createdTimestamp / 1000)}:R>\n` +
          `• **Status Server:** ${member ? `Bergabung <t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'Tidak ada di server ini'}\n` +
          `• **Peran Tertinggi:** ${member?.roles?.highest || 'None'}\n` +
          `• **Total Peringatan:** \`${warns.length} Teguran\`\n` +
          `• **Saldo Kas:** \`${(eco.balance || 0).toLocaleString('id-ID')} Koin\` (Bank: \`${(eco.bank || 0).toLocaleString('id-ID')}\`)\n` +
          `• **XP & Level:** \`Level ${lvl.level || 0}\` (\`${(lvl.xp || 0).toLocaleString('id-ID')} XP\`)`
        )
        .setTimestamp();

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    // =========================================================================
    // 11. EKONOMI: Transfer Koin Member
    // =========================================================================
    if (modalType === 'eco_transfer') {
      const targetId = interaction.fields.getTextInputValue('target_id').trim();
      const amount = parseInt(interaction.fields.getTextInputValue('amount'));
      const note = interaction.fields.getTextInputValue('note').trim();

      if (isNaN(amount) || amount <= 0) {
        return interaction.reply({ content: '❌ Jumlah koin yang ditransfer harus berupa angka positif.', flags: MessageFlags.Ephemeral });
      }

      try {
        const res = await economyService.transfer({
          guildId: interaction.guildId,
          senderId: interaction.user.id,
          receiverId: targetId,
          amount
        });

        return interaction.reply({
          embeds: [
            BotEmbed.success(
              'Transfer Koin Berhasil',
              `Berhasil mengirimkan **${amount.toLocaleString('id-ID')} Koin** kepada <@${targetId}>!\n` +
              (note ? `**Catatan:** ${note}\n` : '') +
              `**Sisa Saldo Anda:** ${res.senderWallet.toLocaleString('id-ID')} Koin`
            ),
          ],
        });
      } catch (err) {
        return interaction.reply({ content: `❌ Gagal transfer: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    // =========================================================================
    // 12. EKONOMI: Admin Funds Adjustment
    // =========================================================================
    if (modalType === 'eco_admin_funds') {
      const action = interaction.fields.getTextInputValue('action').trim().toLowerCase();
      const targetId = interaction.fields.getTextInputValue('target_id').trim();
      const amount = parseInt(interaction.fields.getTextInputValue('amount'));
      const reason = interaction.fields.getTextInputValue('reason').trim();

      if (isNaN(amount) || amount <= 0) {
        return interaction.reply({ content: '❌ Jumlah koin harus berupa angka positif.', flags: MessageFlags.Ephemeral });
      }

      const isAdd = action.includes('tambah') || action === 'add';
      const isRemove = action.includes('kurang') || action === 'remove';

      if (!isAdd && !isRemove) {
        return interaction.reply({ content: '❌ Aksi tidak valid. Ketik `tambah` atau `kurangi`.', flags: MessageFlags.Ephemeral });
      }

      try {
        const res = await economyService.adminAdjust({
          guildId: interaction.guildId,
          targetId,
          adminId: interaction.user.id,
          type: isAdd ? 'add' : 'remove',
          amount,
          reason
        });

        return interaction.reply({
          embeds: [
            BotEmbed.success(
              'Saldo Berhasil Disesuaikan',
              `**Target:** <@${targetId}>\n**Aksi:** ${isAdd ? 'TAMBAH' : 'KURANGI'}\n**Jumlah:** ${amount.toLocaleString('id-ID')} Koin\n**Alasan:** ${reason || 'Tidak ada alasan'}\n**Saldo Baru:** ${res.account.wallet.toLocaleString('id-ID')} Koin`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      } catch (err) {
        return interaction.reply({ content: `❌ Gagal menyesuaikan saldo: ${err.message}`, flags: MessageFlags.Ephemeral });
      }
    }

    // =========================================================================
    // 13. EKONOMI: Tambah Item Toko Admin
    // =========================================================================
    if (modalType === 'eco_add_item') {
      const name = interaction.fields.getTextInputValue('name').trim();
      const price = parseInt(interaction.fields.getTextInputValue('price'));
      const desc = interaction.fields.getTextInputValue('description').trim();
      const roleId = interaction.fields.getTextInputValue('role_id').trim();

      if (isNaN(price) || price <= 0) {
        return interaction.reply({ content: '❌ Harga barang harus berupa angka positif.', flags: MessageFlags.Ephemeral });
      }

      const type = roleId ? 'role' : 'item';
      addShopItem(interaction.guildId, name, desc, price, type, roleId || null);

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Barang Ditambahkan ke Toko',
            `**Nama:** ${name}\n**Harga:** ${price.toLocaleString('id-ID')} Koin\n**Keterangan:** ${desc}\n**Tipe:** ${type === 'role' ? `Role (<@&${roleId}>)` : 'Barang Biasa'}`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // =========================================================================
    // 14. LEVEL: Kustomisasi Kartu Rank
    // =========================================================================
    if (modalType === 'level_custom_card') {
      const accent = interaction.fields.getTextInputValue('accent_color').trim();
      const banner = interaction.fields.getTextInputValue('banner_url').trim();

      const updates = {};
      if (accent && /^#[0-9A-Fa-f]{6}$/.test(accent)) updates.accentColor = accent;
      if (banner && (banner.startsWith('http://') || banner.startsWith('https://'))) updates.bannerUrl = banner;

      updateUserProfile(interaction.guildId, interaction.user.id, updates);
      return interaction.reply({ embeds: [BotEmbed.success('Kustomisasi Disimpan', 'Warna aksen dan banner kartu profil Anda berhasil diperbarui!')], flags: MessageFlags.Ephemeral });
    }

    // =========================================================================
    // 15. LEVEL: Admin Set XP / Level
    // =========================================================================
    if (modalType === 'level_admin_set') {
      const targetId = interaction.fields.getTextInputValue('target_id').trim();
      const mode = interaction.fields.getTextInputValue('mode').trim().toLowerCase();
      const val = parseInt(interaction.fields.getTextInputValue('value'));

      if (isNaN(val) || val < 0) {
        return interaction.reply({ content: '❌ Nilai level atau XP harus berupa angka valid.', flags: MessageFlags.Ephemeral });
      }

      if (mode.includes('set') || mode === 'set-level') {
        const res = setLevel(interaction.guildId, targetId, val);
        return interaction.reply({ embeds: [BotEmbed.success('Level Disetel', `Berhasil mengatur level <@${targetId}> menjadi Level ${res.newLevel}.`)], flags: MessageFlags.Ephemeral });
      } else if (mode.includes('tambah') || mode === 'tambah-xp') {
        const res = addXp(interaction.guildId, targetId, val);
        return interaction.reply({ embeds: [BotEmbed.success('XP Ditambahkan', `Berhasil menambahkan +${val.toLocaleString('id-ID')} XP ke <@${targetId}> (Level: ${res.newLevel}).`)], flags: MessageFlags.Ephemeral });
      } else if (mode.includes('kurang') || mode === 'kurangi-xp') {
        const u = getUserData(interaction.guildId, targetId);
        const newTotal = Math.max(0, (u.xp || 0) - val);
        const res = setXp(interaction.guildId, targetId, newTotal);
        return interaction.reply({ embeds: [BotEmbed.success('XP Dikurangi', `Berhasil mengurangi -${val.toLocaleString('id-ID')} XP dari <@${targetId}> (Level: ${res.newLevel}).`)], flags: MessageFlags.Ephemeral });
      }

      return interaction.reply({ content: '❌ Mode tidak dikenali. Ketik `set-level`, `tambah-xp`, atau `kurangi-xp`.', flags: MessageFlags.Ephemeral });
    }

    // =========================================================================
    // 16. GAMES: Tantang Teman Tic-Tac-Toe
    // =========================================================================
    if (modalType === 'game_ttt_challenge') {
      const targetId = interaction.fields.getTextInputValue('target_id').trim();
      const bet = Math.max(10, parseInt(interaction.fields.getTextInputValue('bet')) || 10);

      const targetMember = interaction.guild.members.cache.get(targetId);
      if (!targetMember || targetMember.id === interaction.user.id || targetMember.user.bot) {
        return interaction.reply({ content: '❌ Lawan bermain tidak valid atau tidak ditemukan di server ini.', flags: MessageFlags.Ephemeral });
      }

      const senderStats = getUser(interaction.guildId, interaction.user.id);
      if (senderStats.balance < bet) {
        return interaction.reply({ content: `❌ Saldo koin Anda tidak mencukupi untuk taruhan sebesar ${bet.toLocaleString('id-ID')} koin.`, flags: MessageFlags.Ephemeral });
      }

      const game = createTttGame(interaction.guildId, interaction.user.id, targetMember.id, bet);
      const embed = buildTttEmbed(game);
      const components = buildTttComponents(game);

      return interaction.reply({
        content: `⚔️ ${targetMember}, Anda ditantang oleh ${interaction.user} bermain **Tic-Tac-Toe** dengan taruhan **${bet.toLocaleString('id-ID')} Koin**!`,
        embeds: [embed],
        components,
      });
    }

    // =========================================================================
    // 17. GAMES: Konfigurasi Taruhan Admin
    // =========================================================================
    if (modalType === 'game_admin_config') {
      const minBet = Math.max(1, parseInt(interaction.fields.getTextInputValue('min_bet')) || 10);
      const maxBet = Math.max(minBet, parseInt(interaction.fields.getTextInputValue('max_bet')) || 50000);

      updateServerConfig(interaction.guildId, { gameMinBet: minBet, gameMaxBet: maxBet });
      return interaction.reply({ embeds: [BotEmbed.success('Regulasi Disimpan', `Batas taruhan arcade diatur ke **${minBet.toLocaleString('id-ID')} - ${maxBet.toLocaleString('id-ID')} Koin**.`)] , flags: MessageFlags.Ephemeral });
    }

    // =========================================================================
    // 18. PROTEKSI: Permohonan Akses / Role Khusus (Member)
    // =========================================================================
    if (modalType === 'protect_request_access') {
      const peranDiminta = interaction.fields.getTextInputValue('peran_diminta');
      const alasanPengajuan = interaction.fields.getTextInputValue('alasan_pengajuan');
      const pengalaman = interaction.fields.getTextInputValue('pengalaman') || 'Tidak dicantumkan';

      const requestEmbed = new EmbedBuilder()
        .setColor('#3B82F6')
        .setTitle('✍️ Permohonan Akses Staf / Role Khusus Masuk')
        .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
        .setDescription(
          `**Pemohon:** ${interaction.user} (\`${interaction.user.tag}\` | \`${interaction.user.id}\`)\n` +
          `**Peran yang Diajukan:** \`${peranDiminta}\`\n\n` +
          `**Alasan & Kualifikasi Pengajuan:**\n> ${alasanPengajuan}\n\n` +
          `**Pengalaman / Kontribusi:**\n> ${pengalaman}`
        )
        .setFooter({ text: 'Sistem Restricted Access • Pengajuan Staf' })
        .setTimestamp();

      const cfg = getServerConfig(interaction.guildId);
      const logChanId = cfg.logModChannel || cfg.logChannel;
      if (logChanId) {
        const logChan = interaction.guild.channels.cache.get(logChanId);
        if (logChan && logChan.isTextBased()) {
          await logChan.send({ embeds: [requestEmbed] }).catch(() => {});
        }
      }

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Permohonan Terkirim',
            `Permohonan akses untuk peran **${peranDiminta}** telah diteruskan ke saluran audit manajemen staf untuk ditinjau lebih lanjut.`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // =========================================================================
    // 19. PROTEKSI: Konfigurasi Restricted Guard (Admin)
    // =========================================================================
    if (modalType === 'protect_config') {
      const adminRoleId = interaction.fields.getTextInputValue('admin_role_id')?.trim();
      const modRoleId = interaction.fields.getTextInputValue('mod_role_id')?.trim();
      const logAttemptsStr = interaction.fields.getTextInputValue('log_attempts')?.toLowerCase()?.trim();

      const updates = {};
      if (adminRoleId) {
        if (!interaction.guild.roles.cache.has(adminRoleId)) {
          return interaction.reply({ content: `❌ Role ID Administrator \`${adminRoleId}\` tidak ditemukan di server!`, flags: MessageFlags.Ephemeral });
        }
        updates.adminRole = adminRoleId;
      }
      if (modRoleId) {
        if (!interaction.guild.roles.cache.has(modRoleId)) {
          return interaction.reply({ content: `❌ Role ID Moderator \`${modRoleId}\` tidak ditemukan di server!`, flags: MessageFlags.Ephemeral });
        }
        updates.modRole = modRoleId;
      }
      if (logAttemptsStr) {
        updates.logRestrictedAttempts = logAttemptsStr === 'ya' || logAttemptsStr === 'yes' || logAttemptsStr === 'true' || logAttemptsStr === '1';
      }

      updateServerConfig(interaction.guildId, updates);

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Konfigurasi Restricted Guard Diperbarui',
            `Pengaturan proteksi server berhasil disimpan.\n` +
            `• Role Admin: ${updates.adminRole ? `<@&${updates.adminRole}>` : '`Tidak Berubah`'}\n` +
            `• Role Moderator: ${updates.modRole ? `<@&${updates.modRole}>` : '`Tidak Berubah`'}\n` +
            `• Log Percobaan Akses: \`${updates.logRestrictedAttempts ? 'Aktif' : 'Nonaktif'}\``
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
