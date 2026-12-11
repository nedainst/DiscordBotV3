const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require('discord.js');
const {
  getTicket,
  isTicketChannel,
  claimTicket,
  unclaimTicket,
  addParticipant,
  removeParticipant,
  closeTicket,
  reopenTicket,
  getTicketStats,
  cleanupOldTickets,
} = require('../../utils/ticketManager.js');
const { generateTicketPanel, renderTicketPanel } = require('../../utils/ticketDashboard.js');
const { generateHtmlTranscript } = require('../../utils/ticketTranscriptGenerator.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { prisma } = require('../../utils/db/prismaClient.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Pusat Pengelolaan Sistem Tiket Bantuan & Pelayanan Komunitas')
    // 1. PANEL
    .addSubcommand((sub) =>
      sub
        .setName('panel')
        .setDescription('Pasang panel tiket bantuan publik ke saluran yang ditentukan')
        .addChannelOption((opt) =>
          opt
            .setName('saluran')
            .setDescription('Saluran tempat panel tiket akan dipasang (default: saluran saat ini)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
    )
    // 2. CLAIM
    .addSubcommand((sub) =>
      sub.setName('claim').setDescription('Klaim tiket saat ini untuk Anda tangani secara langsung')
    )
    // 3. UNCLAIM
    .addSubcommand((sub) =>
      sub.setName('unclaim').setDescription('Lepas klaim pada tiket saat ini ke antrean staff')
    )
    // 4. CLOSE
    .addSubcommand((sub) =>
      sub
        .setName('close')
        .setDescription('Tutup saluran tiket saat ini dan buatkan transkrip otomatis')
        .addStringOption((opt) =>
          opt.setName('alasan').setDescription('Alasan penutupan tiket bantuan').setRequired(false)
        )
    )
    // 5. REOPEN
    .addSubcommand((sub) =>
      sub.setName('reopen').setDescription('Buka kembali tiket bantuan yang sebelumnya telah ditutup')
    )
    // 6. ADD
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Tambahkan anggota atau staf ke dalam saluran tiket privat ini')
        .addUserOption((opt) =>
          opt.setName('user').setDescription('Pengguna yang ingin ditambahkan ke tiket').setRequired(true)
        )
    )
    // 7. REMOVE
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Keluarkan pengguna dari saluran tiket privat ini')
        .addUserOption((opt) =>
          opt.setName('user').setDescription('Pengguna yang ingin dikeluarkan dari tiket').setRequired(true)
        )
    )
    // 8. TRANSCRIPT
    .addSubcommand((sub) =>
      sub.setName('transcript').setDescription('Buat dan unduh transkrip HTML lengkap percakapan tiket')
    )
    // 9. STATS
    .addSubcommand((sub) =>
      sub.setName('stats').setDescription('Lihat statistik tiket server (Total, Terbuka, Ditutup, Rating CSAT)')
    )
    // 10. CLEANUP
    .addSubcommand((sub) =>
      sub
        .setName('cleanup')
        .setDescription('Bersihkan rekaman arsip tiket usang sesuai kebijakan retensi data')
        .addIntegerOption((opt) =>
          opt
            .setName('hari')
            .setDescription('Batas usia tiket ditutup yang dibersihkan (hari, default: 30)')
            .setMinValue(1)
            .setMaxValue(365)
            .setRequired(false)
        )
    )
    // 11. CONFIG
    .addSubcommand((sub) =>
      sub
        .setName('config')
        .setDescription('Konfigurasi pengaturan sistem tiket per guild')
        .addChannelOption((opt) =>
          opt
            .setName('kategori')
            .setDescription('Kategori saluran penampung tiket baru')
            .addChannelTypes(ChannelType.GuildCategory)
            .setRequired(false)
        )
        .addRoleOption((opt) =>
          opt.setName('role_staff').setDescription('Role staf penanggung jawab tiket').setRequired(false)
        )
        .addChannelOption((opt) =>
          opt
            .setName('log_saluran')
            .setDescription('Saluran arsip log & transkrip tiket')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('limit_tiket')
            .setDescription('Batas maksimal tiket terbuka per anggota (1 - 5)')
            .setMinValue(1)
            .setMaxValue(5)
            .setRequired(false)
        )
    ),

  async execute(interaction, client) {
    const subcommand = interaction.options.getSubcommand();
    const serverConfig = getServerConfig(interaction.guildId);

    const isStaff = () => {
      const hasAdmin =
        interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) ||
        interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);
      const hasRole =
        serverConfig.ticketStaffRole && interaction.member?.roles?.cache?.has(serverConfig.ticketStaffRole);
      return Boolean(hasAdmin || hasRole);
    };

    const isAdmin = () => {
      return (
        interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) ||
        interaction.member?.permissions?.has(PermissionFlagsBits.ManageGuild)
      );
    };

    // =========================================================================
    // 1. SUBCOMMAND: PANEL
    // =========================================================================
    if (subcommand === 'panel') {
      if (!isAdmin() && !isStaff()) {
        return interaction.reply({
          embeds: [BotEmbed.error('Izin Ditolak', 'Hanya Staff atau Administrator yang dapat memasang panel tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const targetChannel =
        interaction.options.getChannel('saluran') ||
        interaction.guild.channels.cache.get(serverConfig.ticketPanelChannel) ||
        interaction.channel;

      try {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const panelData = await renderTicketPanel(interaction.guildId, interaction.guild);
        const sentMessage = await targetChannel.send({
          content: panelData.content || undefined,
          embeds: panelData.embeds || [panelData.embed],
          components: panelData.components,
        });

        updateServerConfig(interaction.guildId, {
          ticketPanelChannel: targetChannel.id,
          ticketMessageId: sentMessage.id,
        });

        return interaction.editReply({
          embeds: [
            BotEmbed.success(
              'Panel Tiket Berhasil Dipasang!',
              `Panel tiket publik interaktif telah terpasang di saluran ${targetChannel}.`
            ),
          ],
        });
      } catch (err) {
        console.error('[TICKET CMD PANEL ERROR]', err);
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Memasang Panel', err.message)],
        });
      }
    }

    // =========================================================================
    // 2. SUBCOMMAND: CLAIM
    // =========================================================================
    if (subcommand === 'claim') {
      if (!isTicketChannel(interaction.channelId)) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Bukan Saluran Tiket', 'Perintah ini hanya dapat dijalankan di dalam saluran tiket aktif.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!isStaff()) {
        return interaction.reply({
          embeds: [BotEmbed.error('Izin Ditolak', 'Hanya Staff atau Administrator yang dapat mengklaim tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const res = await claimTicket(interaction.channelId, interaction.user);
      if (!res.success) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Mengklaim Tiket', res.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const claimEmbed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setDescription(
          `📋 **Tiket Resmi Diklaim!**\nTiket ini sekarang ditangani langsung oleh ${interaction.user}. Silakan sampaikan keluhan atau pertanyaan Anda.`
        )
        .setFooter({
          text: `Staff: ${interaction.user.tag}`,
          iconURL: interaction.user.displayAvatarURL({ dynamic: true }),
        })
        .setTimestamp();

      return interaction.reply({ embeds: [claimEmbed] });
    }

    // =========================================================================
    // 3. SUBCOMMAND: UNCLAIM
    // =========================================================================
    if (subcommand === 'unclaim') {
      if (!isTicketChannel(interaction.channelId)) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Bukan Saluran Tiket', 'Perintah ini hanya dapat dijalankan di dalam saluran tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const res = await unclaimTicket(interaction.channelId, interaction.user, isAdmin());
      if (!res.success) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Melepas Klaim', res.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const unclaimEmbed = new EmbedBuilder()
        .setColor(config.colors.warning || '#f59e0b')
        .setDescription(
          `🔄 **Klaim Tiket Dilepas!**\nTiket telah dikembalikan ke antrean umum oleh ${interaction.user}. Staff lain dipersilakan mengklaim tiket ini.`
        )
        .setTimestamp();

      return interaction.reply({ embeds: [unclaimEmbed] });
    }

    // =========================================================================
    // 4. SUBCOMMAND: CLOSE
    // =========================================================================
    if (subcommand === 'close') {
      const ticket = getTicket(interaction.channelId);
      if (!ticket) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Bukan Saluran Tiket', 'Perintah ini hanya dapat dijalankan di dalam saluran tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const isCreator = ticket.userId && interaction.user.id === ticket.userId;
      if (!isCreator && !isStaff()) {
        return interaction.reply({
          embeds: [BotEmbed.error('Izin Ditolak', 'Hanya pembuat tiket atau tim Staff yang berhak menutup tiket ini.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const reason = interaction.options.getString('alasan') || 'Selesai ditangani';

      await interaction.deferReply();
      const res = await closeTicket(interaction.channel, interaction.user, reason);
      if (!res.success) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Menutup Tiket', res.error)],
        });
      }

      const transcriptResult = res.transcriptResult;

      const closeEmbed = new EmbedBuilder()
        .setColor(config.colors.danger)
        .setTitle('🔒 Tiket Bantuan Ditutup')
        .setDescription(
          `Tiket telah resmi ditutup oleh ${interaction.user}.\n` +
          `**Alasan:** ${reason}\n` +
          `Izin obrolan saluran telah dikunci.\n` +
          `Transkrip HTML lengkap telah diarsipkan secara otomatis.`
        )
        .setFooter({ text: 'Gunakan tombol di bawah untuk mengunduh transkrip, membuka kembali, atau menghapus channel tiket.' })
        .setTimestamp();

      const actionButtons = [
        new ButtonBuilder()
          .setCustomId('btn_ticket_transcript')
          .setLabel('Unduh Transkrip HTML')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('💾'),
        new ButtonBuilder()
          .setCustomId('btn_ticket_reopen')
          .setLabel('Buka Kembali Tiket')
          .setStyle(ButtonStyle.Success)
          .setEmoji('🔓'),
        new ButtonBuilder()
          .setCustomId('btn_ticket_delete')
          .setLabel('Hapus Tiket Permanen')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('🗑️'),
      ];

      if (transcriptResult?.webUrl) {
        actionButtons.unshift(
          new ButtonBuilder()
            .setLabel('Lihat Transkrip Web')
            .setStyle(ButtonStyle.Link)
            .setURL(transcriptResult.webUrl)
            .setEmoji('🌐')
        );
      }

      let renderedClose = null;
      try {
        const { messageRenderer } = require('../../utils/messages/messageRenderer.js');
        renderedClose = await messageRenderer.render(interaction.guildId, 'TICKET_CLOSE_MSG', {
          user: ticket.userId ? `<@${ticket.userId}>` : interaction.user,
          closedBy: interaction.user,
          reason,
          ticketId: ticket.ticketNumber,
          guild: interaction.guild,
        });
      } catch (_) {}

      await interaction.editReply({
        content: renderedClose?.content || undefined,
        embeds: renderedClose?.embeds?.length > 0 ? renderedClose.embeds : [closeEmbed],
        components: [new ActionRowBuilder().addComponents(actionButtons)],
      });

      // Kirim survei CSAT
      const csatEmbed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle('⭐ Survei Kepuasan Pelayanan Staf')
        .setDescription(
          `Halo <@${ticket.userId}>!\nBagaimana kepuasan Anda terhadap penanganan tiket bantuan ini? Klik salah satu bintang:`
        );

      const csatRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('btn_csat_1').setLabel('1 ⭐').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('btn_csat_2').setLabel('2 ⭐').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('btn_csat_3').setLabel('3 ⭐').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('btn_csat_4').setLabel('4 ⭐').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('btn_csat_5').setLabel('5 ⭐').setStyle(ButtonStyle.Success)
      );

      let renderedCsat = null;
      try {
        const { messageRenderer } = require('../../utils/messages/messageRenderer.js');
        renderedCsat = await messageRenderer.render(interaction.guildId, 'TICKET_CSAT_SURVEY', {
          user: ticket.userId ? `<@${ticket.userId}>` : interaction.user,
          ticketId: ticket.ticketNumber,
          guild: interaction.guild,
        });
      } catch (_) {}

      await interaction.channel.send({
        content: renderedCsat?.content || undefined,
        embeds: renderedCsat?.embeds?.length > 0 ? renderedCsat.embeds : [csatEmbed],
        components: [csatRow],
      }).catch(() => {});
      return;
    }

    // =========================================================================
    // 5. SUBCOMMAND: REOPEN
    // =========================================================================
    if (subcommand === 'reopen') {
      const ticket = getTicket(interaction.channelId);
      if (!ticket) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Bukan Saluran Tiket', 'Perintah ini hanya dapat dijalankan di dalam saluran tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const isCreator = ticket.userId && interaction.user.id === ticket.userId;
      if (!isCreator && !isStaff()) {
        return interaction.reply({
          embeds: [BotEmbed.error('Izin Ditolak', 'Hanya pembuat tiket atau tim Staff yang berhak membuka kembali tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const res = await reopenTicket(interaction.channel, interaction.user);
      if (!res.success) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Membuka Kembali Tiket', res.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const reopenEmbed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('🔓 Tiket Bantuan Dibuka Kembali')
        .setDescription(
          `Tiket ini telah dibuka kembali oleh ${interaction.user}.\nIzin percakapan saluran telah dipulihkan.`
        )
        .setTimestamp();

      return interaction.reply({ embeds: [reopenEmbed] });
    }

    // =========================================================================
    // 6. SUBCOMMAND: ADD
    // =========================================================================
    if (subcommand === 'add') {
      if (!isTicketChannel(interaction.channelId)) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Bukan Saluran Tiket', 'Perintah ini hanya dapat dijalankan di dalam saluran tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!isStaff()) {
        return interaction.reply({
          embeds: [BotEmbed.error('Izin Ditolak', 'Hanya tim Staff atau Administrator yang dapat menambahkan partisipan ke tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const targetUser = interaction.options.getUser('user');
      const res = await addParticipant(interaction.channel, targetUser, interaction.user);

      if (!res.success) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Menambahkan Partisipan', res.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Partisipan Ditambahkan',
            `${targetUser} (\`${targetUser.tag}\`) telah berhasil diberikan izin akses ke saluran tiket ini.`
          ),
        ],
      });
    }

    // =========================================================================
    // 7. SUBCOMMAND: REMOVE
    // =========================================================================
    if (subcommand === 'remove') {
      if (!isTicketChannel(interaction.channelId)) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Bukan Saluran Tiket', 'Perintah ini hanya dapat dijalankan di dalam saluran tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!isStaff()) {
        return interaction.reply({
          embeds: [BotEmbed.error('Izin Ditolak', 'Hanya tim Staff atau Administrator yang dapat mengeluarkan partisipan dari tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const targetUser = interaction.options.getUser('user');
      const res = await removeParticipant(interaction.channel, targetUser, interaction.user);

      if (!res.success) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Mengeluarkan Partisipan', res.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Partisipan Dikeluarkan',
            `${targetUser} (\`${targetUser.tag}\`) telah dikeluarkan dari saluran tiket ini.`
          ),
        ],
      });
    }

    // =========================================================================
    // 8. SUBCOMMAND: TRANSCRIPT
    // =========================================================================
    if (subcommand === 'transcript') {
      const ticket = getTicket(interaction.channelId);
      if (!ticket) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Bukan Saluran Tiket', 'Perintah ini hanya dapat dijalankan di dalam saluran tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply();

      try {
        const res = await generateHtmlTranscript(interaction.channel, ticket);
        const buffer = Buffer.from(res.html, 'utf-8');
        const attachment = new AttachmentBuilder(buffer, { name: res.filename });

        let desc = `Transkrip HTML lengkap berhasil dibuat.\n`;
        if (res.webUrl) {
          desc += `🌐 **Tautan Web:** [Buka di Browser Web](${res.webUrl})\n`;
        }
        desc += `📁 Unduh berkas terlampir di bawah:`;

        return interaction.editReply({
          embeds: [BotEmbed.success('Transkrip HTML Tersedia', desc)],
          files: [attachment],
        });
      } catch (err) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Membuat Transkrip', err.message)],
        });
      }
    }

    // =========================================================================
    // 9. SUBCOMMAND: STATS
    // =========================================================================
    if (subcommand === 'stats') {
      await interaction.deferReply();

      const stats = await getTicketStats(interaction.guildId);

      const statsEmbed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle(`📊 Statistik Tiket Bantuan • ${interaction.guild.name}`)
        .addFields(
          { name: '🎫 Total Tiket', value: `\`${stats.totalTickets}\``, inline: true },
          { name: '🟢 Tiket Terbuka', value: `\`${stats.openTickets}\``, inline: true },
          { name: '🔒 Tiket Ditutup', value: `\`${stats.closedTickets}\``, inline: true },
          { name: '📋 Tiket Diklaim', value: `\`${stats.claimedTickets}\` (${stats.claimRatePercent}%)`, inline: true },
          { name: '⭐ Rata-rata CSAT', value: `\`${stats.avgRating}/5\` (${stats.ratedCount} ulasan)`, inline: true }
        )
        .setFooter({ text: 'Data statistik dihitung secara real-time dari database' })
        .setTimestamp();

      return interaction.editReply({ embeds: [statsEmbed] });
    }

    // =========================================================================
    // 10. SUBCOMMAND: CLEANUP
    // =========================================================================
    if (subcommand === 'cleanup') {
      if (!isAdmin()) {
        return interaction.reply({
          embeds: [BotEmbed.error('Izin Ditolak', 'Hanya Administrator server yang dapat menjalankan pembersihan retensi data.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const days = interaction.options.getInteger('hari') || 30;

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const res = await cleanupOldTickets(interaction.guildId, days);
      if (!res.success) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Membersihkan Data', res.error)],
        });
      }

      // Catat ke AuditLogEntry
      try {
        await prisma.auditLogEntry.create({
          data: {
            guildId: interaction.guildId,
            actorId: interaction.user.id,
            action: 'TICKETS_RETENTION_CLEANUP',
            detailsJson: JSON.stringify({ retentionDays: days, cleanedCount: res.cleanedCount }),
          },
        });
      } catch (_) {}

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Pembersihan Retensi Berhasil',
            `Berhasil membersihkan **${res.cleanedCount}** arsip tiket yang telah ditutup lebih dari **${days} hari** lalu.`
          ),
        ],
      });
    }

    // =========================================================================
    // 11. SUBCOMMAND: CONFIG
    // =========================================================================
    if (subcommand === 'config') {
      if (!isAdmin()) {
        return interaction.reply({
          embeds: [BotEmbed.error('Izin Ditolak', 'Hanya Administrator yang dapat mengubah konfigurasi tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const kategori = interaction.options.getChannel('kategori');
      const roleStaff = interaction.options.getRole('role_staff');
      const logSaluran = interaction.options.getChannel('log_saluran');
      const limitTiket = interaction.options.getInteger('limit_tiket');

      const updates = {};
      if (kategori) updates.ticketCategory = kategori.id;
      if (roleStaff) updates.ticketStaffRole = roleStaff.id;
      if (logSaluran) updates.ticketLogChannel = logSaluran.id;
      if (limitTiket !== null && limitTiket !== undefined) updates.ticketLimitPerMember = limitTiket;

      if (Object.keys(updates).length === 0) {
        return interaction.reply({
          embeds: [
            BotEmbed.info(
              'Konfigurasi Tiket Saat Ini',
              `• **Kategori Saluran:** ${serverConfig.ticketCategory ? `<#${serverConfig.ticketCategory}>` : '`Belum ditentukan`'}\n` +
              `• **Role Staf Tiket:** ${serverConfig.ticketStaffRole ? `<@&${serverConfig.ticketStaffRole}>` : '`Hanya Admin`'}\n` +
              `• **Saluran Log Tiket:** ${serverConfig.ticketLogChannel || serverConfig.logChannel ? `<#${serverConfig.ticketLogChannel || serverConfig.logChannel}>` : '`Belum ditentukan`'}\n` +
              `• **Batas Tiket Terbuka:** \`${serverConfig.ticketLimitPerMember || 1}\` per anggota`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      updateServerConfig(interaction.guildId, updates);

      // Sinkronkan ke Prisma GuildSettings
      try {
        await prisma.guildSettings.upsert({
          where: { guildId: interaction.guildId },
          update: {
            ticketCategory: updates.ticketCategory !== undefined ? updates.ticketCategory : undefined,
            ticketStaffRole: updates.ticketStaffRole !== undefined ? updates.ticketStaffRole : undefined,
          },
          create: {
            guildId: interaction.guildId,
            ticketCategory: updates.ticketCategory || null,
            ticketStaffRole: updates.ticketStaffRole || null,
          },
        });
      } catch (_) {}

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Konfigurasi Tiket Diperbarui',
            `Pengaturan sistem tiket server telah berhasil disimpan dan langsung berlaku.`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
