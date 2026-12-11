const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');
const {
  getUserQuestData,
  createProgressBar,
  getNextResetTimestamp,
  BADGES_CATALOG,
  getStreakLeaderboard,
} = require('./questManager.js');
const { getUser: getEconomyUser } = require('./economyManager.js');
const { getUserData: getLevelData, getLevelProgress, getRankTier, getUserRank } = require('./levelManager.js');
const BotEmbed = require('./embedBuilder.js');
const config = require('../config.json');

/**
 * 1. BUILDER EMBED PANEL MISI HARIAN (DAILY QUESTS)
 */
function buildQuestsPanel(guild, user, member) {
  const questData = getUserQuestData(guild.id, user.id);
  const quests = questData.daily?.quests || [];
  const nextReset = getNextResetTimestamp();
  const streak = questData.streak || 0;

  // Hitung jumlah quest yang selesai
  const completedCount = quests.filter((q) => q.progress >= q.target).length;
  const totalCount = quests.length;
  const allCompleted = totalCount > 0 && completedCount === totalCount;
  const bonusClaimed = questData.daily?.bonusClaimed;

  const embed = BotEmbed.base(guild)
    .setColor(allCompleted ? '#10B981' : '#5865F2')
    .setAuthor({
      name: `MISI HARIAN & QUEST SERVER • ${(guild.name || 'SERVER').toUpperCase()}`,
      iconURL: (typeof guild.iconURL === 'function' ? guild.iconURL({ dynamic: true }) : null) || undefined,
    })
    .setTitle('📜 Papan Misi Harian & Daily Streak')
    .setThumbnail(typeof user?.displayAvatarURL === 'function' ? user.displayAvatarURL({ dynamic: true, size: 256 }) : null)
    .setDescription(
      `Halo ${user}! Selesaikan **3 misi harian** di bawah untuk meraih koin, XP, dan pertahankan **Daily Streak** kamu!\n\n` +
      `🔥 **Daily Streak Saat Ini:** \`${streak} Hari Beruntun\` (Rekor Tertinggi: \`${questData.highestStreak || 0} Hari\`)\n` +
      `⏳ **Reset Misi Berikutnya:** <t:${nextReset}:R> (<t:${nextReset}:f>)`
    );

  // Tambahkan field untuk setiap quest
  quests.forEach((q, idx) => {
    const isDone = q.progress >= q.target;
    const isClaimed = q.claimed;
    const { bar, percent } = createProgressBar(q.progress, q.target, 8);

    let statusText = '⏳ Sedang Berjalan';
    if (isClaimed) {
      statusText = '🎁 Hadiah Sudah Diklaim';
    } else if (isDone) {
      statusText = '✅ Selesai! Siap Diklaim';
    }

    embed.addFields({
      name: `${q.emoji} Misi #${idx + 1}: ${q.title}`,
      value:
        `*${q.desc}*\n` +
        `Progres: \`${q.progress} / ${q.target}\` (${percent}%)\n` +
        `${bar}\n` +
        `Status: **${statusText}**\n` +
        `Hadiah: \`+${q.rewardCoins} Koin\` • \`+${q.rewardXp} XP\``,
      inline: false,
    });
  });

  // Peti Hadiah Harian (All-Clear Chest)
  let chestStatus = '🔒 Terkunci (Selesaikan semua 3 misi)';
  if (bonusClaimed) {
    chestStatus = '🎉 Sudah Diklaim Hari Ini!';
  } else if (allCompleted) {
    chestStatus = '✨ TERBUKA! Siap diklaim sekarang!';
  }

  embed.addFields({
    name: '🏆 Peti Bonus Harian (All-Clear Chest)',
    value:
      `Selesaikan seluruh 3 misi harian untuk membuka peti bonus spesial!\n` +
      `• Status: **${chestStatus}**\n` +
      `• Bonus Tambahan: \`+500 Koin\` • \`+350 XP\` • \`Streak +1 Hari\`\n` +
      `• Progres Hari Ini: \`${completedCount} / ${totalCount} Selesai\``,
    inline: false,
  });

  // Tombol Interaktif
  const hasUnclaimed = quests.some((q) => q.progress >= q.target && !q.claimed) || (allCompleted && !bonusClaimed);

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`quest_claim_all|${user.id}`)
      .setLabel(hasUnclaimed ? '🎁 Klaim Semua Hadiah' : 'Klaim Hadiah (Belum Ada)')
      .setStyle(hasUnclaimed ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setDisabled(!hasUnclaimed),
    new ButtonBuilder()
      .setCustomId(`quest_refresh|${user.id}`)
      .setLabel('🔄 Segarkan Status')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`quest_view_badges|${user.id}`)
      .setLabel('🏆 Badges & Prestasi')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`quest_view_profile|${user.id}`)
      .setLabel('👤 Profil Lengkap')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embed, components: [row] };
}

