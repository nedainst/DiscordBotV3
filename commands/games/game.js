const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const {
  getUserStats,
  claimDaily,
  getLeaderboard,
  formatCoins,
} = require('../../utils/gameManager.js');
const { buildArcadeHub } = require('../../utils/games/arcadeHub.js');
const {
  createTttGame,
  buildTttEmbed,
  buildTttComponents,
} = require('../../utils/games/tictactoeGame.js');
const {
  createBlackjackGame,
  buildBlackjackEmbed,
  buildBlackjackComponents,
} = require('../../utils/games/blackjackGame.js');
const {
  playSlot,
  buildSlotEmbed,
  buildSlotComponents,
} = require('../../utils/games/slotGame.js');
const {
  playRpsSolo,
  buildRpsSoloEmbed,
  buildRpsSoloComponents,
} = require('../../utils/games/rpsGame.js');
const {
  createTriviaSession,
  buildTriviaEmbed,
  buildTriviaComponents,
} = require('../../utils/games/triviaGame.js');
const {
  createGuessGame,
  buildGuessEmbed,
  buildGuessComponents,
} = require('../../utils/games/numberGuessGame.js');
const {
  playCoinflip,
  buildCoinflipEmbed,
  buildCoinflipComponents,
} = require('../../utils/games/coinflipGame.js');
const {
  createUnoLobby,
  buildUnoLobbyPayload,
} = require('../../utils/games/unoGame.js');
const {
  createBuckshotLobby,
  buildBuckshotLobbyPayload,
} = require('../../utils/games/buckshotGame.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('game')
    .setDescription('Pusat Game Interaktif & Mini-Game Server')
    .addSubcommand((sub) =>
      sub
        .setName('menu')
        .setDescription('Buka Pusat Navigasi Arcade Mini Games (Mode Member & Admin)')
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
    .addSubcommand((sub) =>
      sub.setName('hub').setDescription('Buka Arcade Game Lounge & Dashboard Mini-Game')
    )
    .addSubcommand((sub) =>
      sub.setName('uno').setDescription('Mainkan UNO Card 108 Kartu Visual (Solo vs Bot atau Multiplayer 2-4 Orang)')
    )
    .addSubcommand((sub) =>
      sub.setName('buckshot').setDescription('Mainkan Buckshot Roulette 12-Gauge ala Steam (2-4 Pemain + 7 Item)')
    )
    .addSubcommand((sub) =>
      sub
        .setName('tictactoe')
        .setDescription('Mainkan Tic-Tac-Toe (XOX 3x3) melawan Bot atau teman')
        .addUserOption((opt) =>
          opt.setName('lawan').setDescription('Pilih teman untuk ditantang (kosongkan untuk lawan Bot)').setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt.setName('taruhan').setDescription('Jumlah koin taruhan (minimal 10)').setMinValue(10).setMaxValue(50000).setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('blackjack')
        .setDescription('Mainkan Blackjack 21 kartu melawan Dealer Bot')
        .addIntegerOption((opt) =>
          opt.setName('taruhan').setDescription('Jumlah koin taruhan (minimal 10)').setMinValue(10).setMaxValue(50000).setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('slot')
        .setDescription('Putar Mesin Slot Kasino 3-Reel dengan jackpot 50x')
        .addIntegerOption((opt) =>
          opt.setName('taruhan').setDescription('Jumlah koin taruhan (minimal 10)').setMinValue(10).setMaxValue(50000).setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('rps')
        .setDescription('Suit Gunting Batu Kertas melawan Bot')
        .addStringOption((opt) =>
          opt
            .setName('pilihan')
            .setDescription('Pilihan suit Anda')
            .setRequired(false)
            .addChoices(
              { name: '🪨 Batu', value: 'rock' },
              { name: '📄 Kertas', value: 'paper' },
              { name: '✂️ Gunting', value: 'scissors' }
            )
        )
        .addIntegerOption((opt) =>
          opt.setName('taruhan').setDescription('Jumlah koin taruhan (minimal 10)').setMinValue(10).setMaxValue(50000).setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('trivia')
        .setDescription('Kuis Trivia Asah Otak berhadiah koin')
        .addStringOption((opt) =>
          opt
            .setName('kategori')
            .setDescription('Filter kategori kuis')
            .setRequired(false)
            .addChoices(
              { name: '🎮 Game & Esports', value: 'Game' },
              { name: '🔬 Sains & Teknologi', value: 'Sains' },
              { name: '🎬 Anime & Pop Culture', value: 'Anime' },
              { name: '🌍 Pengetahuan Umum', value: 'Umum' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('tebakangka')
        .setDescription('Tebak angka rahasia 1-100 dalam 7 kesempatan')
        .addIntegerOption((opt) =>
          opt.setName('taruhan').setDescription('Jumlah koin taruhan (minimal 10)').setMinValue(10).setMaxValue(50000).setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('coinflip')
        .setDescription('Tebak lemparan koin Gambar atau Angka (50:50)')
        .addStringOption((opt) =>
          opt
            .setName('pilihan')
            .setDescription('Pilih Gambar atau Angka')
            .setRequired(true)
            .addChoices(
              { name: '🦅 Gambar (Heads)', value: 'heads' },
              { name: '🪙 Angka (Tails)', value: 'tails' }
            )
        )
        .addIntegerOption((opt) =>
          opt.setName('taruhan').setDescription('Jumlah koin taruhan (minimal 10)').setMinValue(10).setMaxValue(50000).setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('daily').setDescription('Klaim bonus 500 koin gratis setiap 24 jam')
    )
    .addSubcommand((sub) =>
      sub
        .setName('leaderboard')
        .setDescription('Papan peringkat pemain terbaik di server')
        .addStringOption((opt) =>
          opt
            .setName('kategori')
            .setDescription('Urutkan berdasarkan Koin atau Total Menang')
            .setRequired(false)
            .addChoices(
              { name: '💰 Koin Terbanyak', value: 'coins' },
              { name: '🏆 Kemenangan Terbanyak', value: 'wins' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('profile')
        .setDescription('Lihat kartu statistik game dan pencapaian pemain')
        .addUserOption((opt) =>
          opt.setName('user').setDescription('Pilih user untuk dilihat statistiknya').setRequired(false)
        )
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand(false) || 'hub';

    // 0.0. MENU GAME (NAVIGASI TERPADU)
    if (subcommand === 'menu') {
      const tampilan = interaction.options.getString('tampilan') || 'auto';
      const { buildGameNavigation } = require('../../utils/featureNavigation.js');
      const nav = buildGameNavigation(interaction.guild, interaction.member, tampilan);
      return interaction.reply({
        embeds: [nav.embed],
        components: nav.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    const userStats = getUserStats(interaction.guildId, interaction.user.id);

    // 1. ARCADE HUB
    if (subcommand === 'hub') {
      const hub = buildArcadeHub(interaction.guildId, interaction.user, interaction.client);
      return interaction.reply({
        embeds: [hub.embed],
        components: hub.components,
      });
    }

    // 1.5. UNO CARD ARENA
    if (subcommand === 'uno') {
      const lobby = createUnoLobby(interaction.guildId, interaction.user);
      return interaction.reply(buildUnoLobbyPayload(lobby));
    }

    // 1.6. BUCKSHOT ROULETTE
    if (subcommand === 'buckshot') {
      const lobby = createBuckshotLobby(interaction.guildId, interaction.user);
      return interaction.reply(buildBuckshotLobbyPayload(lobby));
    }

    // 2. DAILY CLAIM
    if (subcommand === 'daily') {
      const res = claimDaily(interaction.guildId, interaction.user.id);
      if (!res.success) {
        const nextTimeSec = Math.floor(res.nextClaimTime / 1000);
        return interaction.reply({
          content: `⏳ Anda sudah mengklaim hadiah harian hari ini! Silakan kembali lagi <t:${nextTimeSec}:R> (<t:${nextTimeSec}:t>).`,
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({
        content: `🎁 **Selamat!** Anda berhasil mengklaim bonus harian sebesar **+${formatCoins(res.reward)}**!\n💳 Saldo Koin Anda sekarang: ${formatCoins(res.newBalance)}`,
      });
    }

    // 3. LEADERBOARD
    if (subcommand === 'leaderboard') {
      const type = interaction.options.getString('kategori') || 'coins';
      const topList = getLeaderboard(interaction.guildId, type, 10);

      const isCoins = type === 'coins';
      let desc = topList.length === 0
        ? '*Belum ada data pemain di server ini. Ayo mainkan game pertama Anda!*'
        : topList
            .map((u, i) => {
              const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `**#${i + 1}**`;
              const scoreText = isCoins
                ? formatCoins(u.coins)
                : `🏆 **${u.wins}x Menang** (${u.losses}x Kalah)`;
              return `${medal} <@${u.userId}> — ${scoreText}`;
            })
            .join('\n');

      const embed = new EmbedBuilder()
        .setColor('#F59E0B')
        .setTitle(`🏆 Papan Peringkat ${isCoins ? 'Koin Terbanyak' : 'Kemenangan Terbanyak'} — ${interaction.guild.name}`)
        .setDescription(desc)
        .setFooter({ text: 'Mainkan game untuk mendongkrak peringkat Anda!' })
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    // 4. PROFIL PEMAIN
    if (subcommand === 'profile') {
      const targetUser = interaction.options.getUser('user') || interaction.user;
      const stats = getUserStats(interaction.guildId, targetUser.id);

      const totalGames = stats.wins + stats.losses + stats.draws;
      const winRate = totalGames > 0 ? Math.round((stats.wins / totalGames) * 100) : 0;

      const embed = new EmbedBuilder()
        .setColor('#8B5CF6')
        .setTitle(`🎮 Profil Gamer — ${targetUser.displayName || targetUser.username}`)
        .setThumbnail(targetUser.displayAvatarURL({ dynamic: true }))
        .addFields(
          { name: '💰 Saldo Koin', value: formatCoins(stats.coins), inline: true },
          { name: '🔥 Win Streak', value: `\`${stats.streak}x\` (Rekor: \`${stats.highestStreak}x\`)`, inline: true },
          { name: '📊 Win Rate', value: `\`${winRate}%\` (${stats.wins}W / ${stats.losses}L)`, inline: true },
          {
            name: '🕹️ Rincian Permainan',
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
        .setFooter({ text: `${interaction.guild.name} • Mini-Game Statistics` })
        .setTimestamp();

      return interaction.reply({ embeds: [embed] });
    }

    // 5. TIC-TAC-TOE
    if (subcommand === 'tictactoe') {
      const bet = interaction.options.getInteger('taruhan') || 50;
      if (userStats.coins < bet) {
        return interaction.reply({
          content: `❌ Saldo koin Anda tidak mencukupi! Anda memiliki ${formatCoins(userStats.coins)}, taruhan yang diminta: ${formatCoins(bet)}. Gunakan \`/game daily\` untuk mengambil koin gratis!`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const opponent = interaction.options.getUser('lawan');
      const isVsBot = !opponent || opponent.id === interaction.client.user.id || opponent.bot;

      const playerX = { id: interaction.user.id, username: interaction.user.username };
      const playerO = isVsBot
        ? { id: interaction.client.user.id, username: 'Bot AI', isBot: true }
        : { id: opponent.id, username: opponent.username, isBot: false };

      const game = createTttGame(playerX, playerO, interaction.guildId, bet);
      const embed = buildTttEmbed(game);
      const components = buildTttComponents(game);

      return interaction.reply({
        embeds: [embed],
        components,
      });
    }

    // 6. BLACKJACK
    if (subcommand === 'blackjack') {
      const bet = interaction.options.getInteger('taruhan') || 100;
      if (userStats.coins < bet) {
        return interaction.reply({
          content: `❌ Saldo koin tidak mencukupi (${formatCoins(userStats.coins)}). Taruhan minimal: ${formatCoins(bet)}.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const game = createBlackjackGame(interaction.guildId, interaction.user.id, bet);
      const embed = buildBlackjackEmbed(game);
      const components = buildBlackjackComponents(game);

      return interaction.reply({
        embeds: [embed],
        components,
      });
    }

    // 7. SLOT
    if (subcommand === 'slot') {
      const bet = interaction.options.getInteger('taruhan') || 50;
      if (userStats.coins < bet) {
        return interaction.reply({
          content: `❌ Saldo koin tidak mencukupi (${formatCoins(userStats.coins)}). Taruhan: ${formatCoins(bet)}.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const result = playSlot(interaction.guildId, interaction.user.id, bet);
      const embed = buildSlotEmbed(result, bet, interaction.user);
      const components = buildSlotComponents(bet);

      return interaction.reply({
        embeds: [embed],
        components,
      });
    }

    // 8. RPS (SUIT)
    if (subcommand === 'rps') {
      const choice = interaction.options.getString('pilihan');
      const bet = interaction.options.getInteger('taruhan') || 50;

      if (userStats.coins < bet) {
        return interaction.reply({
          content: `❌ Saldo koin tidak mencukupi (${formatCoins(userStats.coins)}). Taruhan: ${formatCoins(bet)}.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (choice) {
        const result = playRpsSolo(interaction.guildId, interaction.user.id, choice, bet);
        const embed = buildRpsSoloEmbed(result, interaction.user);
        const components = buildRpsSoloComponents(bet);
        return interaction.reply({ embeds: [embed], components });
      }

      // Tampilkan pilihan tombol
      const embed = new EmbedBuilder()
        .setColor('#38BDF8')
        .setTitle('✊ Suit — Gunting Batu Kertas')
        .setDescription(
          `Pemain: <@${interaction.user.id}>\n` +
          `Taruhan: ${formatCoins(bet)}\n\n` +
          `*Pilih salah satu tombol di bawah ini untuk mengadu pilihan dengan Bot!*`
        );
      const components = buildRpsSoloComponents(bet);
      return interaction.reply({ embeds: [embed], components });
    }

    // 9. TRIVIA
    if (subcommand === 'trivia') {
      const category = interaction.options.getString('kategori');
      const session = createTriviaSession(interaction.guildId, interaction.user.id, category);
      const embed = buildTriviaEmbed(session);
      const components = buildTriviaComponents(session);

      return interaction.reply({
        embeds: [embed],
        components,
      });
    }

    // 10. TEBAK ANGKA
    if (subcommand === 'tebakangka') {
      const bet = interaction.options.getInteger('taruhan') || 50;
      if (userStats.coins < bet) {
        return interaction.reply({
          content: `❌ Saldo koin tidak mencukupi (${formatCoins(userStats.coins)}). Taruhan: ${formatCoins(bet)}.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const game = createGuessGame(interaction.guildId, interaction.user.id, bet);
      const embed = buildGuessEmbed(game);
      const components = buildGuessComponents(game);

      return interaction.reply({
        embeds: [embed],
        components,
      });
    }

    // 11. COINFLIP
    if (subcommand === 'coinflip') {
      const choice = interaction.options.getString('pilihan');
      const bet = interaction.options.getInteger('taruhan') || 50;

      if (userStats.coins < bet) {
        return interaction.reply({
          content: `❌ Saldo koin tidak mencukupi (${formatCoins(userStats.coins)}). Taruhan: ${formatCoins(bet)}.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const result = playCoinflip(interaction.guildId, interaction.user.id, choice, bet);
      const embed = buildCoinflipEmbed(result, interaction.user);
      const components = buildCoinflipComponents(bet);

      return interaction.reply({
        embeds: [embed],
        components,
      });
    }
  },
};
