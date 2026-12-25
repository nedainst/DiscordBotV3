const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
  PermissionFlagsBits,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const {
  createReport,
  updateReport,
  buildReportStaffEmbed,
  buildReportStaffComponents,
} = require('../../utils/reportManager.js');
const { buildReportSetupDashboard } = require('../../utils/reportDashboard.js');

module.exports = {
  customId: [
    'btn_report_edit_modal',
    'btn_report_toggle_thread',
    'btn_report_toggle_dm',
    'btn_report_toggle_ping',
    'btn_report_test_send',
  ],

  async execute(interaction) {
    if (!interaction.member?.permissions?.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        content: '⛔ Hanya Administrator yang dapat mengubah konfigurasi laporan!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const serverConfig = getServerConfig(interaction.guildId);

    if (interaction.customId === 'btn_report_edit_modal') {
      const modal = new ModalBuilder()
        .setCustomId('report_setup_modal')
        .setTitle('Kustomisasi Teks & Embed Laporan');

      const titleInput = new TextInputBuilder()
        .setCustomId('txt_report_title')
        .setLabel('Judul Embed Laporan')
        .setStyle(TextInputStyle.Short)
        .setValue(serverConfig.reportTitle || '🚨 Laporan Pelanggaran Member')
        .setMaxLength(150)
        .setRequired(false);

      const descInput = new TextInputBuilder()
        .setCustomId('txt_report_desc')
        .setLabel('Deskripsi Awal Embed Laporan')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(serverConfig.reportDesc || 'Sebuah pengaduan pelanggaran telah diajukan dan membutuhkan penanganan staf moderator.')
        .setMaxLength(2000)
        .setRequired(false);

      const footerInput = new TextInputBuilder()
        .setCustomId('txt_report_footer')
        .setLabel('Teks Footer Embed')
        .setStyle(TextInputStyle.Short)
        .setValue(serverConfig.reportFooter || `${interaction.guild.name} • Silhouette Report System`)
        .setMaxLength(100)
        .setRequired(false);

      const colorInput = new TextInputBuilder()
        .setCustomId('txt_report_color')
        .setLabel('Warna Aksen Hex (misal: #EF4444)')
        .setStyle(TextInputStyle.Short)
        .setValue(serverConfig.reportColor || '#EF4444')
        .setMaxLength(7)
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(titleInput),
        new ActionRowBuilder().addComponents(descInput),
        new ActionRowBuilder().addComponents(footerInput),
        new ActionRowBuilder().addComponents(colorInput)
      );

      return interaction.showModal(modal);
    }

    if (interaction.customId === 'btn_report_toggle_thread') {
      const nextVal = !Boolean(serverConfig.reportAutoThread);
      updateServerConfig(interaction.guildId, { reportAutoThread: nextVal });
    } else if (interaction.customId === 'btn_report_toggle_dm') {
      const currentVal = serverConfig.reportNotifyReporter !== false;
      updateServerConfig(interaction.guildId, { reportNotifyReporter: !currentVal });
    } else if (interaction.customId === 'btn_report_toggle_ping') {
      const currentVal = serverConfig.reportPingStaff !== false;
      updateServerConfig(interaction.guildId, { reportPingStaff: !currentVal });
    } else if (interaction.customId === 'btn_report_test_send') {
      const targetChannelId =
        serverConfig.reportChannel || serverConfig.logModChannel || serverConfig.logChannel;

      if (!targetChannelId) {
        return interaction.reply({
          content: '⚠️ Harap pilih saluran laporan terlebih dahulu sebelum mengirim tes!',
          flags: MessageFlags.Ephemeral,
        });
      }

      const chan = interaction.guild.channels.cache.get(targetChannelId);
      if (!chan) {
        return interaction.reply({
          content: '⚠️ Saluran laporan tidak ditemukan atau bot tidak memiliki akses!',
          flags: MessageFlags.Ephemeral,
        });
      }

      try {
        const testReport = createReport({
          guildId: interaction.guildId,
          type: 'user',
          reporterId: interaction.user.id,
          reporterTag: interaction.user.tag,
          reporterAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
          targetId: interaction.client.user.id,
          targetTag: interaction.client.user.tag,
          targetAvatar: interaction.client.user.displayAvatarURL({ dynamic: true }),
          category: 'other',
          reason: 'Ini adalah pengujian otomatis konfigurasi saluran laporan (Test Report). Semua tombol di bawah berfungsi normal.',
          proofUrl: null,
          proofAttachment: null,
        });

        const staffEmbed = buildReportStaffEmbed(testReport, null, interaction.guild);
        const staffComponents = buildReportStaffComponents(testReport);

        const testMsg = await chan.send({
          content: `🧪 **[UJI COBA SISTEM LAPORAN]** - Kasus #${testReport.id}`,
          embeds: [staffEmbed],
          components: staffComponents,
        });

        updateReport(testReport.id, {
          logChannelId: chan.id,
          logMessageId: testMsg.id,
        });

        return interaction.reply({
          content: `✅ Berhasil mengirimkan laporan tes ke ${chan}! Silakan periksa saluran tersebut.`,
          flags: MessageFlags.Ephemeral,
        });
      } catch (err) {
        return interaction.reply({
          content: `❌ Gagal mengirimkan laporan tes: ${err.message}`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    const dashboard = buildReportSetupDashboard(interaction.guildId, interaction.guild);
    return interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
