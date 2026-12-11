const { MessageFlags, EmbedBuilder } = require('discord.js');
const judgeManager = require('../../utils/judgeManager.js');

module.exports = {
  customId: 'judge_witness_modal',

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
          content: '⚖️ Sidang ini telah ditutup. Kesaksian baru tidak lagi diterima.',
          flags: MessageFlags.Ephemeral
        });
      }

      if (interaction.user.id === targetId) {
        return interaction.reply({
          content: '❌ Terdakwa tidak dapat bersaksi sebagai saksi (gunakan tombol Pledoi).',
          flags: MessageFlags.Ephemeral
        });
      }

      const rawStance = interaction.fields.getTextInputValue('witness_stance')?.trim().toLowerCase() || '';
      const testimony = interaction.fields.getTextInputValue('witness_testimony')?.trim();

      if (!testimony) {
        return interaction.reply({
          content: '❌ Keterangan kesaksian tidak boleh kosong.',
          flags: MessageFlags.Ephemeral
        });
      }

      const isIncriminate = rawStance.includes('berat') || rawStance.includes('bersalah') || rawStance.includes('tuduh');
      const stance = isIncriminate ? 'memberatkan' : 'meringankan';

      const witnesses = session.witnesses || [];
      // Cek apakah user sudah pernah bersaksi
      const existingIndex = witnesses.findIndex(w => w.userId === interaction.user.id);
      if (existingIndex !== -1) {
        witnesses[existingIndex] = {
          userId: interaction.user.id,
          stance,
          testimony,
          timestamp: Date.now()
        };
      } else {
        witnesses.push({
          userId: interaction.user.id,
          stance,
          testimony,
          timestamp: Date.now()
        });
      }

      const updatedSession = judgeManager.updateSession(sessionId, { witnesses });

      // Perbarui embed sidang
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

      // Pengumuman kesaksian di channel
      if (interaction.channel) {
        const stanceBadge = stance === 'memberatkan' ? '🟥 Memberatkan Terdakwa' : '🟦 Meringankan Terdakwa';
        const witnessEmbed = new EmbedBuilder()
          .setColor(stance === 'memberatkan' ? '#ED4245' : '#5865F2')
          .setTitle('🗣️ KESAKSIAN RESMI DI MUKA PERSIDANGAN')
          .setDescription(
            `Saksi <@${interaction.user.id}> telah disumpah dan memberikan kesaksian (**${stanceBadge}**):\n\n` +
            `>>> *"${testimony}"*`
          )
          .setFooter({ text: 'Kesaksian dicatat ke dalam berkas perkara nomor: ' + sessionId })
          .setTimestamp();

        await interaction.channel.send({ embeds: [witnessEmbed] }).catch(() => {});
      }

      return interaction.reply({
        content: `✅ Kesaksian Anda (${stance === 'memberatkan' ? 'Memberatkan' : 'Meringankan'}) berhasil dicatat ke berkas perkara!`,
        flags: MessageFlags.Ephemeral
      });

    } catch (error) {
      console.error('[JUDGE WITNESS MODAL ERROR]', error);
      if (!interaction.replied && !interaction.deferred) {
        return interaction.reply({
          content: '❌ Terjadi kesalahan saat memproses kesaksian.',
          flags: MessageFlags.Ephemeral
        }).catch(() => {});
      }
    }
  }
};
