const {
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { getUserStats, formatCoins } = require('../gameManager.js');

function buildArcadeHub(guildId, user, client) {
  const stats = getUserStats(guildId, user.id);

  const embed = new EmbedBuilder()
    .setColor('#F43F5E')
    .setTitle('🕹️ Arcade Center & Game Lounge Server')
    .setDescription(
      `Selamat datang di arena mini-game interaktif **${user.displayName || user.username}**!\n` +
      `Mainkan berbagai permainan seru, kumpulkan koin kemenangan, dan jadilah juara nomor satu di papan peringkat server!\n\n` +
      `**👤 Informasi Pemain Anda:**\n` +
      `• 💰 **Saldo Koin:** ${formatCoins(stats.coins)}\n` +
      `• 🏆 **Total Kemenangan:** \`${stats.wins}x Menang\` • Sesi Kalah: \`${stats.losses}x\`\n` +
      `• 🔥 **Win Streak:** \`${stats.streak}\` (Rekor Tertinggi: \`${stats.highestStreak}\`)\n\n` +
      `**🎮 Daftar Permainan yang Tersedia:**\n` +
      `• ⚔️ **Tic-Tac-Toe** — Duel strategi XOX 3x3 vs Bot atau tantang teman!\n` +
      `• 🃏 **Blackjack 21** — Adu kartu kasino klasik mendekati 21 vs Dealer Bot!\n` +
      `• 🎰 **Mesin Slot** — Putar reel keberuntungan dengan multiplier hingga 50x!\n` +
      `• ✊ **Gunting Batu Kertas** — Suit adu insting cepat berhadiah koin!\n` +
      `• 🧠 **Kuis Trivia** — Uji wawasan umum, game & anime dengan pilihan ganda!\n` +
      `• 🔢 **Tebak Angka** — Cari angka rahasia 1-100 dalam 7 kesempatan!\n` +
      `• 🪙 **Lempar Koin** — Tebak Gambar atau Angka dengan peluang 50:50!`
    )
    .setThumbnail(user.displayAvatarURL({ dynamic: true }))
    .setFooter({ text: 'Pilih permainan pada menu dropdown di bawah untuk langsung mulai!' })
    .setTimestamp();

  // Menu Dropdown Pilihan Game
  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('game_hub_select')
    .setPlaceholder('🎮 Pilih Permainan yang Ingin Dimainkan...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Tic-Tac-Toe (XOX)')
        .setValue('tictactoe')
        .setDescription('Duel papan 3x3 melawan Bot')
        .setEmoji('⚔️'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Blackjack 21')
        .setValue('blackjack')
        .setDescription('Kartu kasino 21 melawan Dealer Bot')
        .setEmoji('🃏'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Mesin Slot Klasik')
        .setValue('slot')
        .setDescription('Putar reel 3 kolom dengan jackpot 50x')
        .setEmoji('🎰'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Gunting Batu Kertas (Suit)')
        .setValue('rps')
        .setDescription('Adu pilihan suit Batu, Gunting, atau Kertas')
        .setEmoji('✊'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Kuis Trivia Asah Otak')
        .setValue('trivia')
        .setDescription('Jawab kuis berhadiah koin')
        .setEmoji('🧠'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Tebak Angka 1-100')
        .setValue('tebakangka')
        .setDescription('Tebak angka rahasia dalam 7 kali kesempatan')
        .setEmoji('🔢'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Lempar Koin (Coinflip)')
        .setValue('coinflip')
        .setDescription('Tebak Gambar atau Angka')
        .setEmoji('🪙')
    );

  const rowMenu = new ActionRowBuilder().addComponents(selectMenu);

  // Tombol Aksi Arcade
  const rowButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('game_hub_daily')
      .setLabel('Klaim Harian (+500 Koin)')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🎁'),
    new ButtonBuilder()
      .setCustomId('game_hub_leaderboard')
      .setLabel('Papan Peringkat')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🏆'),
    new ButtonBuilder()
      .setCustomId('game_hub_profile')
      .setLabel('Statistik Saya')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('📊')
  );

  return {
    embed,
    components: [rowMenu, rowButtons],
  };
}

module.exports = {
  buildArcadeHub,
};