/**
 * 2. BUILDER EMBED PROFIL MEMBER LENGKAP (INTEGRASI MULTI-FITUR)
 */
function buildProfilePanel(guild, targetUser, targetMember) {
  const questData = getUserQuestData(guild.id, targetUser.id);
  const ecoData = getEconomyUser(guild.id, targetUser.id);
  const levelData = getLevelData(guild.id, targetUser.id);
  const progress = getLevelProgress(levelData.xp || 0);
  const tier = getRankTier(progress.level);
  const { rank } = getUserRank(guild.id, targetUser.id);

  // Badges yang terpasang
  const equipped = Array.isArray(questData.equippedBadges) ? questData.equippedBadges : [];
  const equippedText =
    equipped.length > 0
      ? equipped
          .map((id) => {
            const b = BADGES_CATALOG[id];
            return b ? `${b.emoji} **${b.name}**` : null;
          })
          .filter(Boolean)
          .join(' • ')
      : '*Belum ada badge yang dipasang* (Gunakan `/badges` untuk memasang)';

  // Total badges didapat
  const totalBadgesUnlocked = (questData.badges || []).length;
  const totalBadgesAvailable = Object.keys(BADGES_CATALOG).length;

  // Hitung saldo dompet + tabungan
  const wallet = ecoData.balance || 0;
  const bank = ecoData.bank || 0;
  const totalWealth = wallet + bank;

  // Daily quest progres
  const dailyQuests = questData.daily?.quests || [];
  const questsDone = dailyQuests.filter((q) => q.progress >= q.target).length;

  const embed = BotEmbed.base(guild)
    .setColor('#6366F1')
    .setAuthor({
      name: `KARTU PROFIL MEMBER • ${guild.name.toUpperCase()}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(`👤 Profil Pengguna: ${targetMember?.displayName || targetUser.displayName || targetUser.username}`)
    .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 512 }))
    .setDescription(
      `Berikut adalah rincian level, status keaktifan, ekonomi, streak harian, dan lencana kehormatan ${targetUser} di server **${guild.name}**.\n\n` +
      `🏅 **Lencana Terpasang:**\n${equippedText}`
    )
    .addFields(
      {
        name: '⭐ Level & Pengalaman (XP)',
        value:
          `• Peringkat Server: **#${rank}** (Tier: **${tier.tier} ${tier.icon}**)\n` +
          `• Level Saat Ini: **Level ${progress.level}**\n` +
          `• Progres XP: \`${progress.currentLevelXp.toLocaleString()} / ${progress.nextLevelXp.toLocaleString()} XP\` (${progress.progressPercent}%)\n` +
          `• Total Kumulatif XP: \`${progress.totalXp.toLocaleString()} XP\``,
        inline: true,
      },
      {
        name: '💰 Keuangan & Koin',
        value:
          `• Saldo Dompet: \`${wallet.toLocaleString()} Koin\`\n` +
          `• Tabungan Bank: \`${bank.toLocaleString()} Koin\`\n` +
          `• Total Kekayaan: \`${totalWealth.toLocaleString()} Koin\``,
        inline: true,
      },
      {
        name: '🔥 Keaktifan & Daily Streak',
        value:
          `• Streak Harian: \`${questData.streak || 0} Hari Beruntun\`\n` +
          `• Rekor Streak: \`${questData.highestStreak || 0} Hari\`\n` +
          `• Misi Selesai Hari Ini: \`${questsDone} / ${dailyQuests.length || 3}\`\n` +
          `• Total Misi Terselesaikan: \`${questData.stats?.totalQuestsCompleted || 0} Quest\``,
        inline: false,
      },
      {
        name: '📊 Riwayat Aktivitas Komunitas',
        value:
          `💬 Pesan Chat: \`${(questData.stats?.totalChat || 0).toLocaleString()}\` • ` +
          `🎙️ Voice Chat: \`${questData.stats?.totalVoiceMinutes || 0} Menit\` • ` +
          `🎲 Mini-Game: \`${questData.stats?.totalGames || 0}x\` • ` +
          `🏆 Lencana: \`${totalBadgesUnlocked} / ${totalBadgesAvailable}\``,
        inline: false,
      }
    )
    .setFooter({
      text: `Bergabung pada: ${new Date(targetMember?.joinedTimestamp || Date.now()).toLocaleDateString('id-ID', { dateStyle: 'long' })}`,
      iconURL: targetUser.displayAvatarURL({ dynamic: true }) || undefined,
    });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`profile_view_quests|${targetUser.id}`)
      .setLabel('📜 Misi Harian')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`profile_view_badges|${targetUser.id}`)
      .setLabel('🏆 Galeri Badges')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`profile_view_streak|${targetUser.id}`)
      .setLabel('🔥 Info Streak')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`profile_refresh|${targetUser.id}`)
      .setLabel('🔄 Refresh')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embed, components: [row] };
}

