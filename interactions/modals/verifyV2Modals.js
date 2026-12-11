const { MessageFlags, EmbedBuilder } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const VerifyIntelligence = require('../../utils/verifyIntelligence.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: ['v_manual_intake_modal', 'v_manual_reject_modal'],

  async execute(interaction) {
    const rawId = interaction.customId || '';
    const parts = rawId.split('|');
    const modalType = parts[0];
    const targetUserId = parts[1];
    const messageId = parts[2];

    const config = getServerConfig(interaction.guildId);

    // ========================================================
    // 1. Pengajuan Formulir Pendaftaran Member (v_manual_intake_modal)
    // ========================================================
    if (modalType === 'v_manual_intake_modal') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const name = interaction.fields.getTextInputValue('intake_name');
      const age = interaction.fields.getTextInputValue('intake_age');
      const reason = interaction.fields.getTextInputValue('intake_reason');

      const trustData = VerifyIntelligence.calculateTrustScore(interaction.member);

      const targetChannelId =
        config.verifyManualChannel ||
        config.logVerifyChannel ||
        config.logModChannel ||
        config.logChannel;

      if (!targetChannelId) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Saluran Antrean Belum Diatur',
              'Admin server belum menentukan saluran antrean review verifikasi manual. Harap hubungi Admin!'
            ),
          ],
        });
      }

      const queueChannel = interaction.guild.channels.cache.get(targetChannelId);
      if (!queueChannel) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Saluran Tidak Ditemukan', 'Saluran antrean review tidak dapat diakses bot.')],
        });
      }

      const reviewCard = VerifyIntelligence.buildManualReviewCard(
        interaction.guild,
        interaction.member,
        { name, age, reason },
        trustData
      );

      try {
        await queueChannel.send({
          content: `📬 **Permohonan Verifikasi Baru** dari ${interaction.user}`,
          embeds: [reviewCard.embed],
          components: reviewCard.components,
        });

        return interaction.editReply({
          embeds: [
            BotEmbed.card(
              {
                title: '📋 Formulir Pendaftaran Terkirim',
                description:
                  `Terima kasih **${name}**, formulir pendaftaran verifikasi Anda telah berhasil dikirimkan ke tim Staf/Moderator **${interaction.guild.name}**.\n\n` +
                  `• **Status:** \`Menunggu Peninjauan Staf\` ⏳\n` +
                  `• Anda akan menerima pemberitahuan via Direct Message (DM) segera setelah staf meninjau permohonan Anda.`,
                color: '#38BDF8',
              },
              interaction.guild
            ),
          ],
        });
      } catch (err) {
        console.error('[MANUAL INTAKE SUBMIT ERROR]', err);
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Mengirim', 'Terjadi kesalahan teknis saat mengirim data ke antrean staf.')],
        });
      }
    }

    // ========================================================
    // 2. Submit Penolakan Pendaftaran oleh Staf (v_manual_reject_modal)
    // ========================================================
    if (modalType === 'v_manual_reject_modal') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const rejectReason = interaction.fields.getTextInputValue('reject_reason');

      try {
        const targetMember = await interaction.guild.members.fetch(targetUserId).catch(() => null);

        // Kirim DM Penolakan ke Member
        if (targetMember) {
          const dmRejectEmbed = BotEmbed.card(
            {
              title: `Pendaftaran Belum Disetujui • ${interaction.guild.name}`,
              description:
                `Halo, permohonan pendaftaran verifikasi Anda di **${interaction.guild.name}** belum dapat disetujui oleh staf.\n\n` +
                `**Alasan Penolakan:**\n\`\`\`${rejectReason}\`\`\`\n` +
                `Jika Anda merasa ini adalah kekeliruan, silakan hubungi tim bantuan server.`,
              color: '#EF4444',
            },
            interaction.guild
          );
          await targetMember.send({ embeds: [dmRejectEmbed] }).catch(() => {});
        }

        // Perbarui pesan kartu review di saluran staf
        if (messageId) {
          const channel = interaction.channel;
          const msg = await channel.messages.fetch(messageId).catch(() => null);
          if (msg && msg.embeds.length > 0) {
            const oldEmbed = EmbedBuilder.from(msg.embeds[0])
              .setColor('#EF4444')
              .setTitle('❌ Pendaftaran Ditolak (Rejected)')
              .addFields(
                { name: 'Ditolak Oleh', value: `${interaction.user} (\`${interaction.user.tag}\`)`, inline: true },
                { name: 'Alasan Penolakan', value: `\`${rejectReason}\``, inline: false }
              );

            await msg.edit({
              embeds: [oldEmbed],
              components: [], // Hapus tombol aksi
            }).catch(() => {});
          }
        }

        return interaction.editReply({
          content: `✅ Pendaftaran untuk <@${targetUserId}> berhasil ditolak dan pemberitahuan telah dikirimkan.`,
        });
      } catch (err) {
        console.error('[REJECT SUBMIT ERROR]', err);
        return interaction.editReply({
          content: '❌ Terjadi kesalahan saat memproses penolakan pendaftaran.',
        });
      }
    }
  },
};
