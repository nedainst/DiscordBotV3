const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { getServerConfig, addWarning } = require('../../config/database.js');
const {
  getReport,
  updateReport,
  buildReportStaffEmbed,
  buildReportStaffComponents,
  notifyReporter,
} = require('../../utils/reportManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

function parseDuration(str) {
  if (!str) return null;
  const cleaned = str.trim().toLowerCase();
  const match = cleaned.match(/^(\d+)\s*(s|m|h|d|w)?$/);
  if (!match) return null;

  const value = parseInt(match[1], 10);
  const unit = match[2] || 'm';

  switch (unit) {
    case 's': return value * 1000;
    case 'm': return value * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    case 'w': return value * 7 * 24 * 60 * 60 * 1000;
    default: return value * 60 * 1000;
  }
}

function formatDuration(ms) {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds} Detik`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} Menit`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} Jam`;
  const days = Math.floor(hours / 24);
  return `${days} Hari`;
}

module.exports = {
  customId: [
    'report_action_warn',
    'report_action_timeout',
    'report_action_kick',
    'report_action_ban',
    'report_action_dismiss',
  ],

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const parts = interaction.customId.split('|');
    const action = parts[0];
    const paramId = parts[1];

    const isReportId = paramId && paramId.startsWith('RPT-');
    const report = isReportId ? getReport(paramId) : null;
    const targetUserId = report ? report.targetId : paramId.replace('legacy_', '');

    const serverConfig = getServerConfig(interaction.guildId);

    // 1. Aksi Dismiss (Tolak Laporan)
    if (action === 'report_action_dismiss') {
      const dismissReason = interaction.fields.getTextInputValue('dismiss_reason').trim();

      if (report) {
        updateReport(report.id, {
          status: 'dismissed',
          actionTaken: `Ditolak: ${dismissReason}`,
          staffNotes: dismissReason,
          handledById: interaction.user.id,
          handledByTag: interaction.user.tag,
          handledAt: new Date().toISOString(),
        });

        const updatedReport = getReport(report.id);
        const targetMember = interaction.guild.members.cache.get(report.targetId) || (await interaction.guild.members.fetch(report.targetId).catch(() => null));
        const embed = buildReportStaffEmbed(updatedReport, targetMember, interaction.guild);
        const components = buildReportStaffComponents(updatedReport);

        try {
          const msg = await interaction.channel.messages.fetch(report.logMessageId || interaction.message?.id).catch(() => null);
          if (msg) await msg.edit({ embeds: [embed], components });
        } catch (_) {}

        if (serverConfig.reportNotifyReporter !== false) {
          await notifyReporter(
            interaction.client,
            updatedReport,
            '⚪ Ditolak / Tidak Terbukti',
            `Laporan ditolak oleh tim staf dengan catatan: *"${dismissReason}"*.`
          );
        }

        return interaction.editReply({
          content: `⚪ Kasus **#${report.id}** berhasil ditandai sebagai **Ditolak**.\nAlasan: ${dismissReason}`,
        });
      } else {
        return interaction.editReply({
          content: '✅ Laporan berhasil ditolak.',
        });
      }
    }

    // Validasi target member untuk aksi moderasi
    const targetMember = interaction.guild.members.cache.get(targetUserId) || (await interaction.guild.members.fetch(targetUserId).catch(() => null));
    if (!targetMember) {
      return interaction.editReply({
        content: `⚠️ Anggota dengan ID \`${targetUserId}\` tidak ditemukan atau sudah keluar dari server.`,
      });
    }

    if (targetMember.roles.highest.position >= (interaction.member?.roles?.highest?.position ?? 0)) {
      return interaction.editReply({
        content: '⛔ Anda tidak dapat memoderasi anggota dengan posisi role yang sama atau lebih tinggi!',
      });
    }

    const actionReason = interaction.fields.getTextInputValue('action_reason')?.trim() || 'Pelanggaran aturan server';

    // Helper untuk sinkronisasi pesan log & laporan
    const finalizeReport = async (actionLabel, notifyText) => {
      if (report) {
        updateReport(report.id, {
          status: 'resolved',
          actionTaken: actionLabel,
          staffNotes: actionReason,
          handledById: interaction.user.id,
          handledByTag: interaction.user.tag,
          handledAt: new Date().toISOString(),
        });

        const updatedReport = getReport(report.id);
        const embed = buildReportStaffEmbed(updatedReport, targetMember, interaction.guild);
        const components = buildReportStaffComponents(updatedReport);

        try {
          const msg = await interaction.channel.messages.fetch(report.logMessageId || interaction.message?.id).catch(() => null);
          if (msg) await msg.edit({ embeds: [embed], components });
        } catch (_) {}

        if (serverConfig.reportNotifyReporter !== false) {
          await notifyReporter(
            interaction.client,
            updatedReport,
            '🟢 Selesai Ditangani',
            notifyText
          );
        }
      }
    };

    // 2. Aksi Warn
    if (action === 'report_action_warn') {
      try {
        const newWarn = addWarning(interaction.guildId, targetUserId, {
          moderatorId: interaction.user.id,
          moderatorTag: interaction.user.tag,
          reason: actionReason,
        });

        // Kirim DM peringatan ke target
        await targetMember.send({
          embeds: [
            BotEmbed.warning(
              'Peringatan Resmi Diterima',
              `Anda menerima peringatan resmi di **${interaction.guild.name}**.\n**Alasan:** ${actionReason}\n**ID:** \`${newWarn.id}\``
            ),
          ],
        }).catch(() => {});

        await interaction.channel.send({
          content: `⚠️ **MODERASI:** ${targetMember} telah diberikan peringatan resmi oleh ${interaction.user} (ID: \`${newWarn.id}\`).`,
        });

        await finalizeReport(
          `Peringatan Resmi (Warn) - ID: ${newWarn.id}`,
          `Peringatan resmi (Warn) telah diberikan kepada terlapor <@${targetUserId}>.`
        );

        return interaction.editReply({
          content: `✅ Berhasil memberikan peringatan (Warn) kepada ${targetMember}.`,
        });
      } catch (err) {
        return interaction.editReply({
          content: `❌ Gagal memberikan peringatan: ${err.message}`,
        });
      }
    }

    // 3. Aksi Timeout
    if (action === 'report_action_timeout') {
      const rawDuration = interaction.fields.getTextInputValue('timeout_duration')?.trim() || '1h';
      const durationMs = parseDuration(rawDuration);
      const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;

      if (!durationMs || durationMs < 5000 || durationMs > MAX_TIMEOUT_MS) {
        return interaction.editReply({
          content: '⚠️ Format durasi tidak valid! Gunakan format contoh: `60s`, `10m`, `1h`, `1d` (maksimal 28 hari).',
        });
      }

      const formattedDuration = formatDuration(durationMs);

      try {
        await targetMember.timeout(durationMs, `${actionReason} (Oleh: ${interaction.user.tag})`);

        await targetMember.send({
          embeds: [
            BotEmbed.error(
              'Anda Diberikan Timeout',
              `Anda telah di-timeout di server **${interaction.guild.name}**.\n**Durasi:** ${formattedDuration}\n**Alasan:** ${actionReason}`
            ),
          ],
        }).catch(() => {});

        await interaction.channel.send({
          content: `🔇 **MODERASI:** ${targetMember} telah di-timeout selama **${formattedDuration}** oleh ${interaction.user}.`,
        });

        await finalizeReport(
          `Timeout (${formattedDuration})`,
          `Terlapor <@${targetUserId}> telah dikenakan timeout selama ${formattedDuration}.`
        );

        return interaction.editReply({
          content: `✅ Berhasil menerapkan timeout **${formattedDuration}** kepada ${targetMember}.`,
        });
      } catch (err) {
        return interaction.editReply({
          content: `❌ Gagal menerapkan timeout: ${err.message}`,
        });
      }
    }

    // 4. Aksi Kick
    if (action === 'report_action_kick') {
      if (!targetMember.kickable) {
        return interaction.editReply({
          content: '⛔ Bot tidak memiliki izin hierarki role untuk me-kick member ini!',
        });
      }

      try {
        await targetMember.send({
          embeds: [
            BotEmbed.error(
              'Dikeluarkan dari Server',
              `Anda telah di-kick dari **${interaction.guild.name}**.\n**Alasan:** ${actionReason}`
            ),
          ],
        }).catch(() => {});

        await targetMember.kick(`${actionReason} (Oleh: ${interaction.user.tag})`);

        await interaction.channel.send({
          content: `👢 **MODERASI:** **${targetMember.user.tag}** telah di-kick dari server oleh ${interaction.user}.`,
        });

        await finalizeReport(
          'Kick dari Server',
          `Terlapor <@${targetUserId}> telah dikeluarkan (Kick) dari server.`
        );

        return interaction.editReply({
          content: `✅ Berhasil mengeluarkan (Kick) **${targetMember.user.tag}** dari server.`,
        });
      } catch (err) {
        return interaction.editReply({
          content: `❌ Gagal melakukan kick: ${err.message}`,
        });
      }
    }

    // 5. Aksi Ban
    if (action === 'report_action_ban') {
      if (!targetMember.bannable) {
        return interaction.editReply({
          content: '⛔ Bot tidak memiliki izin hierarki role untuk mem-ban member ini!',
        });
      }

      const rawDays = interaction.fields.getTextInputValue('delete_days')?.trim() || '1';
      let deleteMessageSeconds = (parseInt(rawDays, 10) || 0) * 86400;
      if (deleteMessageSeconds < 0) deleteMessageSeconds = 0;
      if (deleteMessageSeconds > 7 * 86400) deleteMessageSeconds = 7 * 86400;

      try {
        await targetMember.send({
          embeds: [
            BotEmbed.error(
              'Diblokir Permanen dari Server',
              `Anda telah di-ban dari **${interaction.guild.name}**.\n**Alasan:** ${actionReason}`
            ),
          ],
        }).catch(() => {});

        await targetMember.ban({
          deleteMessageSeconds,
          reason: `${actionReason} (Oleh: ${interaction.user.tag})`,
        });

        await interaction.channel.send({
          content: `🔨 **MODERASI:** **${targetMember.user.tag}** telah di-ban secara permanen oleh ${interaction.user}.`,
        });

        await finalizeReport(
          'Ban Permanen Server',
          `Terlapor <@${targetUserId}> telah diblokir permanen (Ban) dari server.`
        );

        return interaction.editReply({
          content: `✅ Berhasil mem-ban **${targetMember.user.tag}** dari server.`,
        });
      } catch (err) {
        return interaction.editReply({
          content: `❌ Gagal mem-ban target: ${err.message}`,
        });
      }
    }
  },
};