/**
 * 3. BUILDER EMBED GALERI BADGES & PRESTASI
 */
function buildBadgesPanel(guild, targetUser, targetMember, viewerId) {
  const questData = getUserQuestData(guild.id, targetUser.id);
  const unlocked = questData.badges || [];
  const equipped = questData.equippedBadges || [];

  const totalCatalog = Object.keys(BADGES_CATALOG).length;
  const unlockedCount = unlocked.length;

  const embed = BotEmbed.base(guild)
    .setColor('#8B5CF6')
    .setAuthor({
      name: `GALERI LENCANA & PRESTASI • ${guild.name.toUpperCase()}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(`🏆 Galeri Badges: ${targetMember?.displayName || targetUser.displayName || targetUser.username}`)
    .setThumbnail(targetUser.displayAvatarURL({ dynamic: true, size: 256 }))
    .setDescription(
      `Koleksi lencana kehormatan yang didapatkan dari keaktifan obrolan, voice chat, minigame, dan daily streak di server.\n\n` +
      `🎖️ **Total Lencana Terbuka:** \`${unlockedCount} / ${totalCatalog}\` (${Math.floor((unlockedCount / totalCatalog) * 100)}%)\n` +
      `📌 **Terpasang di Profil (Maks. 3):** ` +
      (equipped.length > 0
        ? equipped.map((id) => `${BADGES_CATALOG[id]?.emoji} ${BADGES_CATALOG[id]?.name}`).join(' • ')
        : '*Belum ada*')
    );

  // Tampilkan daftar badges dikelompokkan
  const categories = {
    streak: { name: '🔥 Kategori Streak & Dedikasi', items: [] },
    chat: { name: '💬 Kategori Obrolan & Komunitas', items: [] },
    voice: { name: '🎙️ Kategori Voice Room', items: [] },
    games: { name: '🎲 Kategori Hiburan & Arcade', items: [] },
    general: { name: '🎖️ Kategori Misi & Pencapaian', items: [] },
    economy: { name: '💰 Kategori Kekayaan & Ekonomi', items: [] },
  };

  for (const [id, badge] of Object.entries(BADGES_CATALOG)) {
    const isUnlocked = unlocked.includes(id);
    const isEquipped = equipped.includes(id);
    const cat = categories[badge.category] || categories.general;

    let iconStatus = isUnlocked ? '✅' : '🔒';
    if (isEquipped) iconStatus = '⭐';

    cat.items.push(
      `${iconStatus} ${badge.emoji} **${badge.name}** (\`${badge.rarity}\`)\n` +
      `└ *${badge.desc}*`
    );
  }

  for (const cat of Object.values(categories)) {
    if (cat.items.length > 0) {
      embed.addFields({
        name: cat.name,
        value: cat.items.join('\n'),
        inline: false,
      });
    }
  }

  const components = [];

  // Jika viewer adalah pemilik akun dan memiliki badges yang terbuka, tambahkan menu pasang badge
  if (viewerId === targetUser.id && unlocked.length > 0) {
    const selectOptions = unlocked.slice(0, 25).map((badgeId) => {
      const b = BADGES_CATALOG[badgeId];
      const isEquipped = equipped.includes(badgeId);
      return new StringSelectMenuOptionBuilder()
        .setLabel(`${b.name} (${b.rarity})`)
        .setDescription(b.desc.substring(0, 100))
        .setValue(badgeId)
        .setEmoji(b.emoji)
        .setDefault(isEquipped);
    });

    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId(`badge_equip_select|${targetUser.id}`)
      .setPlaceholder('Pilih lencana untuk dipasang di profil (Maks. 3)...')
      .setMinValues(1)
      .setMaxValues(Math.min(3, selectOptions.length))
      .addOptions(selectOptions);

    components.push(new ActionRowBuilder().addComponents(selectMenu));
  }

  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`quest_view_profile|${targetUser.id}`)
      .setLabel('👤 Kembali ke Profil')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`profile_view_quests|${targetUser.id}`)
      .setLabel('📜 Lihat Misi Harian')
      .setStyle(ButtonStyle.Primary)
  );

  components.push(navRow);

  return { embed, components };
}

/**
 * 4. BUILDER EMBED INFO STREAK & LEADERBOARD STREAK
 */
