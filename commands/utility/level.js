const {
  SlashCommandBuilder,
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
  getTotalXpForLevel,
  getRankTier,
  buildLeaderboardPayload,
  formatVoiceTime,
} = require('../../utils/levelManager.js');
const { generateRankCard } = require('../../utils/rankCard.js');
const { getServerConfig } = require('../../config/database.js');
const config = require('../../config.json');

function buildProgressBar(percent, length = 12) {
  const safe = Math.max(0, Math.min(100, Number(percent) || 0));
  const filled = Math.round((safe / 100) * length);
  return '🟦'.repeat(filled) + '⬛'.repeat(length - filled);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('level')
    .setDescription('Sistem Leveling, Kartu Peringkat (Rank Card), Leaderboard, & Hadiah Role')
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
        .setDescription('Lihat kartu peringkat profil, progres level, streak, dan total XP')
        .addUserOption((opt) =>
          opt
            .setName('user')
            .setDescription('Pilih member yang ingin dilihat peringkatnya (default: diri sendiri)')
            .setRequired(false)
        )
    )
    // 2. LEADERBOARD
    .addSubcommand((sub) =>
      sub
        .setName('leaderboard')
        .setDescription('Tampilkan papan peringkat (Top XP, Top Chat, & Top Voice)')
        .addIntegerOption((opt) =>
          opt
            .setName('halaman')
            .setDescription('Nomor halaman papan peringkat (default: 1)')
            .setMinValue(1)
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('filter')
            .setDescription('Urutkan peringkat berdasarkan kategori')
            .addChoices(
              { name: '⭐ Top Level & XP', value: 'xp' },
              { name: '💬 Top Chat Teraktif', value: 'messages' },
              { name: '🎙️ Top Voice Terlama', value: 'voice' }
            )
            .setRequired(false)
        )
    )
    // 3. REWARDS
    .addSubcommand((sub) =>
      sub
        .setName('rewards')
        .setDescription('Lihat daftar hadiah role (Role Rewards) & progres membukanya')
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
      const targetMember =
        guild.members.cache.get(targetUser.id) ||
        (await guild.members.fetch(targetUser.id).catch(() => null));

      if (targetUser.bot) {
        return interaction.editReply({
          content: '🤖 Bot Discord tidak memiliki sistem level atau perolehan XP.',
        });
      }

      const serverConfig = getServerConfig(interaction.guildId);
      const userData = getUserData(interaction.guildId, targetUser.id);
      const progress = getLevelProgress(userData.xp || 0);
      const { rank, totalMembers } = getUserRank(interaction.guildId, targetUser.id);
      const tier = getRankTier(progress.level);

      // Coba render Canvas Rank Card jika skia-canvas tersedia di OS host
      try {
        const avatarUrl = targetUser.displayAvatarURL({ extension: 'png', size: 512, forceStatic: true });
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
          return interaction.editReply({ files: [cardAttachment] });
        }
      } catch (err) {
        // Fallback rapi ke Rich Embed Card di bawah
      }

      // Cari next role reward jika ada
      const rewards = serverConfig.levelingRoleRewards || {};
      const nextRewardEntry = Object.entries(rewards)
        .map(([lvl, rId]) => [parseInt(lvl, 10), rId])
        .filter(([lvl]) => !Number.isNaN(lvl) && lvl > progress.level)
        .sort(([a], [b]) => a - b)[0];

      const xpRemaining = Math.max(0, progress.nextLevelXp - progress.currentLevelXp);
      const streakDays = userData.streakDays || 0;
      const streakBonusPct = Math.min(50, Math.max(0, streakDays - 1) * 5);
      const globalMult = parseFloat(serverConfig.levelingGlobalMultiplier) || 1;

      const embed = new EmbedBuilder()
        .setColor(tier.color || config.colors?.primary || '#5865F2')
        .setAuthor({
          name: `Kartu Peringkat • ${targetMember?.displayName || targetUser.username}`,
          iconURL: targetUser.displayAvatarURL({ dynamic: true }),
        })
        .setTitle(`${tier.emoji} Level ${progress.level} — ${tier.name}`)
        .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 256 }))
        .setDescription(
          (globalMult > 1 ? `⚡ **EVENT ${globalMult}x XP SEDANG AKTIF!**\n\n` : '') +
          `**Progres Menuju Level ${progress.level + 1} (${progress.progressPercent}%)**\n` +
          `${buildProgressBar(progress.progressPercent, 12)}\n` +
          `\`${progress.currentLevelXp.toLocaleString('id-ID')} / ${progress.nextLevelXp.toLocaleString('id-ID')} XP\` *(butuh **${xpRemaining.toLocaleString('id-ID')} XP** lagi)*`
        )
        .addFields(
          { name: '🏆 Peringkat', value: `**#${rank}** / ${Math.max(rank, totalMembers)}`, inline: true },
          { name: '⭐ Total XP', value: `\`${progress.totalXp.toLocaleString('id-ID')} XP\``, inline: true },
          {
            name: '🔥 Streak Harian',
            value: streakDays > 0 ? `**${streakDays} hari** ${streakBonusPct > 0 ? `*(+${streakBonusPct}% XP)*` : ''}` : '`0 hari`',
            inline: true,
          },
          { name: '💬 Total Pesan', value: `\`${(userData.messages || 0).toLocaleString('id-ID')} pesan\``, inline: true },
          { name: '🎙️ Total Voice', value: `\`${formatVoiceTime(userData.voiceSeconds || 0)}\``, inline: true },
          {
            name: '🎁 Hadiah Role Berikutnya',
            value: nextRewardEntry ? `<@&${nextRewardEntry[1]}> *(Lv.${nextRewardEntry[0]})*` : '`Semua terbuka / Belum diatur`',
            inline: true,
          }
        )
        .setFooter({ text: `${guild.name} • Silhouette Bot Leveling 2.0`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
        .setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('lb_page|1|xp')
          .setLabel('Lihat Leaderboard')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🏆')
      );

      return interaction.editReply({ embeds: [embed], components: [row] });
    }

    // ==========================================
    // 2. LEADERBOARD
    // ==========================================
    if (subcommand === 'leaderboard') {
      await interaction.deferReply();
      const targetPage = interaction.options.getInteger('halaman') || 1;
      const filterMode = interaction.options.getString('filter') || 'xp';
      const payload = buildLeaderboardPayload(interaction.guild, targetPage, interaction.user.id, filterMode);
      return interaction.editReply(payload);
    }

    // ==========================================
    // 3. REWARDS
    // ==========================================
    if (subcommand === 'rewards') {
      const serverConfig = getServerConfig(interaction.guildId);
      const rewards = serverConfig.levelingRoleRewards || {};
      const userData = getUserData(interaction.guildId, interaction.user.id);
      const progress = getLevelProgress(userData.xp || 0);

      const entries = Object.entries(rewards)
        .map(([lvl, rId]) => [parseInt(lvl, 10), rId])
        .filter(([lvl]) => !Number.isNaN(lvl))
        .sort(([a], [b]) => a - b);

      const desc = entries.length > 0
        ? entries
            .map(([lvl, rId]) => {
              const unlocked = progress.level >= lvl;
              const xpLeft = Math.max(0, getTotalXpForLevel(lvl) - progress.totalXp);
              return unlocked
                ? `✅ **Level ${lvl}** ➔ <@&${rId}> *(Terbuka!)*`
                : `🔒 **Level ${lvl}** ➔ <@&${rId}> *(butuh **${xpLeft.toLocaleString('id-ID')} XP** lagi)*`;
            })
            .join('\n')
        : '_Admin belum mengatur Role Rewards di server ini. Gunakan `/setup level` untuk menambahkan hadiah role!_';

      const embed = new EmbedBuilder()
        .setColor('#F59E0B')
        .setTitle(`🎁 Daftar Hadiah Role Level • ${interaction.guild.name}`)
        .setDescription(
          `Level Anda saat ini: **Level ${progress.level}** (\`${progress.totalXp.toLocaleString('id-ID')} XP\`)\n` +
          `Mode Role: **${serverConfig.levelingStackRoles !== false ? 'Tumpuk (Stack)' : 'Ganti Role Lama (Replace)'}**\n\n` +
          desc
        )
        .setFooter({ text: 'Aktif chat & voice setiap hari untuk bonus Streak hingga +50% XP!' })
        .setTimestamp();

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }
  },
};
