const { MessageFlags, EmbedBuilder } = require('discord.js');
const {
  claimDaily,
  getLeaderboard,
  getUserStats,
  formatCoins,
} = require('../../utils/gameManager.js');
const { buildArcadeHub } = require('../../utils/games/arcadeHub.js');

module.exports = {
  customId: ['game_hub_daily', 'game_hub_leaderboard', 'game_hub_profile'],

  async execute(interaction) {
    // 1. KLAIM HARIAN
    if (interaction.customId === 'game_hub_daily') {
      const res = claimDaily(interaction.guildId, interaction.user.id);
      if (!res.success) {
        const nextTimeSec = Math.floor(res.nextClaimTime / 1000);
        return interaction.reply({
          content: `⏳ Anda sudah mengklaim hadiah harian hari ini! Silakan kembali lagi <t:${nextTimeSec}:R> (<t:${nextTimeSec}:t>).`,
          flags: MessageFlags.Ephemeral,
        });
      }

      // Update tampilan hub agar koin terbaru langsung terpampang
      const updatedHub = buildArcadeHub(interaction.guildId, interaction.user, interaction.client);
      await interaction.update({
        embeds: [updatedHub.embed],
        components: updatedHub.components,
      });

      return interaction.followUp({
        content: `🎁 **Selamat!** Anda berhasil mengklaim bonus harian sebesar **+${formatCoins(res.reward)}**!\n💳 Saldo Koin Anda sekarang: ${formatCoins(res.newBalance)}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. LEADERBOARD
    if (interaction.customId === 'game_hub_leaderboard') {
      const topList = getLeaderboard(interaction.guildId, 'coins', 10);
      let desc = topList.length === 0
        ? '*Belum ada data pemain di server ini. Ayo mainkan game pertama Anda!*'
        : topList
            .map((u, i) => {
              const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `**#${i + 1}**`;
              return `${medal} <@${u.userId}> — ${formatCoins(u.coins)} (\`${u.wins}W / ${u.losses}L\`)`;
            })
            .join('\n');

      const embed = new EmbedBuilder()
        .setColor('#F59E0B')
        .setTitle(`🏆 Papan Peringkat Koin Tertinggi — ${interaction.guild.name}`)
        .setDescription(desc)
        .setFooter({ text: 'Terus mainkan game untuk mendaki puncak klasemen!' })
        .setTimestamp();

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 3. PROFIL
    if (interaction.customId === 'game_hub_profile') {
      const stats = getUserStats(interaction.guildId, interaction.user.id);
      const totalGames = stats.wins + stats.losses + stats.draws;
      const winRate = totalGames > 0 ? Math.round((stats.wins / totalGames) * 100) : 0;

      const embed = new EmbedBuilder()
        .setColor('#8B5CF6')
        .setTitle(`🎮 Statistik Game — ${interaction.user.displayName || interaction.user.username}`)
        .setThumbnail(interaction.user.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: '💰 Saldo Koin', value: formatCoins(stats.coins), inline: true },
          { name: '🔥 Win Streak', value: `\`${stats.streak}x\` (Rekor: \`${stats.highestStreak}x\`)`, inline: true },
          { name: '📊 Win Rate', value: `\`${winRate}%\` (${stats.wins}W / ${stats.losses}L)`, inline: true },
          {
            name: '🕹️ Rincian Game Dimainkan',
            value:
              `• ⚔️ Tic-Tac-Toe: \`${stats.games.tictactoe?.wins || 0}W\` dari \`${stats.games.tictactoe?.played || 0}\` game\n` +
              `• 🃏 Blackjack: \`${stats.games.blackjack?.wins || 0}W\` dari \`${stats.games.blackjack?.played || 0}\` game\n` +
              `• 🎰 Mesin Slot: \`${stats.games.slot?.wins || 0}W\` dari \`${stats.games.slot?.played || 0}\` putaran\n` +
              `• ✊ Suit (RPS): \`${stats.games.rps?.wins || 0}W\` dari \`${stats.games.rps?.played || 0}\` duel\n` +
              `• 🧠 Kuis Trivia: \`${stats.games.trivia?.wins || 0}W\` dari \`${stats.games.trivia?.played || 0}\` soal\n` +
              `• 🔢 Tebak Angka: \`${stats.games.tebakangka?.wins || 0}W\` dari \`${stats.games.tebakangka?.played || 0}\` game\n` +
              `• 🪙 Coinflip: \`${stats.games.coinflip?.wins || 0}W\` dari \`${stats.games.coinflip?.played || 0}\` lemparan`,
            inline: false,
          }
        )
        .setFooter({ text: `${interaction.guild.name} • Gamer Identity` })
        .setTimestamp();

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
