const { MessageFlags, EmbedBuilder } = require('discord.js');
const { getSuggestion, getVotersBreakdown, buildProgressBar } = require('../../utils/suggestionManager.js');

module.exports = {
  customId: 'btn_sug_voters',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const sugId = parts[1];

    const sug = getSuggestion(sugId);
    if (!sug) {
      return interaction.reply({
        content: '⚠️ Data saran ini tidak ditemukan atau sudah dihapus.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const breakdown = getVotersBreakdown(sugId);
    if (!breakdown || breakdown.total === 0) {
      return interaction.reply({
        content: `ℹ️ **Belum ada suara masuk** untuk Ide #${sug.id} ("${sug.title}"). Jadilah anggota pertama yang memberikan dukungan!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const formatVoterList = (ids) => {
      if (!ids || ids.length === 0) return '*Tidak ada*';
      const maxShow = 20;
      const list = ids.slice(0, maxShow).map((id) => `<@${id}>`).join(', ');
      if (ids.length > maxShow) {
        return `${list} *...dan ${ids.length - maxShow} anggota lainnya*`;
      }
      return list;
    };

    const upList = formatVoterList(breakdown.upvotes);
    const downList = formatVoterList(breakdown.downvotes);
    const progressBar = buildProgressBar(breakdown.upvotes.length, breakdown.downvotes.length);

    const embed = new EmbedBuilder()
      .setColor('#38BDF8')
      .setTitle(`👥 Rincian Pemilih: Ide #${sug.id}`)
      .setDescription(`**${sug.title}**\n\n📊 **Dukungan:** ${progressBar}\n⚡ **Skor Bersih:** \`${breakdown.score >= 0 ? '+' : ''}${breakdown.score}\` point`)
      .addFields(
        {
          name: `👍 Setuju (${breakdown.upvotes.length} suara • ${breakdown.upPercent}%)`,
          value: upList,
          inline: false,
        },
        {
          name: `👎 Menolak (${breakdown.downvotes.length} suara • ${breakdown.downPercent}%)`,
          value: downList,
          inline: false,
        }
      )
      .setFooter({ text: 'Silhouette Transparency • Informasi suara ditampilkan secara transparan' })
      .setTimestamp();

    return interaction.reply({
      embeds: [embed],
      flags: MessageFlags.Ephemeral,
    });
  },
};
