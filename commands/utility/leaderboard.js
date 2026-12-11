const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const {
  getLeaderboard,
  getUserData,
  getUserRank,
  getLevelProgress,
  getRankTier,
} = require('../../utils/levelManager.js');
const config = require('../../config.json');

function buildLeaderboardPayload(guild, targetPage, callerUserId) {
  const { entries, currentPage, totalPages, totalMembers } = getLeaderboard(guild.id, targetPage, 10);
  const callerData = getUserData(guild.id, callerUserId);
  const callerProg = getLevelProgress(callerData.xp || 0);
  const callerRank = getUserRank(guild.id, callerUserId);

  const medals = ['🥇', '🥈', '🥉'];

  let desc = '';
  if (entries.length === 0) {
    desc = '*(Belum ada data member yang aktif mengumpulkan XP di server ini)*\n\nMulai kirim pesan dan aktif di voice channel untuk meraih peringkat teratas!';
  } else {
    desc = entries
      .map((e) => {
        const medal = medals[e.position - 1] || `\`#${e.position}\``;
        const tier = getRankTier(e.level);
        const xpFormatted = Number(e.xp || 0).toLocaleString('id-ID');
        const msgs = Number(e.messages || 0).toLocaleString('id-ID');

        return (
          `${medal} <@${e.userId}>\n` +
          `> ${tier.emoji} **Level ${e.level}** (${tier.name}) • \`${xpFormatted} XP\` • 💬 \`${msgs} pesan\``
        );
      })
      .join('\n\n');
  }

  const embed = new EmbedBuilder()
    .setColor(config.colors.primary || '#5865F2')
    .setAuthor({
      name: `🏆 Papan Peringkat (Leaderboard) • ${guild.name}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(`Peringkat Level & Keaktifan Server (Halaman ${currentPage}/${totalPages})`)
    .setDescription(desc)
    .addFields({
      name: '👤 Peringkat Anda',
      value: `Posisi: **#${callerRank.rank}** dari ${totalMembers} member • **Level ${callerProg.level}** (\`${Number(callerProg.totalXp).toLocaleString('id-ID')} XP\`)`,
      inline: false,
    })
    .setFooter({
      text: `Total ${totalMembers} Anggota Terdata • Halaman ${currentPage} dari ${totalPages}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`btn_lb_prev|${currentPage - 1}`)
      .setLabel('Sebelumnya')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('◀️')
      .setDisabled(currentPage <= 1),
    new ButtonBuilder()
      .setCustomId(`btn_lb_refresh|${currentPage}`)
      .setLabel('Segarkan')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🔄'),
    new ButtonBuilder()
      .setCustomId(`btn_lb_next|${currentPage + 1}`)
      .setLabel('Selanjutnya')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('▶️')
      .setDisabled(currentPage >= totalPages)
  );

  return {
    embeds: [embed],
    components: [row],
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Lihat daftar peringkat member teratas dengan level dan total XP tertinggi')
    .addIntegerOption((opt) =>
      opt
        .setName('halaman')
        .setDescription('Nomor halaman papan peringkat yang ingin dilihat (default: 1)')
        .setMinValue(1)
        .setRequired(false)
    ),

  async execute(interaction) {
    const page = interaction.options.getInteger('halaman') || 1;
    const payload = buildLeaderboardPayload(interaction.guild, page, interaction.user.id);
    await interaction.reply(payload);
  },

  buildLeaderboardPayload,
};
