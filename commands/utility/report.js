const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const {
  REPORT_CATEGORIES,
  createReport,
  updateReport,
  checkReportCooldown,
  recordReportCooldown,
  hasOpenDuplicateReport,
  buildReportStaffEmbed,
  buildReportStaffComponents,
  buildPublicReportPanel,
} = require('../../utils/reportManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('report')
    .setDescription('🚨 Laporkan pelanggaran member ke tim Staf secara aman & rahasia')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt
        .setName('target')
        .setDescription('Member yang ingin dilaporkan (kosongkan untuk membuka menu laporan)')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('kategori')
        .setDescription('Kategori pelanggaran')
        .addChoices(
          { name: '📢 Spam & Promosi DM', value: 'spam' },
          { name: '🤬 Pelecehan & Toxic', value: 'harassment' },
          { name: '🚨 Penipuan & Phishing', value: 'scam' },
          { name: '🔞 Konten NSFW / SARA', value: 'nsfw' },
          { name: '📜 Pelanggaran Aturan Server', value: 'rules' },
          { name: '❓ Pelanggaran Lainnya', value: 'other' }
        )
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('alasan')
        .setDescription('Jelaskan kronologi pelanggaran yang terjadi')
        .setMinLength(5)
        .setMaxLength(1000)
        .setRequired(false)
    )
    .addAttachmentOption((opt) =>
      opt
        .setName('bukti')
        .setDescription('Lampirkan screenshot / gambar bukti (opsional)')
        .setRequired(false)
    ),

  async execute(interaction) {
    const targetUser = interaction.options.getUser('target');
    const kategori = interaction.options.getString('kategori') || 'other';
    const alasan = interaction.options.getString('alasan');
    const bukti = interaction.options.getAttachment('bukti');

    // Jika tanpa target/alasan, tampilkan panel pintasan laporan interaktif secara Ephemeral
    if (!targetUser || !alasan) {
      const panel = buildPublicReportPanel(interaction.guild);
      return interaction.reply({
        embeds: [panel.embed],
        components: panel.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (targetUser.id === interaction.user.id) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Laporan Tidak Valid', 'Anda tidak dapat melaporkan diri Anda sendiri.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (targetUser.bot) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Laporan Tidak Valid', 'Anda tidak dapat melaporkan akun bot.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const isAdmin =
      interaction.guild.ownerId === interaction.user.id ||
      interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);

    if (!isAdmin) {
      const cd = checkReportCooldown(interaction.guildId, interaction.user.id, 60);
      if (!cd.allowed) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Harap Tunggu', `Tunggu **${cd.remainingSec} detik** sebelum mengirim laporan baru.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (hasOpenDuplicateReport(interaction.guildId, interaction.user.id, targetUser.id)) {
        return interaction.reply({
          embeds: [
            BotEmbed.warning(
              'Laporan Masih Diproses',
              `Anda sudah memiliki laporan aktif terhadap ${targetUser} yang sedang ditinjau staf.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    const serverConfig = getServerConfig(interaction.guildId);
    const reportChannelId =
      serverConfig.reportChannel || serverConfig.logModChannel || serverConfig.logChannel;

    if (!reportChannelId) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Sistem Laporan Belum Diatur',
            'Admin belum mengatur saluran laporan. Hubungi admin untuk menjalankan `/setup modul:report`.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const reportChan =
      interaction.guild.channels.cache.get(reportChannelId) ||
      (await interaction.guild.channels.fetch(reportChannelId).catch(() => null));

    if (!reportChan) {
      return interaction.reply({
        embeds: [BotEmbed.error('Saluran Tidak Ditemukan', 'Saluran laporan staf tidak dapat diakses oleh bot.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetMember =
      interaction.guild.members.cache.get(targetUser.id) ||
      (await interaction.guild.members.fetch(targetUser.id).catch(() => null));

    const proofAttachment = bukti && bukti.contentType?.startsWith('image/') ? bukti.url : null;

    const report = createReport({
      guildId: interaction.guildId,
      type: 'user',
      reporterId: interaction.user.id,
      reporterTag: interaction.user.tag,
      reporterAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
      targetId: targetUser.id,
      targetTag: targetUser.tag,
      targetAvatar: targetUser.displayAvatarURL({ dynamic: true }),
      category: REPORT_CATEGORIES[kategori] ? kategori : 'other',
      reason: alasan.trim(),
      proofUrl: null,
      proofAttachment,
      channelId: interaction.channelId,
    });

    const staffEmbed = buildReportStaffEmbed(report, targetMember, interaction.guild);
    const staffComponents = buildReportStaffComponents(report);
    const pingText =
      serverConfig.reportPingStaff !== false && serverConfig.reportStaffRole
        ? `<@&${serverConfig.reportStaffRole}> 🚨 Laporan baru masuk (**${report.id}**)`
        : `🚨 Laporan baru masuk (**${report.id}**)`;

    const sentMsg = await reportChan.send({
      content: pingText,
      embeds: [staffEmbed],
      components: staffComponents,
    }).catch(() => null);

    if (!sentMsg) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Gagal Mengirim Laporan', 'Bot tidak memiliki izin mengirim pesan di saluran laporan staf.')],
      });
    }

    let threadId = null;
    if (serverConfig.reportAutoThread && typeof sentMsg.startThread === 'function') {
      const thread = await sentMsg
        .startThread({
          name: `🔍 Investigasi ${report.id} (${targetUser.username})`.substring(0, 95),
          autoArchiveDuration: 1440,
        })
        .catch(() => null);
      if (thread) threadId = thread.id;
    }

    updateReport(report.id, {
      logChannelId: reportChan.id,
      logMessageId: sentMsg.id,
      threadId,
    });
    recordReportCooldown(interaction.guildId, interaction.user.id);

    return interaction.editReply({
      embeds: [
        BotEmbed.success(
          `✅ Laporan Terkirim (${report.id})`,
          `Terima kasih telah membantu menjaga keamanan **${interaction.guild.name}**.\n` +
          `• **Target:** ${targetUser} (\`${targetUser.tag}\`)\n` +
          `• **Kategori:** ${REPORT_CATEGORIES[report.category]?.emoji || '🚨'} ${REPORT_CATEGORIES[report.category]?.label || 'Lainnya'}\n` +
          '• **Status:** 🔴 Menunggu Peninjauan Staf\n\n' +
          '_Identitas Anda dirahasiakan dan Anda akan mendapat notifikasi saat staf menindaklanjuti._'
        ),
      ],
    });
  },
};
