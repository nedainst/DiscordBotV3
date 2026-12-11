const { MessageFlags, EmbedBuilder } = require('discord.js');
const judgeManager = require('../../utils/judgeManager.js');

module.exports = {
  customId: 'judge_defense_modal',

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
          content: '⚖️ Sidang ini telah ditutup. Putusan sudah bersifat final.',
          flags: MessageFlags.Ephemeral
        });
      }

      const isTarget = interaction.user.id === targetId;
      const isLawyer = session.lawyerId && interaction.user.id === session.lawyerId;

      if (!isTarget && !isLawyer) {
        return interaction.reply({
          content: `❌ Hak penyampaian pledoi khusus untuk Terdakwa (<@${targetId}>)${session.lawyerId ? ` atau Penasihat Hukum (<@${session.lawyerId}>)` : ''}!`,
          flags: MessageFlags.Ephemeral
        });
      }

      const defenseText = interaction.fields.getTextInputValue('defense_text')?.trim();
      const counterEvidence = interaction.fields.getTextInputValue('counter_evidence')?.trim() || null;

      if (!defenseText) {
        return interaction.reply({
          content: '❌ Teks nota pembelaan tidak boleh kosong.',
          flags: MessageFlags.Ephemeral
        });
      }

      const updatedSession = judgeManager.updateSession(sessionId, {
        defense: defenseText,
        counterEvidence: counterEvidence,
        defenseTime: Date.now()
      });

      // Cari pesan sidang asli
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
        await targetMessage.edit({ embeds: [updatedEmbed] }).catch(err => {
          console.error('[JUDGE DEFENSE EDIT ERROR]', err);
        });
      }

      // Pengumuman pembacaan pledoi di channel
      if (interaction.channel) {
        const speakerRole = isLawyer ? `Pengacara Pembela (<@${interaction.user.id}>)` : `Terdakwa (<@${targetId}>)`;
        const announceEmbed = new EmbedBuilder()
          .setColor('#5865F2')
          .setTitle('📢 NOTA PEMBELAAN (PLEDOI) RESMI DIBACAKAN')
          .setDescription(
            `Pihak ${speakerRole} telah membacakan nota pembelaan resmi di hadapan dewan juri:\n\n` +
            `>>> *"${defenseText}"*` +
            (counterEvidence ? `\n\n🔗 **Bukti Tandingan:** [Klik Tautan Bukti](${counterEvidence})` : '')
          )
          .setFooter({ text: 'Dewan juri dipersilakan mempertimbangkan pembelaan ini dalam menentukan suara!' })
          .setTimestamp();

        await interaction.channel.send({ embeds: [announceEmbed] }).catch(() => {});
      }

      return interaction.reply({
        content: '✅ Nota pembelaan resmi telah dibacakan dan dimasukkan ke dalam berkas persidangan!',
        flags: MessageFlags.Ephemeral
      });

    } catch (error) {
      console.error('[JUDGE DEFENSE MODAL ERROR]', error);
      if (!interaction.replied && !interaction.deferred) {
        return interaction.reply({
          content: '❌ Terjadi kesalahan saat memproses nota pembelaan.',
          flags: MessageFlags.Ephemeral
        }).catch(() => {});
      }
    }
  }
};
