const {
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getUserStats, formatCoins } = require('../gameManager.js');

function getGamerTitle(wins) {
  if (wins >= 100) return '👑 Arcade Legend';
  if (wins >= 50) return '⚡ Grandmaster';
  if (wins >= 25) return '🔥 Pro Player';
  if (wins >= 10) return '🎯 Challenger';
  return '🌱 Rookie';
}

function buildArcadeHub(guildId, user) {
  const stats = getUserStats(guildId, user.id);
  const totalPlayed = (stats.wins || 0) + (stats.losses || 0) + (stats.draws || 0);
  const winRate = totalPlayed > 0 ? Math.round((stats.wins / totalPlayed) * 100) : 0;
  const title = getGamerTitle(stats.wins || 0);

  const embed = new EmbedBuilder()
    .setColor('#F43F5E')
    .setTitle('🕹️ Silhouette Arcade Lounge 2.0')
    .setDescription(
      `Selamat datang di arena game interaktif, **${user.displayName || user.username}**!\n` +
      'Pilih langsung dari **14 mini-game interaktif** di dropdown bawah, atau klik **🎲 Game Acak** untuk kejutan!\n\n' +
      `**👤 Profil Pemain (${title}):**\n` +
      `• 💰 **Saldo:** ${formatCoins(stats.coins)} • 📊 **Win Rate:** \`${winRate}%\` (\`${stats.wins}W/${stats.losses}L\`)\n` +
      `• 🔥 **Win Streak:** \`${stats.streak}x\` *(Rekor: \`${stats.highestStreak}x\`)*`
    )
    .addFields(
      {
        name: '✨ Game Visual & Antimainstream (Baru!)',
        value:
          '• 🔫 **Buckshot Roulette** — Shotgun 12-Gauge ala Steam (2–4 Pemain), 7 item asli & CRT visual!\n' +
          '• 🃏 **UNO Card Arena** — 108 kartu resmi, visual meja & kartu HD, Stacking `+2/+4`, Solo vs Bot & Multiplayer!\n' +
          '• 🪢 **Hangman** — Tebak kata dengan papan visual & keyboard A–Z real-time!\n' +
          '• 💣 **Ranjau Berlian** — Grid 4×4 *push-your-luck*, buka 💎 & cashout sebelum kena 💣!\n' +
          '• 🃏 **Duel Elemen** — Pertarungan taktis 4 elemen + Perisai melawan Boss AI!\n' +
          '• 🔐 **Pembobol Brankas** — Deduksi kode 4 digit ala Mastermind (`🟩🟨⬛`)!\n' +
          '• ⚡ **Refleks Kilat** — Uji kecepatan reaksi milidetik + jebakan *False Start*!',
        inline: false,
      },
      {
        name: '🕹️ Game Klasik Favorit',
        value:
          '⚔️ Tic-Tac-Toe • 🃏 Blackjack 21 • 🎰 Slot 50x • ✊ Suit (RPS) • 🧠 Trivia • 🔢 Tebak Angka • 🪙 Coinflip',
        inline: false,
      }
    )
    .setThumbnail(user.displayAvatarURL({ dynamic: true }))
    .setFooter({ text: 'Semua game 100% pakai tombol interaktif • Pilih game di dropdown bawah!' })
    .setTimestamp();

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('game_hub_select')
    .setPlaceholder('🎮 Pilih 1 dari 14 permainan untuk langsung mulai...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('✨ Buckshot Roulette (2-4 Pemain)')
        .setValue('buckshot')
        .setDescription('Shotgun 12-Gauge ala Steam dengan 7 item asli, Live/Blank & Multiplayer!')
        .setEmoji('🔫'),
      new StringSelectMenuOptionBuilder()
        .setLabel('✨ UNO Card Arena (108 Kartu Visual)')
        .setValue('uno')
        .setDescription('Main UNO asli vs Bot atau Multiplayer 2-4 orang + Stacking +2/+4')
        .setEmoji('🃏'),
      new StringSelectMenuOptionBuilder()
        .setLabel('✨ Hangman (Tebak Kata Visual)')
        .setValue('hangman')
        .setDescription('Tebak kata rahasia dengan papan gambar & keyboard A-Z interaktif')
        .setEmoji('🪢'),
      new StringSelectMenuOptionBuilder()
        .setLabel('✨ Ranjau Berlian (Mines Cashout)')
        .setValue('mines')
        .setDescription('Buka kotak berlian 4x4, naikkan multiplier & cashout sebelum bom!')
        .setEmoji('💣'),
      new StringSelectMenuOptionBuilder()
        .setLabel('✨ Duel Elemen (Boss RPG)')
        .setValue('elemental')
        .setDescription('Taktik 4 elemen + Perisai melawan Boss AI berhadiah 1.6x koin')
        .setEmoji('🔥'),
      new StringSelectMenuOptionBuilder()
        .setLabel('✨ Pembobol Brankas (Cipher Vault)')
        .setValue('vault')
        .setDescription('Pecahkan 4 digit kode rahasia (1-6) dalam 6 percobaan')
        .setEmoji('🔐'),
      new StringSelectMenuOptionBuilder()
        .setLabel('✨ Refleks Kilat (Quick Draw)')
        .setValue('reaction')
        .setDescription('Uji kecepatan refleks milidetik & hindari jebakan False Start')
        .setEmoji('⚡'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Tic-Tac-Toe (XOX)')
        .setValue('tictactoe')
        .setDescription('Duel papan 3x3 melawan Bot AI')
        .setEmoji('⚔️'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Blackjack 21')
        .setValue('blackjack')
        .setDescription('Kartu kasino 21 melawan Dealer Bot')
        .setEmoji('🃏'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Mesin Slot Klasik')
        .setValue('slot')
        .setDescription('Putar reel 3 kolom dengan jackpot hingga 50x')
        .setEmoji('🎰'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Gunting Batu Kertas (Suit)')
        .setValue('rps')
        .setDescription('Adu insting cepat Batu, Gunting, atau Kertas')
        .setEmoji('✊'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Kuis Trivia Asah Otak')
        .setValue('trivia')
        .setDescription('Jawab kuis pilihan ganda berhadiah koin')
        .setEmoji('🧠'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Tebak Angka 1-100')
        .setValue('tebakangka')
        .setDescription('Cari angka rahasia dalam 7 kesempatan')
        .setEmoji('🔢'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Lempar Koin (Coinflip)')
        .setValue('coinflip')
        .setDescription('Tebak Gambar atau Angka peluang 50:50')
        .setEmoji('🪙')
    );

  const rowButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('game_hub_random')
      .setLabel('Game Acak')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🎲'),
    new ButtonBuilder()
      .setCustomId('game_hub_daily')
      .setLabel('Klaim Harian')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🎁'),
    new ButtonBuilder()
      .setCustomId('game_hub_leaderboard')
      .setLabel('Peringkat')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🏆'),
    new ButtonBuilder()
      .setCustomId('game_hub_profile')
      .setLabel('Statistik')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('📊'),
    new ButtonBuilder()
      .setCustomId('game_hub_fun')
      .setLabel('Party & Fun')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🎉')
  );

  return {
    embed,
    components: [new ActionRowBuilder().addComponents(selectMenu), rowButtons],
  };
}

module.exports = {
  buildArcadeHub,
};
