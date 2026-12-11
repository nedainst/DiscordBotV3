const { SlashCommandBuilder, MessageFlags, EmbedBuilder } = require('discord.js');
const {
  getUserData,
  getUserRank,
  getLevelProgress,
  getRankTier,
} = require('../../utils/levelManager.js');
const { generateRankCard } = require('../../utils/rankCard.js');
const { getServerConfig } = require('../../config/database.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('rank')
    .setDescription('Lihat kartu peringkat profil, progres level, dan total XP Anda atau member lain')
    .addUserOption((opt) =>
      opt
        .setName('user')
        .setDescription('Pilih member yang ingin dilihat peringkatnya (default: diri sendiri)')
        .setRequired(false)
    ),

  async execute(interaction) {
    await interaction.deferReply();

    const targetUser = interaction.options.getUser('user') || interaction.user;
    const guild = interaction.guild;
    const targetMember = guild.members.cache.get(targetUser.id) || (await guild.members.fetch(targetUser.id).catch(() => null));

    if (targetUser.bot) {
      return interaction.editReply({
        content: '🤖 Bot Discord tidak memiliki sistem level atau perolehan XP.',
      });
    }

    const serverConfig = getServerConfig(interaction.guildId);
    const userData = getUserData(interaction.guildId, targetUser.id);
    const progress = getLevelProgress(userData.xp || 0);
    const { rank } = getUserRank(interaction.guildId, targetUser.id);
    const tier = getRankTier(progress.level);

    // 1. Coba Generate Canvas Rank Card Ultra Modern
    try {
      const avatarUrl = targetUser.displayAvatarURL({
        extension: 'png',
        size: 512,
        forceStatic: true,
      });

      const cardAttachment = await generateRankCard({
        username: targetUser.username,
        displayName: targetMember?.displayName || targetUser.displayName || targetUser.username,
        avatarUrl,
        rank,
        level: progress.level,
        totalXp: progress.totalXp,
        currentLevelXp: progress.currentLevelXp,
        nextLevelXp: progress.nextLevelXp,
        progressPercent: progress.progressPercent,
        messages: userData.messages || 0,
        voiceSeconds: userData.voiceSeconds || 0,
        serverName: guild.name,
      });

      if (cardAttachment) {
        return interaction.editReply({
          files: [cardAttachment],
        });
      }
    } catch (err) {
      console.warn('[RANK CARD GENERATION ERROR]', err.message);
    }

    // 2. Fallback Rich Embed Keren Jika Canvas Tidak Tersedia
    const progressBarLength = 14;
    const filledBlocks = Math.round((progress.progressPercent / 100) * progressBarLength);
    const emptyBlocks = progressBarLength - filledBlocks;
    const progressBar = '▰'.repeat(filledBlocks) + '▱'.repeat(emptyBlocks);

    const embed = new EmbedBuilder()
      .setColor(tier.color || config.colors.primary)
      .setAuthor({
        name: `Kartu Peringkat • ${targetMember?.displayName || targetUser.username}`,
        iconURL: targetUser.displayAvatarURL({ dynamic: true }),
      })
      .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 256 }))
      .addFields(
        {
          name: '🏆 Peringkat & Level',
          value:
            `• **Posisi Server:** \`#${rank}\`\n` +
            `• **Level Saat Ini:** \`${progress.level}\` (${tier.emoji} *${tier.name}*)\n` +
            `• **Total Akumulasi XP:** \`${Number(progress.totalXp).toLocaleString('id-ID')} XP\``,
          inline: false,
        },
        {
          name: `📈 Progres Menuju Level ${progress.level + 1} (${progress.progressPercent}%)`,
          value:
            `\`${progressBar}\`\n` +
            `**${Number(progress.currentLevelXp).toLocaleString('id-ID')}** / **${Number(progress.nextLevelXp).toLocaleString('id-ID')} XP**`,
          inline: false,
        },
        {
          name: '📊 Riwayat Aktivitas',
          value:
            `• 💬 **Pesan Terkirim:** \`${Number(userData.messages || 0).toLocaleString('id-ID')} pesan\`\n` +
            `• 🎙️ **Waktu Suara:** \`${Math.floor((userData.voiceSeconds || 0) / 60)} menit\``,
          inline: false,
        }
      )
      .setFooter({
        text: `${guild.name} • Status Leveling: ${serverConfig.levelingEnabled ? 'Aktif' : 'Nonaktif'}`,
        iconURL: guild.iconURL({ dynamic: true }) || undefined,
      })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  },
};
