const crypto = require('crypto');
const { MessageFlags, EmbedBuilder } = require('discord.js');
const {
  claimDaily,
  getLeaderboard,
  getUserStats,
  formatCoins,
} = require('../../utils/gameManager.js');
const { buildArcadeHub } = require('../../utils/games/arcadeHub.js');
const { buildFunHubPayload } = require('../../utils/entertainment/funEngine.js');
const { launchGameByKey } = require('../selectMenus/gameHubSelect.js');

const RANDOM_POOL = ['buckshot', 'uno', 'hangman', 'mines', 'elemental', 'vault', 'reaction', 'trivia', 'rps', 'coinflip', 'tictactoe'];

module.exports = {
  customId: [
    'game_hub_daily',
    'game_hub_leaderboard',
    'game_hub_profile',
    'game_hub_back',
    'game_hub_random',
    'game_hub_fun',
  ],

  async execute(interaction) {
    if (interaction.customId === 'game_hub_fun') {
      return interaction.reply(buildFunHubPayload(interaction.user));
    }

    if (interaction.customId === 'game_hub_back') {
      const hub = buildArcadeHub(interaction.guildId, interaction.user);
      return interaction.update({ embeds: [hub.embed], components: hub.components, files: [], attachments: [] });
    }

    if (interaction.customId === 'game_hub_random') {
      const stats = getUserStats(interaction.guildId, interaction.user.id);
      const affordable = stats.coins >= 75 ? RANDOM_POOL : ['hangman', 'vault', 'reaction', 'trivia'];
      const picked = affordable[crypto.randomInt(0, affordable.length)];
      return launchGameByKey(interaction, picked);
    }

    if (interaction.customId === 'game_hub_daily') {
      const res = claimDaily(interaction.guildId, interaction.user.id);
      if (!res.success) {
        const nextTimeSec = Math.floor(res.nextClaimTime / 1000);
        return interaction.reply({
          content: `⏳ Anda sudah mengklaim hadiah harian hari ini! Kembali lagi <t:${nextTimeSec}:R>.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const updatedHub = buildArcadeHub(interaction.guildId, interaction.user);
      await interaction.update({ embeds: [updatedHub.embed], components: updatedHub.components });

      return interaction.followUp({
        content: `🎁 **Selamat!** Bonus harian **+${formatCoins(res.reward)}** berhasil diklaim! Saldo: ${formatCoins(res.newBalance)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (interaction.customId === 'game_hub_leaderboard') {
      const topList = getLeaderboard(interaction.guildId, 'coins', 10);
      const desc = topList.length === 0
        ? '*Belum ada data pemain di server ini. Ayo mainkan game pertama Anda!*'
        : topList
            .map((u, i) => {
              const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `**#${i + 1}**`;
              return `${medal} <@${u.userId}> — ${formatCoins(u.coins)} (\`${u.wins}W / ${u.losses}L\`)`;
            })
            .join('\n');

      const embed = new EmbedBuilder()
        .setColor('#F59E0B')
        .setTitle(`🏆 Papan Peringkat Arcade — ${interaction.guild.name}`)
        .setDescription(desc)
        .setFooter({ text: 'Terus mainkan game untuk mendaki puncak klasemen!' })
        .setTimestamp();

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    if (interaction.customId === 'game_hub_profile') {
      const stats = getUserStats(interaction.guildId, interaction.user.id);
      const totalGames = (stats.wins || 0) + (stats.losses || 0) + (stats.draws || 0);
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
            name: '✨ Game Visual & Antimainstream',
            value:
              `• 🔫 Buckshot Roulette: \`${stats.games.buckshot?.wins || 0}W / ${stats.games.buckshot?.played || 0}\`\n` +
              `• 🃏 UNO Card: \`${stats.games.uno?.wins || 0}W / ${stats.games.uno?.played || 0}\`\n` +
              `• 🪢 Hangman: \`${stats.games.hangman?.wins || 0}W / ${stats.games.hangman?.played || 0}\`\n` +
              `• 💣 Ranjau Berlian: \`${stats.games.mines?.wins || 0}W / ${stats.games.mines?.played || 0}\`\n` +
              `• 🃏 Duel Elemen: \`${stats.games.elemental?.wins || 0}W / ${stats.games.elemental?.played || 0}\`\n` +
              `• 🔐 Pembobol Brankas: \`${stats.games.vault?.wins || 0}W / ${stats.games.vault?.played || 0}\`\n` +
              `• ⚡ Refleks Kilat: \`${stats.games.reaction?.wins || 0}W / ${stats.games.reaction?.played || 0}\``,
            inline: true,
          },
          {
            name: '🕹️ Game Klasik',
            value:
              `• ⚔️ Tic-Tac-Toe: \`${stats.games.tictactoe?.wins || 0}W / ${stats.games.tictactoe?.played || 0}\`\n` +
              `• 🃏 Blackjack: \`${stats.games.blackjack?.wins || 0}W / ${stats.games.blackjack?.played || 0}\`\n` +
              `• 🎰 Slot: \`${stats.games.slot?.wins || 0}W / ${stats.games.slot?.played || 0}\`\n` +
              `• 🧠 Trivia: \`${stats.games.trivia?.wins || 0}W / ${stats.games.trivia?.played || 0}\``,
            inline: true,
          }
        )
        .setFooter({ text: `${interaction.guild.name} • Silhouette Arcade 2.0` })
        .setTimestamp();

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }
  },
};
