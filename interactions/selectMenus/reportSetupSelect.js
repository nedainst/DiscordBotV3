const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildReportSetupDashboard } = require('../../utils/reportDashboard.js');

module.exports = {
  customId: ['select_report_channel', 'select_report_role'],

  async execute(interaction) {
    if (!interaction.member?.permissions?.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        content: '⛔ Hanya Administrator yang dapat mengubah konfigurasi sistem laporan!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const selectedValue = interaction.values[0];

    if (interaction.customId === 'select_report_channel') {
      updateServerConfig(interaction.guildId, { reportChannel: selectedValue });
    } else if (interaction.customId === 'select_report_role') {
      updateServerConfig(interaction.guildId, { reportStaffRole: selectedValue });
    }

    const dashboard = buildReportSetupDashboard(interaction.guildId, interaction.guild);

    return interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
