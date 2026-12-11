const { MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildReportSetupDashboard } = require('../../utils/reportDashboard.js');

module.exports = {
  customId: 'report_setup_modal',

  async execute(interaction) {
    const title = interaction.fields.getTextInputValue('txt_report_title');
    const desc = interaction.fields.getTextInputValue('txt_report_desc');
    const footer = interaction.fields.getTextInputValue('txt_report_footer');
    const color = interaction.fields.getTextInputValue('txt_report_color');

    // Validasi hex color
    let safeColor = color?.trim();
    if (safeColor && !/^#[0-9A-Fa-f]{6}$/.test(safeColor)) {
      safeColor = '#EF4444';
    }

    updateServerConfig(interaction.guildId, {
      reportTitle: title?.trim() || undefined,
      reportDesc: desc?.trim() || undefined,
      reportFooter: footer?.trim() || undefined,
      reportColor: safeColor || undefined,
    });

    const dashboard = buildReportSetupDashboard(interaction.guildId, interaction.guild);
    const navRow = interaction.message?.components?.find(
      (row) => row.components[0]?.customId === 'setup_main_menu'
    );
    if (navRow && dashboard.components.length < 5) {
      dashboard.components.unshift(navRow);
    }

    try {
      await interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    } catch {
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: '✅ Pengaturan teks dan tampilan embed laporan berhasil diperbarui!',
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      }
    }
  },
};
