const { MessageFlags, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const judgeManager = require('../../utils/judgeManager.js');

module.exports = {
  customId: 'judge_court_timeout_modal',

  async execute(interaction) {
    try {
      const parts = interaction.customId.split('|');
      const sessionId = parts[1];
      const targetId = parts[2];

      const isModerator = interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
                          interaction.member.permissions.has(PermissionFlagsBits.Administrator);

      if (!isModerator) {
        return interaction.reply({
          content: '❌ Anda tidak memiliki izin moderasi untuk mengeksekusi timeout.',
          flags: MessageFlags.Ephemeral
        });
      }

      const durationRaw = interaction.fields.getTextInputValue('timeout_duration')?.trim().toLowerCase() || '1h';
      const reason = interaction.fields.getTextInputValue('timeout_reason')?.trim() || 'Vonis bersalah putusan pengadilan komunitas';

      // Parsing durasi
      const units = {
        m: 60 * 1000,
        h: 60 * 60 * 1000,
        d: 24 * 60 * 60 * 1000,
        w: 7 * 24 * 60 * 60 * 1000
      };

      const match = durationRaw.match(/^(\d+)\s*([mhdw])$/);
      let durationMs = 60 * 60 * 1000; // default 1 jam
      let durationText = '1 Jam';

      if (match) {
        const val = parseInt(match[1], 10);
        const unit = match[2];
        durationMs = val * units[unit];
        const unitLabels = { m: 'Menit', h: 'Jam', d: 'Hari', w: 'Minggu' };
        durationText = `${val} ${unitLabels[unit]}`;
      }

      // Batasi maksimal 28 hari (batas Discord)
      const maxMs = 28 * 24 * 60 * 60 * 1000;
      if (durationMs > maxMs) durationMs = maxMs;

      const targetMember = interaction.guild.members.cache.get(targetId) ||
                           await interaction.guild.members.fetch(targetId).catch(() => null);

      if (!targetMember) {
        return interaction.reply({
          content: '❌ Member terdakwa tidak ditemukan di server ini.',
          flags: MessageFlags.Ephemeral
        });
      }

      if (!targetMember.moderatable) {
        return interaction.reply({
          content: '❌ Bot tidak memiliki izin hierarki role untuk memberikan timeout kepada member ini.',
          flags: MessageFlags.Ephemeral
        });
      }

      await targetMember.timeout(durationMs, `[Vonis Sidang ${sessionId}] ${reason}`);

      // Catat ke tindakan eksekutif sesi
      const session = judgeManager.getSession(sessionId);
      if (session) {
        const executiveActions = session.executiveActions || [];
        executiveActions.push(`🔇 Timeout ${durationText} oleh <@${interaction.user.id}>`);
        judgeManager.updateSession(sessionId, { executiveActions });
      }

      // Pengumuman publik eksekusi timeout
      if (interaction.channel) {
        const timeoutEmbed = new EmbedBuilder()
          .setColor('#ED4245')
          .setTitle('🔇 EKSEKUSI HUKUMAN TIMEOUT (PUTUSAN SIDANG)')
          .setDescription(
            `Hakim / Eksekutor <@${interaction.user.id}> telah mengeksekusi sanksi isolasi (timeout) terhadap terpidana <@${targetId}>.\n\n` +
            `⏱️ **Durasi Isolasi:** **${durationText}**\n` +
            `⚖️ **Berdasarkan:** Vonis Pengadilan Terbuka (Perkara \`${sessionId}\`)\n` +
            `📝 **Alasan:** ${reason}`
          )
          .setFooter({ text: 'Mahkamah Keadilan Server • Putusan Berkekuatan Hukum Tetap' })
          .setTimestamp();

        await interaction.channel.send({ embeds: [timeoutEmbed] }).catch(() => {});
      }

      return interaction.reply({
        content: `✅ Hukuman timeout selama **${durationText}** berhasil diterapkan kepada <@${targetId}>!`,
        flags: MessageFlags.Ephemeral
      });

    } catch (error) {
      console.error('[JUDGE TIMEOUT MODAL ERROR]', error);
      if (!interaction.replied && !interaction.deferred) {
        return interaction.reply({
          content: '❌ Terjadi kesalahan saat mengeksekusi timeout: ' + error.message,
          flags: MessageFlags.Ephemeral
        }).catch(() => {});
      }
    }
  }
};
