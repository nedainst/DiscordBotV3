const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildReportSetupDashboard } = require('../../utils/reportDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-report')
    .setDescription('Panel Kontrol & Konfigurasi Sistem Laporan Pengaduan Terpadu (Pro)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((opt) =>
      opt
        .setName('saluran')
        .setDescription('Saluran khusus tempat semua laporan member akan dikirimkan')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addRoleOption((opt) =>
      opt
        .setName('role_staf')
        .setDescription('Role staf / moderator khusus yang menangani laporan')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('auto_thread')
        .setDescription('Buat thread investigasi rahasia secara otomatis untuk setiap laporan baru?')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('notifikasi_dm')
        .setDescription('Kirimkan notifikasi pembaruan ke DM pelapor saat laporan diproses?')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('ping_staf')
        .setDescription('Sebut role staf ketika ada laporan baru masuk?')
        .setRequired(false)
    ),

  async execute(interaction) {
    const reportChan = interaction.options.getChannel('saluran');
    const staffRole = interaction.options.getRole('role_staf');
    const autoThread = interaction.options.getBoolean('auto_thread');
    const notifDm = interaction.options.getBoolean('notifikasi_dm');
    const pingStaf = interaction.options.getBoolean('ping_staf');

    const updates = {};
    if (reportChan) updates.reportChannel = reportChan.id;
    if (staffRole) updates.reportStaffRole = staffRole.id;
    if (autoThread !== null) updates.reportAutoThread = autoThread;
    if (notifDm !== null) updates.reportNotifyReporter = notifDm;
    if (pingStaf !== null) updates.reportPingStaff = pingStaf;

    if (Object.keys(updates).length > 0) {
      updateServerConfig(interaction.guildId, updates);
    }

    const dashboard = buildReportSetupDashboard(interaction.guildId, interaction.guild);

    return interaction.reply({
      embeds: [dashboard.embed],
      components: dashboard.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
