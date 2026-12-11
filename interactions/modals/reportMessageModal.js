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
  customId: 'report_msg_modal_submit',

  async execute(interaction) {
    try {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const parts = interaction.customId.split('|');
      const messageId = parts[1];
      const rawCategory = parts[2] || 'other';
      const reason = interaction.fields.getTextInputValue('reportReason').trim();

      const serverConfig = getServerConfig(interaction.guildId);
      const targetChannelId =
        serverConfig.reportChannel || serverConfig.logModChannel || serverConfig.logChannel;

      if (!targetChannelId) {
        return interaction.editReply({
          embeds: [
            BotEmbed.warning(
              'Saluran Laporan Belum Dikonfigurasi',
              'Administrator server belum mengatur saluran pengaduan laporan.\nSilakan hubungi administrator server.'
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
              'Saluran log laporan yang dikonfigurasi tidak dapat ditemukan atau bot tidak memiliki izin akses.'
            ),
          ],
        });
      }

      // Ambil pesan terlapor
      const targetMessage = await interaction.channel.messages.fetch(messageId).catch(() => null);
      const messageUrl = `https://discord.com/channels/${interaction.guildId}/${interaction.channelId}/${messageId}`;

      const targetAuthor = targetMessage?.author || null;
      if (targetAuthor && targetAuthor.id === interaction.user.id) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Target Tidak Valid',
              'Anda tidak dapat melaporkan pesan Anda sendiri!'
            ),
          ],
        });
      }

      const targetMember = targetAuthor
        ? await interaction.guild.members.fetch(targetAuthor.id).catch(() => null)
        : null;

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

      const attachmentUrl = targetMessage?.attachments?.first()?.url || null;

      const createdReport = createReport({
        guildId: interaction.guildId,
        type: 'message',
        reporterId: interaction.user.id,
        reporterTag: interaction.user.tag,
        reporterAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
        targetId: targetAuthor ? targetAuthor.id : 'unknown',
        targetTag: targetAuthor ? targetAuthor.tag : 'Pengirim Tidak Dikenal',
        targetAvatar: targetAuthor ? targetAuthor.displayAvatarURL({ dynamic: true }) : null,
        category: matchedCategory,
        reason: reason,
        proofUrl: messageUrl,
        proofAttachment: attachmentUrl,
        messageId: messageId,
        channelId: interaction.channelId,
        messageContent: targetMessage?.content || null,
        messageUrl: messageUrl,
      });

      const staffEmbed = buildReportStaffEmbed(
        createdReport,
        targetMember,
        interaction.guild
      );
      const staffComponents = buildReportStaffComponents(createdReport);

      let contentPing = null;
      if (serverConfig.reportStaffRole && serverConfig.reportPingStaff !== false) {
        contentPing = `🚨 <@&${serverConfig.reportStaffRole}> **Laporan Pesan Baru Masuk [${createdReport.id}]**`;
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
            name: `🧵 Kasus #${createdReport.id} - Pesan ${createdReport.targetTag}`,
            autoArchiveDuration: 1440,
          });

          await thread.send({
            embeds: [
              new EmbedBuilder()
                .setColor(config.colors.primary)
                .setTitle(`🛡️ Ruang Diskusi Laporan Pesan #${createdReport.id}`)
                .setDescription(
                  `Thread khusus tim staf untuk membahas laporan pesan ini secara internal.\n\n` +
                    `• **Pelapor:** <@${createdReport.reporterId}>\n` +
                    `• **Pengirim Pesan:** <@${createdReport.targetId}>\n` +
                    `• **Tautan Pesan:** [Klik Menuju Pesan](${messageUrl})\n` +
                    `• **Kategori:** \`${REPORT_CATEGORIES[createdReport.category]?.label || createdReport.category}\``
                ),
            ],
          });

          updateReport(createdReport.id, { threadId: thread.id });
        } catch (thErr) {
          console.warn('[REPORT MESSAGE AUTO-THREAD WARN]', thErr.message);
        }
      }

      const successEmbed = new EmbedBuilder()
        .setColor(config.colors.success)
        .setTitle('✅ Laporan Pesan Berhasil Diteruskan')
        .setDescription(
          `Terima kasih! Pengaduan pesan telah terdaftar dengan ID Kasus **\`#${createdReport.id}\`** dan diteruskan kepada tim moderator.\n\n` +
            `🔒 **Privasi & Kerahasiaan:**\n` +
            `Identitas Anda dirahasiakan dan tim moderator akan segera mengambil tindakan yang diperlukan.`
        )
        .addFields(
          { name: '🎯 Pengirim Pesan', value: targetAuthor ? `<@${targetAuthor.id}>` : 'Tidak Dikenal', inline: true },
          {
            name: '⚖️ Kategori',
            value: REPORT_CATEGORIES[createdReport.category]?.label || createdReport.category,
            inline: true,
          },
          { name: '📋 ID Kasus', value: `\`#${createdReport.id}\``, inline: true }
        )
        .setFooter({ text: 'Terima kasih telah membantu menjaga komunitas kita tetap aman.' })
        .setTimestamp();

      return interaction.editReply({ embeds: [successEmbed] });
    } catch (error) {
      console.error('[REPORT MESSAGE MODAL ERROR]', error);
      return interaction.editReply({
        embeds: [
          BotEmbed.error('Gagal Mengirim Laporan', `Terjadi kesalahan: ${error.message}`),
        ],
      });
    }
  },
};
