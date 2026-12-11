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
  customId: 'reportUserModal',

  async execute(interaction) {
    try {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const targetUserId = interaction.customId.split('|')[1];
      const rawCategory = interaction.fields.getTextInputValue('reportCategory').trim();
      const details = interaction.fields.getTextInputValue('reportDetails').trim();
      const proof = interaction.fields.getTextInputValue('reportProof')?.trim() || null;

      const serverConfig = getServerConfig(interaction.guildId);
      const targetChannelId =
        serverConfig.reportChannel || serverConfig.logModChannel || serverConfig.logChannel;

      if (!targetChannelId) {
        return interaction.editReply({
          embeds: [
            BotEmbed.warning(
              'Saluran Laporan Belum Diatur',
              'Saluran pengaduan laporan belum ditentukan oleh Administrator server.'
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

      const targetMember = interaction.guild.members.cache.get(targetUserId) || (await interaction.guild.members.fetch(targetUserId).catch(() => null));
      const targetUser = targetMember ? targetMember.user : (interaction.client.users.cache.get(targetUserId) || (await interaction.client.users.fetch(targetUserId).catch(() => null)));

      if (!targetUser) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Target Tidak Ditemukan', 'Pengguna yang dilaporkan tidak valid.')],
        });
      }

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

      const isDirectImage = proof?.startsWith('http') && (proof.match(/\.(png|jpg|jpeg|gif|webp)$/i) || proof.includes('cdn.discordapp.com'));

      const createdReport = createReport({
        guildId: interaction.guildId,
        type: 'user',
        reporterId: interaction.user.id,
        reporterTag: interaction.user.tag,
        reporterAvatar: interaction.user.displayAvatarURL({ dynamic: true }),
        targetId: targetUser.id,
        targetTag: targetUser.tag,
        targetAvatar: targetUser.displayAvatarURL({ dynamic: true }),
        category: matchedCategory,
        reason: details,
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
                  `Thread khusus staf untuk membahas laporan ini.\n\n` +
                    `• **Pelapor:** <@${createdReport.reporterId}>\n` +
                    `• **Terlapor:** <@${createdReport.targetId}>\n` +
                    `• **Kategori:** \`${REPORT_CATEGORIES[createdReport.category]?.label || createdReport.category}\``
                ),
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
          `Terima kasih! Pengaduan Anda terhadap <@${targetUser.id}> telah tercatat dengan ID Kasus **\`#${createdReport.id}\`** dan diteruskan secara rahasia kepada tim staf moderator.`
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
        .setFooter({ text: 'Identitas Anda dirahasiakan dan dijamin aman.' })
        .setTimestamp();

      return interaction.editReply({ embeds: [successEmbed] });
    } catch (err) {
      console.error('[REPORT USER MODAL ERROR]', err);
      return interaction.editReply({
        embeds: [
          BotEmbed.error('Gagal Mengirim Laporan', `Terjadi kesalahan teknis: ${err.message}`),
        ],
      });
    }
  },
};
