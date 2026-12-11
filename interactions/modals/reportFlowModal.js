const {
  MessageFlags,
  EmbedBuilder,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const {
  createReport,
  updateReport,
  buildReportStaffEmbed,
  buildReportStaffComponents,
  REPORT_CATEGORIES,
} = require('../../utils/reportManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

/**
 * Modal Submit Handler untuk Report Flow (Langkah 2)
 * Custom ID format: report_flow_modal_submit|<userId>|<category>
 * Modal hanya berisi TextInput untuk detail & bukti
 * User dan kategori sudah dipilih via dropdown di langkah 1
 */
module.exports = {
  customId: 'report_flow_modal_submit',

  async execute(interaction) {
    try {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const parts = interaction.customId.split('|');
      const targetUserId = parts[1];
      const selectedCategory = parts[2] || 'other';

      const details = interaction.fields.getTextInputValue('report_flow_details').trim();
      const proof = interaction.fields.getTextInputValue('report_flow_proof')?.trim() || null;
      const additional = interaction.fields.getTextInputValue('report_flow_additional')?.trim() || null;

      const serverConfig = getServerConfig(interaction.guildId);
      const targetChannelId =
        serverConfig.reportChannel || serverConfig.logModChannel || serverConfig.logChannel;

      if (!targetChannelId) {
        return interaction.editReply({
          embeds: [
            BotEmbed.warning(
              'Saluran Laporan Belum Diatur',
              'Saluran pengaduan laporan belum ditentukan oleh Administrator server. Harap hubungi staf atau jalankan `/setup-report`.'
            ),
          ],
        });
      }

      const reportChan = interaction.guild.channels.cache.get(targetChannelId);
      if (!reportChan) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Saluran Laporan Tidak Ditemukan',
              'Saluran audit laporan server tidak ditemukan atau bot tidak memiliki izin akses.'
            ),
          ],
        });
      }

      // Fetch target member/user
      const targetMember = await interaction.guild.members.fetch(targetUserId).catch(() => null);
      const targetUser = targetMember?.user || await interaction.client.users.fetch(targetUserId).catch(() => null);

      if (!targetUser) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Target Tidak Ditemukan', 'Pengguna yang dilaporkan tidak valid atau sudah meninggalkan server.')],
        });
      }

      const isDirectImage = proof?.startsWith('http') && (proof.match(/\.(png|jpg|jpeg|gif|webp)$/i) || proof.includes('cdn.discordapp.com'));

      const fullReason = additional ? `${details}\n\n**Catatan Tambahan:** ${additional}` : details;

      const createdReport = createReport({
        guildId: interaction.guildId,
        type: 'user',
        reporterId: interaction.user.id,
        reporterTag: interaction.user.tag,
        reporterAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
        targetId: targetUser.id,
        targetTag: targetUser.tag,
        targetAvatar: targetUser.displayAvatarURL({ dynamic: true }),
        category: selectedCategory,
        reason: fullReason,
        proofUrl: proof,
        proofAttachment: isDirectImage ? proof : null,
      });

      const staffEmbed = buildReportStaffEmbed(
        createdReport,
        targetMember,
        interaction.guild
      );
      const staffComponents = buildReportStaffComponents(createdReport);

      let contentPing = null;
      if (serverConfig.reportStaffRole && serverConfig.reportPingStaff !== false) {
        contentPing = `🚨 <@&${serverConfig.reportStaffRole}> **Laporan Pelanggaran Baru [${createdReport.id}]**`;
      }

      const sentMsg = await reportChan.send({
        content: contentPing,
        embeds: [staffEmbed],
        components: staffComponents,
      });

      updateReport(createdReport.id, {
        logChannelId: reportChan.id,
        logMessageId: sentMsg.id,
      });

      // Auto-thread jika diaktifkan
      if (serverConfig.reportAutoThread) {
        try {
          const thread = await sentMsg.startThread({
            name: `🧵 Investigasi #${createdReport.id} - ${createdReport.targetTag}`,
            autoArchiveDuration: 1440,
          });

          await thread.send({
            embeds: [
              new EmbedBuilder()
                .setColor(config.colors.primary)
                .setTitle(`🛡️ Ruang Diskusi Investigasi #${createdReport.id}`)
                .setDescription(
                  `Thread khusus tim staf untuk membahas laporan kasus ini secara internal.\n\n` +
                  `• **Pelapor:** <@${createdReport.reporterId}>\n` +
                  `• **Terlapor:** <@${createdReport.targetId}>\n` +
                  `• **Kategori:** \`${REPORT_CATEGORIES[createdReport.category]?.label || createdReport.category}\``
                )
                .setFooter({ text: 'Semua tindakan dapat dieksekusi langsung melalui panel tombol di atas.' }),
            ],
          });

          updateReport(createdReport.id, { threadId: thread.id });
        } catch (thErr) {
          console.warn('[REPORT AUTO-THREAD WARN]', thErr.message);
        }
      }

      // Notifikasi reporter
      if (serverConfig.reportNotifyReporter !== false) {
        try {
          const { notifyReporter } = require('../../utils/reportManager.js');
          if (typeof notifyReporter === 'function') {
            await notifyReporter(interaction.client, createdReport, 'submitted');
          }
        } catch (_) {}
      }

      const successEmbed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('✅ Laporan Berhasil Dikirimkan')
        .setDescription(
          `Terima kasih! Pengaduan Anda terhadap <@${targetUser.id}> telah tercatat dengan ID Kasus **\`#${createdReport.id}\`** dan diteruskan secara rahasia kepada tim staf moderator.\n\n` +
          `🔒 **Privasi & Kerahasiaan Terjamin:**\n` +
          `Identitas Anda tidak akan pernah dibocorkan kepada pihak terlapor. Tim staf akan segera meninjau bukti dan mengambil tindakan yang diperlukan.`
        )
        .addFields(
          { name: '🎯 Terlapor', value: `<@${targetUser.id}> (\`${targetUser.tag}\`)`, inline: true },
          {
            name: '⚖️ Kategori',
            value: REPORT_CATEGORIES[createdReport.category]?.label || createdReport.category,
            inline: true,
          },
          { name: '📋 ID Kasus', value: `\`#${createdReport.id}\``, inline: true }
        )
        .setFooter({ text: 'Anda akan menerima notifikasi otomatis ketika laporan telah selesai diproses.' })
        .setTimestamp();

      return interaction.editReply({ embeds: [successEmbed] });
    } catch (err) {
      console.error('[REPORT FLOW MODAL SUBMIT ERROR]', err);
      return interaction.editReply({
        embeds: [
          BotEmbed.error('Gagal Mengirim Laporan', `Terjadi kendala teknis: ${err.message}`),
        ],
      });
    }
  },
};
