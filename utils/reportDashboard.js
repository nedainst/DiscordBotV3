const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const { getReportStats } = require('./reportManager.js');
const config = require('../config.json');

function buildReportSetupDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);
  const stats = getReportStats(guildId);

  const reportChanId = serverConfig.reportChannel;
  const staffRoleId = serverConfig.reportStaffRole;
  const autoThread = Boolean(serverConfig.reportAutoThread);
  const notifyReporter = serverConfig.reportNotifyReporter !== false;
  const pingStaff = serverConfig.reportPingStaff !== false;

  const fallbackChanId = serverConfig.logModChannel || serverConfig.logChannel;

  const embed = new EmbedBuilder()
    .setColor(config.colors.primary)
    .setTitle('🛡️ Panel Kontrol & Konfigurasi Sistem Laporan Pengaduan')
    .setDescription(
      `Sistem laporan mutakhir memungkinkan anggota melaporkan pelanggaran pengguna dan pesan secara aman & rahasia. Staf moderator dapat langsung mengeksekusi sanksi (Warn, Timeout, Kick, Ban) dan membuka thread investigasi internal.`
    )
    .addFields(
      {
        name: '📢 Saluran Laporan Pengaduan',
        value: reportChanId
          ? `<#${reportChanId}> (\`${reportChanId}\`)`
          : fallbackChanId
          ? `<#${fallbackChanId}> *(Fallback dari Log Moderasi/Umum)*`
          : '⚠️ *Belum Dikonfigurasi (Gunakan menu di bawah)*',
        inline: false,
      },
      {
        name: '🛡️ Role Staf Khusus',
        value: staffRoleId ? `<@&${staffRoleId}>` : '_Semua anggota dengan izin Moderate/Manage Guild_',
        inline: true,
      },
      {
        name: '🧵 Thread Investigasi Otomatis',
        value: autoThread ? '🟢 **Aktif** *(Buat thread private)*' : '🔴 **Nonaktif**',
        inline: true,
      },
      {
        name: '📬 Notifikasi DM Pelapor',
        value: notifyReporter ? '🟢 **Aktif** *(Kirim update ke DM)*' : '🔴 **Nonaktif**',
        inline: true,
      },
      {
        name: '🔔 Mention/Ping Staf',
        value: pingStaff ? '🟢 **Aktif**' : '🔴 **Nonaktif**',
        inline: true,
      },
      {
        name: '🎨 Tampilan Embed Laporan',
        value:
          `• **Judul:** \`${serverConfig.reportTitle || '🚨 Laporan Pelanggaran Member'}\`\n` +
          `• **Warna:** \`${serverConfig.reportColor || '#EF4444'}\`\n` +
          `• **Footer:** \`${serverConfig.reportFooter || '{server} • Silhouette Report System'}\``,
        inline: false,
      },
      {
        name: '📊 Ringkasan Statistik Laporan',
        value:
          `• 📁 **Total Kasus:** ${stats.total}\n` +
          `• 🔴 **Menunggu Peninjauan:** ${stats.pending}\n` +
          `• 🟡 **Dalam Investigasi:** ${stats.investigating}\n` +
          `• 🟢 **Selesai Ditangani:** ${stats.resolved}\n` +
          `• ⚪ **Ditolak:** ${stats.dismissed}`,
        inline: false,
      }
    )
    .setFooter({
      text: `${guild.name} • Silhouette Report Control Panel`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();

  // Menu Pemilih Saluran
  const channelRow = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('select_report_channel')
      .setPlaceholder('📢 Pilih saluran untuk menerima laporan pengaduan...')
      .setChannelTypes(ChannelType.GuildText)
      .setMinValues(1)
      .setMaxValues(1)
  );

  // Menu Pemilih Role Staf
  const roleRow = new ActionRowBuilder().addComponents(
    new RoleSelectMenuBuilder()
      .setCustomId('select_report_role')
      .setPlaceholder('🛡️ Pilih role staf yang berhak menangani laporan...')
      .setMinValues(1)
      .setMaxValues(1)
  );

  // Tombol Toggle, Kustomisasi & Uji Coba
  const btnRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('btn_report_edit_modal')
      .setLabel('Edit Teks & Warna')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🎨'),
    new ButtonBuilder()
      .setCustomId('btn_report_toggle_thread')
      .setLabel(autoThread ? 'Auto-Thread: ON' : 'Auto-Thread: OFF')
      .setStyle(autoThread ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('🧵'),
    new ButtonBuilder()
      .setCustomId('btn_report_toggle_dm')
      .setLabel(notifyReporter ? 'DM Pelapor: ON' : 'DM Pelapor: OFF')
      .setStyle(notifyReporter ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('📬'),
    new ButtonBuilder()
      .setCustomId('btn_report_toggle_ping')
      .setLabel(pingStaff ? 'Ping Staf: ON' : 'Ping Staf: OFF')
      .setStyle(pingStaff ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('🔔'),
    new ButtonBuilder()
      .setCustomId('btn_report_test_send')
      .setLabel('Uji Kirim (Test)')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🧪')
  );

  const rowAdvanced = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('btn_report_autosetup')
      .setLabel('Auto-Setup')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('⚡'),
    new ButtonBuilder()
      .setCustomId('btn_report_deploy_panel')
      .setLabel('Pasang Panel Publik')
      .setStyle(ButtonStyle.Success)
      .setEmoji('📮'),
    new ButtonBuilder()
      .setCustomId('btn_report_queue')
      .setLabel(`Antrean Pending (${stats.pending + stats.investigating})`)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('📋')
  );

  return {
    embed,
    components: [channelRow, roleRow, btnRow, rowAdvanced],
  };
}

module.exports = {
  buildReportSetupDashboard,
};
