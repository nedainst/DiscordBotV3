const { MessageFlags } = require('discord.js');
const judgeManager = require('../../utils/judgeManager.js');

module.exports = {
  customId: 'judge_opinion_modal',

  async execute(interaction) {
    try {
      const parts = interaction.customId.split('|');
      const sessionId = parts[1];
      const targetId = parts[2];

      const session = judgeManager.getSession(sessionId);
      if (!session) {
        return interaction.reply({
          content: '❌ Sesi sidang tidak ditemukan atau telah kedaluwarsa.',
          flags: MessageFlags.Ephemeral
        });
      }

      if (session.closed) {
        return interaction.reply({
          content: '⚖️ Sidang ini telah ditutup. Pertimbangan juri sudah difinalisasi.',
          flags: MessageFlags.Ephemeral
        });
      }

      const hasVotedGuilty = session.guilty.has(interaction.user.id);
      const hasVotedInnocent = session.innocent.has(interaction.user.id);

      if (!hasVotedGuilty && !hasVotedInnocent) {
        return interaction.reply({
          content: '⚠️ Anda harus memberikan suara voting (Bersalah / Tidak Bersalah) terlebih dahulu sebelum melampirkan opini pertimbangan.',
          flags: MessageFlags.Ephemeral
        });
      }

      const opinion = interaction.fields.getTextInputValue('jury_opinion_text')?.trim();
      if (!opinion) {
        return interaction.reply({
          content: '❌ Teks opini pertimbangan tidak boleh kosong.',
          flags: MessageFlags.Ephemeral
        });
      }

      const juryOpinions = session.juryOpinions || {};
      juryOpinions[interaction.user.id] = {
        vote: hasVotedGuilty ? 'guilty' : 'innocent',
        opinion: opinion,
        timestamp: Date.now()
      };

      const updatedSession = judgeManager.updateSession(sessionId, { juryOpinions });

      // Update embed sidang
      let targetMessage = interaction.message;
      if (!targetMessage && session.channelId && session.messageId) {
        const channel = interaction.guild.channels.cache.get(session.channelId) ||
                        await interaction.guild.channels.fetch(session.channelId).catch(() => null);
        if (channel) {
          targetMessage = await channel.messages.fetch(session.messageId).catch(() => null);
        }
      }

      const targetUser = interaction.client.users.cache.get(targetId) ||
                         await interaction.client.users.fetch(targetId).catch(() => null);
      const judgeUser = interaction.client.users.cache.get(session.judgeId) ||
                        await interaction.client.users.fetch(session.judgeId).catch(() => null);

      const updatedEmbed = judgeManager.buildJudgeEmbed(updatedSession, interaction.guild, targetUser, judgeUser);

      if (targetMessage) {
        await targetMessage.edit({ embeds: [updatedEmbed] }).catch(() => {});
      }

      return interaction.reply({
        content: '✅ Argumen pertimbangan suara Anda berhasil dicantumkan ke daftar musyawarah dewan juri!',
        flags: MessageFlags.Ephemeral
      });

    } catch (error) {
      console.error('[JUDGE JURY OPINION MODAL ERROR]', error);
      if (!interaction.replied && !interaction.deferred) {
        return interaction.reply({
          content: '❌ Terjadi kesalahan saat mencatat opini juri.',
          flags: MessageFlags.Ephemeral
        }).catch(() => {});
      }
    }
  }
};