function buildStreakPanel(guild, user, isLeaderboard = false) {
  const questData = getUserQuestData(guild.id, user.id);
  const streak = questData.streak || 0;
  const highest = questData.highestStreak || 0;

  if (isLeaderboard) {
    const leaders = getStreakLeaderboard(guild.id, 10);
    const embed = BotEmbed.base(guild)
      .setColor('#F59E0B')
      .setAuthor({
        name: `PAPAN PERINGKAT STREAK • ${guild.name.toUpperCase()}`,
        iconURL: guild.iconURL({ dynamic: true }) || undefined,
      })
      .setTitle('🔥 Peringkat Member Paling Konsisten')
      .setDescription(
        `Daftar anggota yang mempertahankan **Daily Streak** paling konsisten di **${guild.name}**!\n` +
        `Selesaikan misi harian setiap hari agar streak Anda tidak padam.\n\n` +
        (leaders.length > 0
          ? leaders
              .map((item, index) => {
                const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `**#${index + 1}**`;
                return `${medal} <@${item.userId}> — **${item.streak} Hari** (Rekor: \`${item.highestStreak} Hari\`)`;
              })
              .join('\n')
          : '*Belum ada anggota yang memulai streak di server ini.*')
      )
      .setFooter({
        text: `Streak kamu: ${streak} Hari Beruntun`,
        iconURL: user.displayAvatarURL({ dynamic: true }) || undefined,
      });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`profile_view_streak|${user.id}`)
        .setLabel('🔥 Lihat Info Streak Saya')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`profile_view_quests|${user.id}`)
        .setLabel('📜 Misi Harian')
        .setStyle(ButtonStyle.Secondary)
    );

    return { embed, components: [row] };
  }

  // Personal streak info
  const embed = BotEmbed.base(guild)
    .setColor('#F97316')
    .setAuthor({
      name: `SISTEM DAILY STREAK • ${guild.name.toUpperCase()}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle('🔥 Status Daily Streak Anda')
    .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 256 }))
    .setDescription(
      `Pertahankan kehadiran dan keaktifanmu di server setiap hari untuk memperpanjang api **Daily Streak** dan membuka lencana kehormatan eksklusif!\n\n` +
      `🔥 **Streak Aktif:** \`${streak} Hari Beruntun\`\n` +
      `👑 **Rekor Tertinggi:** \`${highest} Hari Beruntun\`\n` +
      `📅 **Terakhir Aktif:** \`${questData.lastActiveDate || 'Belum pernah'}\``
    )
    .addFields(
      {
        name: '🎁 Milestone & Hadiah Streak',
        value:
          `• 🔥 **3 Hari Beruntun:** \`+300 Koin\` • \`+150 XP\` • Badge: **Percikan Semangat**\n` +
          `• ⚡ **7 Hari Beruntun:** \`+1.000 Koin\` • \`+500 XP\` • Badge: **Mingguan Membara**\n` +
          `• 🌟 **14 Hari Beruntun:** \`+2.500 Koin\` • \`+1.200 XP\` • Badge: **Warga Teladan**\n` +
          `• 👑 **30 Hari Beruntun:** \`+6.000 Koin\` • \`+3.000 XP\` • Badge: **Legenda Server**`,
        inline: false,
      },
      {
        name: '💡 Cara Menjaga Streak',
        value:
          '1. Mengobrol di channel chat server\n' +
          '2. Nongkrong di voice channel bersama teman\n' +
          '3. Menyelesaikan misi harian dengan perintah `/quests`\n' +
          '4. Melakukan klaim koin harian dengan `/daily`',
        inline: false,
      }
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`streak_view_leaderboard|${user.id}`)
      .setLabel('🏆 Leaderboard Streak Server')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`profile_view_quests|${user.id}`)
      .setLabel('📜 Buka Misi Harian')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embed, components: [row] };
}

/**
 * Render panel misi harian via Universal Message Engine dengan fallback
 */
async function renderQuestsPanel(guild, user, member) {
  const fallback = buildQuestsPanel(guild, user, member);
  try {
    const { messageRenderer } = require('./messages/messageRenderer.js');
    const questData = getUserQuestData(guild.id, user.id);
    const streak = questData.streak || 0;

    const rendered = await messageRenderer.render(guild.id, 'QUEST_DAILY_PANEL', {
      guild,
      user,
      member,
      streak: String(streak),
      server: guild.name,
    });

    if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
      if (rendered.embeds?.[0] && fallback.embed.data.fields) {
        rendered.embeds[0].addFields(...fallback.embed.data.fields);
      }
      return {
        content: rendered.content,
        embed: rendered.embeds?.[0] || fallback.embed,
        embeds: rendered.embeds || [fallback.embed],
        components: fallback.components,
      };
    }
  } catch (_) {}

  return fallback;
}

module.exports = {
  buildQuestsPanel,
  renderQuestsPanel,
  buildProfilePanel,
  buildBadgesPanel,
  buildStreakPanel,
};
