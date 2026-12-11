const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  EmbedBuilder,
} = require('discord.js');
const {
  getReport,
  getReportsByGuild,
  getReportStats,
  REPORT_CATEGORIES,
  REPORT_STATUSES,
} = require('../../utils/reportManager.js');
const { getServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reports')
    .setDescription('Manajemen & peninjauan arsip laporan pengaduan server (Khusus Moderator)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('Lihat daftar laporan pengaduan member')
        .addStringOption((opt) =>
          opt
            .setName('status')
            .setDescription('Filter status laporan')
            .setRequired(false)
            .addChoices(
              { name: '🔴 Menunggu Peninjauan (Pending)', value: 'pending' },
              { name: '🟡 Sedang Diinvestigasi', value: 'investigating' },
              { name: '🟢 Selesai Ditangani', value: 'resolved' },
              { name: '⚪ Ditolak', value: 'dismissed' },
              { name: '📁 Semua Status', value: 'all' }
            )
        )
        .addIntegerOption((opt) =>
          opt
            .setName('halaman')
            .setDescription('Nomor halaman daftar')
            .setRequired(false)
            .setMinValue(1)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('view')
        .setDescription('Lihat detail lengkap berkas kasus laporan berdasarkan ID')
        .addStringOption((opt) =>
          opt
            .setName('id')
            .setDescription('ID Kasus Laporan (contoh: RPT-1001 atau 1001)')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('stats')
        .setDescription('Lihat statistik & tren laporan pelanggaran di server ini')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const serverConfig = getServerConfig(interaction.guildId);

    // 1. Subcommand List
    if (sub === 'list') {
      const filterStatus = interaction.options.getString('status') || 'pending';
      const page = interaction.options.getInteger('halaman') || 1;

      const { reports, total, totalPages } = getReportsByGuild(interaction.guildId, {
        status: filterStatus,
        page,
        limit: 8,
      });

      if (reports.length === 0) {
        return interaction.reply({
          embeds: [
            BotEmbed.info(
              'Tidak Ada Laporan Ditemukan',
              `Tidak ada laporan dengan status \`${filterStatus}\` di server ini.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const statusTitle =
        filterStatus === 'all'
          ? 'Semua Laporan'
          : REPORT_STATUSES[filterStatus]?.label || filterStatus;

      const embed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle(`📁 Arsip Laporan Pelanggaran • ${statusTitle}`)
        .setDescription(
          `Menampilkan **${reports.length}** dari total **${total}** laporan (${statusTitle}).\nGunakan \`/reports view id:<ID>\` untuk melihat berkas lengkap.`
        )
        .setFooter({
          text: `Halaman ${page} dari ${totalPages} • Total ${total} Laporan`,
        })
        .setTimestamp();

      for (const r of reports) {
        const cat = REPORT_CATEGORIES[r.category] || REPORT_CATEGORIES.other;
        const stat = REPORT_STATUSES[r.status] || REPORT_STATUSES.pending;
        const timeAgo = `<t:${Math.floor(new Date(r.createdAt).getTime() / 1000)}:R>`;

        const title = `${stat.badge} • \`#${r.id}\` [${cat.emoji} ${cat.label}]`;
        const val =
          `• **Terlapor:** <@${r.targetId}> (\`${r.targetTag}\`)\n` +
          `• **Pelapor:** <@${r.reporterId}> | ${timeAgo}\n` +
          `• **Alasan:** ${r.reason.length > 80 ? r.reason.slice(0, 77) + '...' : r.reason}` +
          (r.actionTaken ? `\n• **Tindakan:** \`${r.actionTaken}\`` : '');

        embed.addFields({ name: title, value: val, inline: false });
      }

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Subcommand View
    if (sub === 'view') {
      let queryId = interaction.options.getString('id').trim().toUpperCase();
      if (!queryId.startsWith('RPT-')) {
        queryId = `RPT-${queryId}`;
      }

      const report = getReport(queryId);
      if (!report || report.guildId !== interaction.guildId) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Kasus Tidak Ditemukan',
              `Laporan dengan ID \`${queryId}\` tidak ditemukan di database server ini.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const cat = REPORT_CATEGORIES[report.category] || REPORT_CATEGORIES.other;
      const stat = REPORT_STATUSES[report.status] || REPORT_STATUSES.pending;

      const embed = new EmbedBuilder()
        .setColor(stat.color)
        .setTitle(`📋 Berkas Kasus Laporan #${report.id}`)
        .setDescription(`Informasi detail berkas pengaduan pelanggaran member.`)
        .addFields(
          { name: '⏳ Status Kasus', value: `**${stat.badge}**`, inline: true },
          { name: '⚖️ Kategori', value: `${cat.emoji} **${cat.label}**`, inline: true },
          { name: '📁 Tipe', value: `\`${report.type === 'message' ? 'Laporan Pesan' : 'Laporan Member'}\``, inline: true },
          {
            name: '👤 Pelapor',
            value: `<@${report.reporterId}> (\`${report.reporterTag}\`)`,
            inline: true,
          },
          {
            name: '🎯 Terlapor',
            value: `<@${report.targetId}> (\`${report.targetTag}\`)`,
            inline: true,
          },
          {
            name: '🛡️ Pemeriksa',
            value: report.handledByTag ? `**${report.handledByTag}**` : '_Belum Ada_',
            inline: true,
          },
          {
            name: '📅 Dibuat',
            value: `<t:${Math.floor(new Date(report.createdAt).getTime() / 1000)}:F>`,
            inline: true,
          },
          {
            name: '📝 Detail Kronologi',
            value: `>>> ${report.reason}`,
            inline: false,
          }
        )
        .setTimestamp(new Date(report.createdAt));

      if (report.targetAvatar) {
        embed.setThumbnail(report.targetAvatar);
      }

      if (report.proofUrl) {
        embed.addFields({ name: '🔗 Bukti / Tautan', value: report.proofUrl, inline: false });
      }

      if (report.proofAttachment) {
        embed.setImage(report.proofAttachment);
      }

      if (report.actionTaken) {
        embed.addFields({
          name: '🔨 Tindakan Eksekusi',
          value: `\`${report.actionTaken}\` pada <t:${Math.floor(new Date(report.handledAt || report.createdAt).getTime() / 1000)}:R>`,
          inline: false,
        });
      }

      if (report.staffNotes) {
        embed.addFields({ name: '📋 Catatan Staf', value: `> ${report.staffNotes}`, inline: false });
      }

      if (report.logMessageId && report.logChannelId) {
        embed.addFields({
          name: '📍 Saluran Log Staf',
          value: `[Klik Menuju Pesan Laporan Staf](https://discord.com/channels/${interaction.guildId}/${report.logChannelId}/${report.logMessageId})`,
          inline: false,
        });
      }

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 3. Subcommand Stats
    if (sub === 'stats') {
      const stats = getReportStats(interaction.guildId);

      const resolvedPercent =
        stats.total > 0 ? Math.round(((stats.resolved + stats.dismissed) / stats.total) * 100) : 100;

      const embed = new EmbedBuilder()
        .setColor(config.colors.primary)
        .setTitle('📊 Analitik & Statistik Sistem Laporan')
        .setDescription(
          `Metrik penanganan laporan pelanggaran server **${interaction.guild.name}**.`
        )
        .addFields(
          {
            name: '📈 Status Penanganan',
            value:
              `• 📁 **Total Masuk:** ${stats.total}\n` +
              `• 🔴 **Pending:** ${stats.pending}\n` +
              `• 🟡 **Sedang Investigasi:** ${stats.investigating}\n` +
              `• 🟢 **Selesai Ditindak:** ${stats.resolved}\n` +
              `• ⚪ **Ditolak:** ${stats.dismissed}\n` +
              `• ⚡ **Tingkat Penyelesaian:** \`${resolvedPercent}%\``,
            inline: true,
          },
          {
            name: '⚖️ Distribusi Pelanggaran',
            value: Object.entries(REPORT_CATEGORIES)
              .map(([key, cat]) => {
                const count = stats.byCategory[key] || 0;
                return `• ${cat.emoji} **${cat.label}:** ${count}`;
              })
              .join('\n'),
            inline: true,
          }
        )
        .setFooter({ text: 'Data diperbarui secara real-time dari database.' })
        .setTimestamp();

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
