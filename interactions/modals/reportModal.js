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

module.exports = {
  customId: 'report_user_modal',

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const rawTarget = interaction.fields.getTextInputValue('report_target').trim();
    const rawCategory = interaction.fields.getTextInputValue('report_category').trim();
    const details = interaction.fields.getTextInputValue('report_details').trim();
    const proof = interaction.fields.getTextInputValue('report_proof')?.trim() || null;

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

    // Ekstrak ID dari mention <@12345> atau raw ID
    const idMatch = rawTarget.match(/\d{17,20}/);
    const targetId = idMatch ? idMatch[0] : null;

    if (targetId && targetId === interaction.user.id) {
      return interaction.editReply({
        embeds: [
          BotEmbed.error('Target Tidak Valid', 'Anda tidak dapat melaporkan diri Anda sendiri!'),
        ],
      });
    }

    let targetMember = null;
    let targetTag = rawTarget;
    let targetAvatar = null;

    if (targetId) {
      targetMember = await interaction.guild.members.fetch(targetId).catch(() => null);
      if (targetMember) {
        targetTag = targetMember.user.tag;
        targetAvatar = targetMember.user.displayAvatarURL({ dynamic: true });
      }
    }

    // Normalisasi kategori
    let matchedCategory = 'other';
    const lowCat = rawCategory.toLowerCase();
    if (lowCat.includes('spam') || lowCat.includes('promo')) matchedCategory = 'spam';
    else if (lowCat.includes('toxic') || lowCat.includes('pelecehan') || lowCat.includes('kasar'))
      matchedCategory = 'harassment';
    else if (lowCat.includes('tipu') || lowCat.includes('scam') || lowCat.includes('phishing'))
      matchedCategory = 'scam';
    else if (lowCat.includes('nsfw') || lowCat.includes('sara') || lowCat.includes('dewasa'))
      matchedCategory = 'nsfw';
    else if (lowCat.includes('rule') || lowCat.includes('aturan')) matchedCategory = 'rules';

    try {
      const createdReport = createReport({
        guildId: interaction.guildId,
        type: 'user',
        reporterId: interaction.user.id,
        reporterTag: interaction.user.tag,
        reporterAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
        targetId: targetId || 'unknown',
        targetTag: targetTag,
        targetAvatar: targetAvatar,
        category: matchedCategory,
        reason: details,
        proofUrl: proof,
        proofAttachment: proof?.startsWith('http') && (proof.match(/\.(png|jpg|jpeg|gif|webp)$/i) || proof.includes('cdn.discordapp.com')) ? proof : null,
      });

      const staffEmbed = buildReportStaffEmbed(
        createdReport,
        targetMember,
        interaction.guild
      );
      const staffComponents = buildReportStaffComponents(createdReport);

      let contentPing = null;
      if (serverConfig.reportStaffRole && serverConfig.reportPingStaff !== false) {
        contentPing = `🚨 <@&${serverConfig.reportStaffRole}> **Laporan Baru Masuk [${createdReport.id}]**`;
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

      const successEmbed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('✅ Laporan Berhasil Dikirimkan')
        .setDescription(
          `Terima kasih! Pengaduan Anda telah terdaftar dengan ID Kasus **\`#${createdReport.id}\`** dan diteruskan secara rahasia kepada tim staf moderator.\n\n` +
            `🔒 **Privasi & Kerahasiaan Terjamin:**\n` +
            `Identitas Anda tidak akan pernah dibocorkan kepada pihak terlapor. Tim staf akan segera meninjau bukti dan mengambil tindakan yang diperlukan.`
        )
        .addFields(
          { name: '🎯 Terlapor', value: targetId ? `<@${targetId}>` : rawTarget, inline: true },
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
      console.error('[REPORT MODAL SUBMIT ERROR]', err);
      return interaction.editReply({
        embeds: [
          BotEmbed.error('Gagal Mengirim Laporan', `Terjadi kendala teknis: ${err.message}`),
        ],
      });
    }
  },
};
