const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const {
  getUserData,
  getUserRank,
  getLevelProgress,
  getRankTier,
  getLeaderboard,
  buildLeaderboardPayload,
  addXp,
  setXp,
  setLevel,
  resetUser,
} = require('../../utils/levelManager.js');
const { generateRankCard } = require('../../utils/rankCard.js');
const { getServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('level')
    .setDescription('Sistem Leveling, Kartu Peringkat (Rank Card), Leaderboard, & Kelola XP')
    .addSubcommand((sub) =>
      sub
        .setName('menu')
        .setDescription('Buka Pusat Navigasi Sistem Leveling & XP Server (Mode Member & Admin)')
        .addStringOption((opt) =>
          opt
            .setName('tampilan')
            .setDescription('Pilih mode tampilan panel (Otomatis menyesuaikan izin Anda)')
            .setRequired(false)
            .addChoices(
              { name: '👥 Mode Member', value: 'member' },
              { name: '👑 Mode Admin', value: 'admin' }
            )
        )
    )
    // 1. RANK
    .addSubcommand((sub) =>
      sub
        .setName('rank')
        .setDescription('Lihat kartu peringkat profil, progres level, dan total XP Anda atau member lain')
        .addUserOption((opt) => opt.setName('user').setDescription('Pilih member yang ingin dilihat peringkatnya (default: diri sendiri)').setRequired(false))
    )
    // 2. LEADERBOARD
    .addSubcommand((sub) =>
      sub
        .setName('leaderboard')
        .setDescription('Tampilkan papan peringkat (leaderboard) keaktifan level server')
        .addIntegerOption((opt) => opt.setName('halaman').setDescription('Nomor halaman papan peringkat (default: 1)').setMinValue(1).setRequired(false))
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // ==========================================
    // 0. SUBCOMMAND: MENU (NAVIGASI TERPADU)
    // ==========================================
    if (subcommand === 'menu') {
      const tampilan = interaction.options.getString('tampilan') || 'auto';
      const { buildLevelNavigation } = require('../../utils/featureNavigation.js');
      const nav = buildLevelNavigation(interaction.guild, interaction.member, tampilan);
      return interaction.reply({
        embeds: [nav.embed],
        components: nav.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 1. RANK
    // ==========================================
    if (subcommand === 'rank') {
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

      try {
        const avatarUrl = targetUser.displayAvatarURL({ extension: 'png', size: 512, forceStatic: true });
        const cardAttachment = await generateRankCard({
          username: targetUser.username,
          displayName: targetMember?.displayName || targetUser.displayName || targetUser.username,
          avatarUrl,
          level: progress.level,
          rank,
          currentXp: progress.currentXp,
          requiredXp: progress.requiredXp,
          percentage: progress.percentage,
          status: targetMember?.presence?.status || 'offline',
          accentColor: targetMember?.displayHexColor !== '#000000' ? targetMember?.displayHexColor : null,
          customBannerUrl: userData.bannerUrl || null,
        });

        return interaction.editReply({ files: [cardAttachment] });
      } catch (err) {
        console.error('[RANK CARD CANVAS ERROR]', err);

        try {
          const { messageRenderer } = require('../../utils/messages/messageRenderer.js');
          const rendered = await messageRenderer.render(interaction.guildId, 'LEVEL_RANK_CARD', {
            guild,
            user: targetUser,
            targetMember,
            level: progress.level,
            xp: Number(progress.totalXp).toLocaleString('id-ID'),
            currentXp: Number(progress.currentXp).toLocaleString('id-ID'),
            requiredXp: Number(progress.requiredXp).toLocaleString('id-ID'),
            percentage: progress.percentage,
            rank,
            tierName: tier.name,
            tierEmoji: tier.emoji,
          });

          if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
            return interaction.editReply(rendered);
          }
        } catch (_) {}

        const embed = new EmbedBuilder()
          .setColor(targetMember?.displayHexColor || config.colors.primary || '#5865F2')
          .setAuthor({
            name: `Kartu Peringkat • ${targetUser.tag}`,
            iconURL: targetUser.displayAvatarURL({ dynamic: true }),
          })
          .setTitle(`${tier.emoji} Level ${progress.level} (${tier.name})`)
          .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 256 }))
          .addFields(
            { name: '🏆 Peringkat Server', value: `\`#${rank}\``, inline: true },
            { name: '⭐ Level Saat Ini', value: `\`Level ${progress.level}\``, inline: true },
            { name: '🔥 Total XP', value: `\`${Number(progress.totalXp).toLocaleString('id-ID')} XP\``, inline: true },
            {
              name: `📊 Progres Menuju Level ${progress.level + 1} (${progress.percentage}%)`,
              value: `\`${Number(progress.currentXp).toLocaleString('id-ID')} / ${Number(progress.requiredXp).toLocaleString('id-ID')} XP\`\n${'🟩'.repeat(Math.floor(progress.percentage / 10))}${'⬛'.repeat(10 - Math.floor(progress.percentage / 10))}`,
              inline: false,
            }
          )
          .setFooter({ text: 'Sistem Leveling Server', iconURL: guild.iconURL() })
          .setTimestamp();

        return interaction.editReply({ embeds: [embed] });
      }
    }

    // ==========================================
    // 2. LEADERBOARD
    // ==========================================
    if (subcommand === 'leaderboard') {
      await interaction.deferReply();
      const targetPage = interaction.options.getInteger('halaman') || 1;
      const { renderLeaderboardPayload } = require('../../utils/levelManager.js');
      const payload = typeof renderLeaderboardPayload === 'function'
        ? await renderLeaderboardPayload(interaction.guild, targetPage, interaction.user.id)
        : buildLeaderboardPayload(interaction.guild, targetPage, interaction.user.id);
      return interaction.editReply(payload);
    }
  },
};
