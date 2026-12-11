/**
 * CSAT Feedback Modal Handler
 * Menyimpan ulasan dan rating kepuasan (CSAT) ke database dan mencatatnya ke log server.
 */

const { MessageFlags, EmbedBuilder } = require('discord.js');
const { prisma } = require('../../utils/db/prismaClient.js');
const { getTicket, updateTicket } = require('../../utils/ticketManager.js');
const { getServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  customId: 'modal_csat_feedback',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const rating = parseInt(parts[1], 10) || 5;
    const feedback = interaction.fields.getTextInputValue('csat_feedback_text')?.trim() || 'Tanpa ulasan tertulis';

    const ticket = getTicket(interaction.channelId);

    const { submitCsatRating } = require('../../utils/ticketManager.js');
    await submitCsatRating(interaction.channelId, interaction.user, rating, feedback);

    const starString = '⭐'.repeat(rating) + '☆'.repeat(5 - rating);

    // 3. Kirim notifikasi log evaluasi ke logChannel jika disetel
    const serverConfig = getServerConfig(interaction.guildId);
    const logChannelId = serverConfig?.logChannel || serverConfig?.logVerifyChannel;
    if (logChannelId) {
      const logChan = interaction.guild.channels.cache.get(logChannelId);
      if (logChan) {
        const logEmbed = new EmbedBuilder()
          .setColor(rating >= 4 ? config.colors.success : rating === 3 ? config.colors.warning : config.colors.danger)
          .setTitle(`⭐ Evaluasi Kepuasan Layanan (CSAT) • Tiket #${ticket?.ticketNumber || 'N/A'}`)
          .setDescription(`Seorang anggota telah memberikan penilaian kepuasan terhadap penanganan tiket bantuan.`)
          .addFields(
            { name: '👤 Penilai', value: `${interaction.user} (\`${interaction.user.tag}\`)`, inline: true },
            { name: '🌟 Penilaian Bintang', value: `**${rating}/5** (${starString})`, inline: true },
            { name: '🎫 Saluran Tiket', value: `#${interaction.channel.name}`, inline: true },
            { name: '💬 Kritik & Masukan', value: `"${feedback}"`, inline: false }
          )
          .setFooter({ text: 'Sistem Evaluasi Layanan Bot Discord' })
          .setTimestamp();

        await logChan.send({ embeds: [logEmbed] }).catch(() => {});
      }
    }

    const replyEmbed = BotEmbed.success(
      'Terima Kasih Atas Ulasan Anda!',
      `Penilaian **${rating}/5** (${starString}) dan masukan Anda telah berhasil dicatat.\n` +
      `Evaluasi ini sangat berharga untuk terus meningkatkan mutu dan keramahan pelayanan staf kami.`
    );

    return interaction.reply({
      embeds: [replyEmbed],
      flags: MessageFlags.Ephemeral
    });
  }
};
