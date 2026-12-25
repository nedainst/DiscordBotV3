const {
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const {
  REPORT_CATEGORIES,
  REPORT_STATUSES,
  getReportsByGuild,
  buildPublicReportPanel,
} = require('../../utils/reportManager.js');
const { buildReportSetupDashboard } = require('../../utils/reportDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: [
    'btn_report_autosetup',
    'btn_report_deploy_panel',
    'btn_report_queue',
    'btn_report_my_status',
  ],

  async execute(interaction) {
    const baseId = interaction.customId.split('|')[0];
    const guild = interaction.guild;

    // 1. Member melihat status laporan miliknya sendiri (Ephemeral)
    if (baseId === 'btn_report_my_status') {
      const { reports, total } = getReportsByGuild(guild.id, {
        reporterId: interaction.user.id,
        limit: 8,
      });

      const lines = reports.length > 0
        ? reports.map((r) => {
            const cat = REPORT_CATEGORIES[r.category] || REPORT_CATEGORIES.other;
            const st = REPORT_STATUSES[r.status] || REPORT_STATUSES.pending;
            const ts = Math.floor(new Date(r.createdAt).getTime() / 1000);
            return `• **\`${r.id}\`** ${cat.emoji} ${cat.label} — ${st.badge}\n> Target: <@${r.targetId}> • <t:${ts}:R>${r.actionTaken ? ` • Tindakan: \`${r.actionTaken}\`` : ''}`;
          }).join('\n\n')
        : '_Kamu belum pernah mengirimkan laporan di server ini._';

      const embed = new EmbedBuilder()
        .setColor('#38BDF8')
        .setTitle(`📋 Status Laporan Saya (${total})`)
        .setDescription(lines.substring(0, 3800))
        .setFooter({ text: `${guild.name} • Hanya kamu yang dapat melihat pesan ini` })
        .setTimestamp();

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    // Aksi di bawah khusus Admin / Moderator
    const isStaff =
      guild.ownerId === interaction.user.id ||
      interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) ||
      interaction.member?.permissions?.has(PermissionFlagsBits.ModerateMembers);

    if (!isStaff) {
      return interaction.reply({
        embeds: [BotEmbed.error('Akses Ditolak', 'Hanya Staf / Administrator yang dapat menggunakan tombol ini.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Lihat antrean laporan Pending & Investigating
    if (baseId === 'btn_report_queue') {
      const pending = getReportsByGuild(guild.id, { status: 'pending', limit: 10 }).reports;
      const investigating = getReportsByGuild(guild.id, { status: 'investigating', limit: 10 }).reports;
      const active = [...pending, ...investigating].slice(0, 10);

      const lines = active.length > 0
        ? active.map((r) => {
            const cat = REPORT_CATEGORIES[r.category] || REPORT_CATEGORIES.other;
            const st = REPORT_STATUSES[r.status] || REPORT_STATUSES.pending;
            const link = r.logChannelId && r.logMessageId
              ? `[Buka Kasus](https://discord.com/channels/${guild.id}/${r.logChannelId}/${r.logMessageId})`
              : '';
            return `• **\`${r.id}\`** ${st.badge} • ${cat.emoji} ${cat.label} ${link}\n> Target: <@${r.targetId}> • Pelapor: <@${r.reporterId}>`;
          }).join('\n\n')
        : '✅ Tidak ada antrean laporan tertunda saat ini!';

      const embed = new EmbedBuilder()
        .setColor(active.length > 0 ? '#F59E0B' : '#10B981')
        .setTitle(`📋 Antrean Laporan Aktif (${active.length})`)
        .setDescription(lines.substring(0, 3800))
        .setFooter({ text: `${guild.name} • Klik tautan kasus untuk langsung menindak` })
        .setTimestamp();

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    // 3. Pasang Panel Pengaduan Publik di channel saat ini
    if (baseId === 'btn_report_deploy_panel') {
      const panel = buildPublicReportPanel(guild);
      const sent = await interaction.channel.send({
        embeds: [panel.embed],
        components: panel.components,
      }).catch(() => null);

      if (!sent) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Memasang Panel', 'Bot tidak memiliki izin mengirim pesan di channel ini.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({
        embeds: [BotEmbed.success('📮 Panel Laporan Publik Terpasang', `Panel pengaduan berhasil dikirim ke ${interaction.channel}.\n🔗 [Lihat Panel](${sent.url})`)],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 4. Auto-Setup 1-Klik Saluran Privat Staf (#laporan-staf)
    if (baseId === 'btn_report_autosetup') {
      if (!interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) && guild.ownerId !== interaction.user.id) {
        return interaction.reply({
          embeds: [BotEmbed.error('Akses Ditolak', 'Hanya Administrator yang dapat menjalankan Auto-Setup.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const botMember = guild.members.me;
      if (!botMember?.permissions?.has(PermissionFlagsBits.ManageChannels)) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Izin Kurang', 'Bot membutuhkan izin **Manage Channels** untuk membuat channel laporan otomatis.')],
        });
      }

      const cfg = getServerConfig(guild.id);
      const overwrites = [
        { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        {
          id: botMember.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.EmbedLinks,
            PermissionFlagsBits.ManageThreads,
            PermissionFlagsBits.CreatePrivateThreads,
          ],
        },
      ];
      if (cfg.reportStaffRole && guild.roles.cache.has(cfg.reportStaffRole)) {
        overwrites.push({ id: cfg.reportStaffRole, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });
      }
      if (cfg.modRole && guild.roles.cache.has(cfg.modRole)) {
        overwrites.push({ id: cfg.modRole, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });
      }

      let reportChan = guild.channels.cache.find(
        (c) => c.type === ChannelType.GuildText && /^(laporan-staf|report-logs|reports)$/i.test(c.name)
      );
      if (!reportChan) {
        reportChan = await guild.channels.create({
          name: 'laporan-staf',
          type: ChannelType.GuildText,
          topic: 'Saluran privat staf untuk menerima dan menindak laporan pelanggaran member.',
          permissionOverwrites: overwrites,
        });
      }

      updateServerConfig(guild.id, {
        reportChannel: reportChan.id,
        reportAutoThread: true,
        reportNotifyReporter: true,
        reportPingStaff: true,
      });

      const dash = buildReportSetupDashboard(guild.id, guild);
      await interaction.message.edit({ embeds: [dash.embed], components: dash.components }).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            '⚡ Sistem Report 2.0 Siap Digunakan!',
            `• **Saluran Laporan Staf (Privat):** <#${reportChan.id}>\n` +
            '• **Auto-Thread Investigasi:** 🟢 Aktif\n' +
            '• **Notifikasi DM Pelapor:** 🟢 Aktif\n' +
            '• **Ping Staf:** 🟢 Aktif\n\n' +
            '_Tips: Klik **📮 Pasang Panel Publik** di channel khusus member agar member bisa melapor 1-klik._'
          ),
        ],
      });
    }
  },
};
