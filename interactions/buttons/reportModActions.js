const {
  MessageFlags,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  EmbedBuilder,
} = require('discord.js');
const { getServerConfig, getWarnings, addWarning } = require('../../config/database.js');
const {
  getReport,
  updateReport,
  buildReportStaffEmbed,
  buildReportStaffComponents,
  getReportsByGuild,
  notifyReporter,
  REPORT_CATEGORIES,
} = require('../../utils/reportManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  customId: [
    'btn_report_warn',
    'btn_report_timeout',
    'btn_report_kick',
    'btn_report_ban',
    'btn_report_history',
    'btn_report_investigate',
    'btn_report_thread',
    'btn_report_resolve',
    'btn_report_dismiss',
    'btn_mod_warn',
    'btn_mod_timeout',
    'btn_mod_kick',
    'btn_mod_resolve',
  ],

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);
    const hasModPerms =
      interaction.member?.permissions?.has(PermissionFlagsBits.ModerateMembers) ||
      interaction.member?.permissions?.has(PermissionFlagsBits.ManageGuild) ||
      interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);

    const hasStaffRole =
      serverConfig.reportStaffRole &&
      interaction.member?.roles?.cache?.has(serverConfig.reportStaffRole);

    if (!hasModPerms && !hasStaffRole) {
      return interaction.reply({
        content: '⛔ Anda tidak memiliki izin untuk memproses atau mengelola laporan moderasi!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const parts = interaction.customId.split('|');
    const action = parts[0];
    const paramId = parts[1]; // bisa reportId (misal RPT-1001) atau targetId (untuk backward compatibility)

    // Deteksi apakah ID merupakan Report ID atau User ID lama
    const isReportId = paramId && paramId.startsWith('RPT-');
    const report = isReportId ? getReport(paramId) : null;
    const targetUserId = report ? report.targetId : paramId;

    // 1. Tindakan Investigasi
    if (action === 'btn_report_investigate') {
      if (!report) {
        return interaction.reply({
          content: '⚠️ Data laporan tidak ditemukan di database.',
          flags: MessageFlags.Ephemeral,
        });
      }

      updateReport(report.id, {
        status: 'investigating',
        handledById: interaction.user.id,
        handledByTag: interaction.user.tag,
      });

      const updatedReport = getReport(report.id);
      const targetMember = interaction.guild.members.cache.get(report.targetId) || (await interaction.guild.members.fetch(report.targetId).catch(() => null));
      const embed = buildReportStaffEmbed(updatedReport, targetMember, interaction.guild);
      const components = buildReportStaffComponents(updatedReport);

      await interaction.message.edit({ embeds: [embed], components });

      // Beri info ke thread jika ada
      if (report.threadId) {
        const thread = interaction.guild.channels.cache.get(report.threadId);
        if (thread) {
          thread
            .send(`🟡 <@${interaction.user.id}> telah menetapkan kasus ini ke status **Sedang Diinvestigasi**.`)
            .catch(() => {});
        }
      }

      return interaction.reply({
        content: `🟡 Status kasus **#${report.id}** kini diperbarui menjadi: **Sedang Diinvestigasi** oleh ${interaction.user}.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Tindakan Buka Thread Diskusi
    if (action === 'btn_report_thread') {
      if (!report) {
        return interaction.reply({
          content: '⚠️ Data laporan tidak ditemukan di database.',
          flags: MessageFlags.Ephemeral,
        });
      }

      if (report.threadId) {
        return interaction.reply({
          content: `ℹ️ Thread investigasi sudah pernah dibuat: <#${report.threadId}>`,
          flags: MessageFlags.Ephemeral,
        });
      }

      try {
        const thread = await interaction.message.startThread({
          name: `🧵 Investigasi #${report.id} - ${report.targetTag}`,
          autoArchiveDuration: 1440,
        });

        await thread.send({
          embeds: [
            new EmbedBuilder()
              .setColor(config.colors.primary)
              .setTitle(`🛡️ Ruang Diskusi Investigasi #${report.id}`)
              .setDescription(
                `Thread internal staf untuk mendiskusikan kasus ini.\n\n` +
                  `• **Pelapor:** <@${report.reporterId}>\n` +
                  `• **Terlapor:** <@${report.targetId}>\n` +
                  `• **Kategori:** \`${REPORT_CATEGORIES[report.category]?.label || report.category}\``
              ),
          ],
        });

        updateReport(report.id, { threadId: thread.id });

        const updatedReport = getReport(report.id);
        const targetMember = await interaction.guild.members.fetch(report.targetId).catch(() => null);
        const embed = buildReportStaffEmbed(updatedReport, targetMember, interaction.guild);
        const components = buildReportStaffComponents(updatedReport);

        await interaction.message.edit({ embeds: [embed], components });

        return interaction.reply({
          content: `✅ Berhasil membuka thread investigasi: ${thread}`,
          flags: MessageFlags.Ephemeral,
        });
      } catch (err) {
        return interaction.reply({
          content: `❌ Gagal membuat thread: ${err.message}`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // 3. Tindakan Cek Riwayat & History Terlapor
    if (action === 'btn_report_history') {
      if (!targetUserId || targetUserId === 'unknown') {
        return interaction.reply({
          content: '⚠️ ID Terlapor tidak dapat diidentifikasi.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const warnings = getWarnings(interaction.guildId, targetUserId) || [];
      const pastReports = getReportsByGuild(interaction.guildId, { targetId: targetUserId });
      const targetMember = await interaction.guild.members.fetch(targetUserId).catch(() => null);

      const histEmbed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle(`📜 Rekam Jejak Terlapor: ${targetMember?.user.tag || targetUserId}`)
        .setThumbnail(targetMember?.user.displayAvatarURL({ dynamic: true }) || null)
        .setDescription(
          `Ringkasan riwayat pelanggaran dan laporan untuk pengguna <@${targetUserId}> (\`${targetUserId}\`).`
        )
        .addFields(
          {
            name: '⚠️ Total Peringatan (Warn)',
            value: `**${warnings.length}** peringatan tersimpan`,
            inline: true,
          },
          {
            name: '🚨 Total Laporan Masuk',
            value: `**${pastReports.total}** laporan pengaduan`,
            inline: true,
          },
          {
            name: '📅 Usia Akun & Server',
            value: targetMember
              ? `• Dibuat: <t:${Math.floor(targetMember.user.createdTimestamp / 1000)}:R>\n• Bergabung: <t:${Math.floor(targetMember.joinedTimestamp / 1000)}:R>`
              : '_Member sudah tidak ada di server_',
            inline: false,
          }
        );

      if (warnings.length > 0) {
        const warnSnippet = warnings
          .slice(-3)
          .map((w, idx) => `${idx + 1}. \`${w.timestamp?.split('T')[0] || 'N/A'}\` - ${w.reason || 'Tanpa alasan'} (Mod: <@${w.moderatorId}>)`)
          .join('\n');
        histEmbed.addFields({ name: '📋 Peringatan Terbaru', value: warnSnippet, inline: false });
      }

      return interaction.reply({
        embeds: [histEmbed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 4. Tindakan Selesai Langsung (Resolve)
    if (action === 'btn_report_resolve' || action === 'btn_mod_resolve') {
      try {
        const msg = interaction.message;

        if (report) {
          updateReport(report.id, {
            status: 'resolved',
            actionTaken: 'Diselesaikan Secara Internal / Damai',
            handledById: interaction.user.id,
            handledByTag: interaction.user.tag,
            handledAt: new Date().toISOString(),
          });

          const updatedReport = getReport(report.id);
          const targetMember = await interaction.guild.members.fetch(report.targetId).catch(() => null);
          const embed = buildReportStaffEmbed(updatedReport, targetMember, interaction.guild);
          const components = buildReportStaffComponents(updatedReport);

          await msg.edit({ embeds: [embed], components });

          // Beritahu pelapor jika notifikasi aktif
          if (serverConfig.reportNotifyReporter !== false) {
            await notifyReporter(
              interaction.client,
              updatedReport,
              '🟢 Selesai Ditinjau',
              'Laporan Anda telah ditinjau dan dinyatakan selesai oleh tim moderator.'
            );
          }

          return interaction.reply({
            content: `✅ Kasus laporan **#${report.id}** berhasil ditandai sebagai **Selesai Ditangani**.`,
            flags: MessageFlags.Ephemeral,
          });
        } else {
          // Fallback legacy handler
          const oldEmbed = msg.embeds[0];
          if (oldEmbed) {
            const embed = EmbedBuilder.from(oldEmbed);
            embed.setColor('#10B981');
            const newFields = oldEmbed.fields.map((f) => {
              if (f.name === '⏳ Status Tindakan' || f.name === '⏳ Status Kasus') {
                return {
                  name: f.name,
                  value: `🟢 **Selesai Ditangani** oleh ${interaction.user}`,
                  inline: true,
                };
              }
              return f;
            });
            embed.setFields(newFields);
            await msg.edit({ embeds: [embed], components: [] });
          }
          return interaction.reply({
            content: '✅ Laporan berhasil ditandai sebagai selesai.',
            flags: MessageFlags.Ephemeral,
          });
        }
      } catch (err) {
        return interaction.reply({
          content: '❌ Terjadi kesalahan: ' + err.message,
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // 5. Tindakan Tolak Laporan (Dismiss) -> Membuka Modal
    if (action === 'btn_report_dismiss') {
      const modal = new ModalBuilder()
        .setCustomId(`report_action_dismiss|${report ? report.id : paramId}`)
        .setTitle('❌ Tolak Laporan Kasus');

      const reasonInput = new TextInputBuilder()
        .setCustomId('dismiss_reason')
        .setLabel('Alasan Penolakan Laporan')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Contoh: Bukti tidak mencukupi / Bukan pelanggaran aturan server...')
        .setRequired(true)
        .setMinLength(5)
        .setMaxLength(500);

      modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));
      return interaction.showModal(modal);
    }

    // Validasi target member untuk aksi moderasi (Warn, Timeout, Kick, Ban)
    if (!targetUserId || targetUserId === 'unknown') {
      return interaction.reply({
        content: '⚠️ ID Pengguna target tidak valid atau tidak dapat diidentifikasi.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const targetMember = interaction.guild.members.cache.get(targetUserId) || (await interaction.guild.members.fetch(targetUserId).catch(() => null));

    // 6. Tampilkan Modal untuk Warn
    if (action === 'btn_report_warn' || action === 'btn_mod_warn') {
      const modal = new ModalBuilder()
        .setCustomId(`report_action_warn|${report ? report.id : `legacy_${targetUserId}`}`)
        .setTitle(`⚠️ Peringatkan: ${targetMember?.user.username || targetUserId}`.substring(0, 45));

      const reasonInput = new TextInputBuilder()
        .setCustomId('action_reason')
        .setLabel('Alasan Peringatan Resmi')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(report?.reason?.substring(0, 200) || 'Dilaporkan atas pelanggaran aturan server')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(400);

      modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));
      return interaction.showModal(modal);
    }

    // 7. Tampilkan Modal untuk Timeout
    if (action === 'btn_report_timeout' || action === 'btn_mod_timeout') {
      const modal = new ModalBuilder()
        .setCustomId(`report_action_timeout|${report ? report.id : `legacy_${targetUserId}`}`)
        .setTitle(`🔇 Timeout: ${targetMember?.user.username || targetUserId}`.substring(0, 45));

      const durationInput = new TextInputBuilder()
        .setCustomId('timeout_duration')
        .setLabel('Durasi Timeout (cth: 1h, 10m, 1d, 1w)')
        .setStyle(TextInputStyle.Short)
        .setValue('1h')
        .setRequired(true)
        .setMaxLength(20);

      const reasonInput = new TextInputBuilder()
        .setCustomId('action_reason')
        .setLabel('Alasan Tindakan Timeout')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(report?.reason?.substring(0, 200) || 'Laporan pelanggaran ditindaklanjuti')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(400);

      modal.addComponents(
        new ActionRowBuilder().addComponents(durationInput),
        new ActionRowBuilder().addComponents(reasonInput)
      );
      return interaction.showModal(modal);
    }

    // 8. Tampilkan Modal untuk Kick
    if (action === 'btn_report_kick' || action === 'btn_mod_kick') {
      const modal = new ModalBuilder()
        .setCustomId(`report_action_kick|${report ? report.id : `legacy_${targetUserId}`}`)
        .setTitle(`👢 Kick Member: ${targetMember?.user.username || targetUserId}`.substring(0, 45));

      const reasonInput = new TextInputBuilder()
        .setCustomId('action_reason')
        .setLabel('Alasan Tindakan Kick')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(report?.reason?.substring(0, 200) || 'Dikeluarkan karena pelanggaran aturan server')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(400);

      modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));
      return interaction.showModal(modal);
    }

    // 9. Tampilkan Modal untuk Ban
    if (action === 'btn_report_ban') {
      const modal = new ModalBuilder()
        .setCustomId(`report_action_ban|${report ? report.id : `legacy_${targetUserId}`}`)
        .setTitle(`🔨 Ban Member: ${targetMember?.user.username || targetUserId}`.substring(0, 45));

      const deleteDaysInput = new TextInputBuilder()
        .setCustomId('delete_days')
        .setLabel('Hapus Pesan Terakhir (Hari: 0 - 7)')
        .setStyle(TextInputStyle.Short)
        .setValue('1')
        .setRequired(false)
        .setMaxLength(2);

      const reasonInput = new TextInputBuilder()
        .setCustomId('action_reason')
        .setLabel('Alasan Pemblokiran (Ban)')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(report?.reason?.substring(0, 200) || 'Diblokir karena pelanggaran berat aturan server')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(400);

      modal.addComponents(
        new ActionRowBuilder().addComponents(deleteDaysInput),
        new ActionRowBuilder().addComponents(reasonInput)
      );
      return interaction.showModal(modal);
    }
  },
};
