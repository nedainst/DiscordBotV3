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
  buildCoinflipComponents,
} = require('../../utils/games/coinflipGame.js');
const { getUserStats, formatCoins } = require('../../utils/gameManager.js');
const { EmbedBuilder } = require('discord.js');

module.exports = {
  customId: 'game_hub_select',

  async execute(interaction) {
    const selected = interaction.values[0];
    const userStats = getUserStats(interaction.guildId, interaction.user.id);

    // 1. TIC-TAC-TOE
    if (selected === 'tictactoe') {
      const bet = 50;
      if (userStats.coins < bet) {
        return interaction.reply({
          content: `❌ Koin tidak cukup (${formatCoins(userStats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
          ephemeral: true,
        });
      }

      const playerX = { id: interaction.user.id, username: interaction.user.username };
      const playerO = { id: interaction.client.user.id, username: 'Bot AI', isBot: true };
      const game = createTttGame(playerX, playerO, interaction.guildId, bet);

      return interaction.update({
        embeds: [buildTttEmbed(game)],
        components: buildTttComponents(game),
      });
    }

    // 2. BLACKJACK
    if (selected === 'blackjack') {
      const bet = 100;
      if (userStats.coins < bet) {
        return interaction.reply({
          content: `❌ Koin tidak cukup (${formatCoins(userStats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
          ephemeral: true,
        });
      }

      const game = createBlackjackGame(interaction.guildId, interaction.user.id, bet);
      return interaction.update({
        embeds: [buildBlackjackEmbed(game)],
        components: buildBlackjackComponents(game),
      });
    }

    // 3. MESIN SLOT
    if (selected === 'slot') {
      const bet = 50;
      if (userStats.coins < bet) {
        return interaction.reply({
          content: `❌ Koin tidak cukup (${formatCoins(userStats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
          ephemeral: true,
        });
      }

      const result = playSlot(interaction.guildId, interaction.user.id, bet);
      return interaction.update({
        embeds: [buildSlotEmbed(result, bet, interaction.user)],
        components: buildSlotComponents(bet),
      });
    }

    // 4. RPS (SUIT)
    if (selected === 'rps') {
      const bet = 50;
      const embed = new EmbedBuilder()
        .setColor('#38BDF8')
        .setTitle('✊ Suit — Gunting Batu Kertas')
        .setDescription(
          `Pemain: <@${interaction.user.id}>\n` +
          `Taruhan: ${formatCoins(bet)}\n\n` +
          `*Pilih salah satu tombol di bawah ini untuk mengadu pilihan dengan Bot!*`
        )
        .setFooter({ text: 'Batu kalahkan Gunting, Gunting kalahkan Kertas, Kertas kalahkan Batu' });

      return interaction.update({
        embeds: [embed],
        components: buildRpsSoloComponents(bet),
      });
    }

    // 5. TRIVIA
    if (selected === 'trivia') {
      const session = createTriviaSession(interaction.guildId, interaction.user.id);
      return interaction.update({
        embeds: [buildTriviaEmbed(session)],
        components: buildTriviaComponents(session),
      });
    }

    // 6. TEBAK ANGKA
    if (selected === 'tebakangka') {
      const bet = 50;
      if (userStats.coins < bet) {
        return interaction.reply({
          content: `❌ Koin tidak cukup (${formatCoins(userStats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
          ephemeral: true,
        });
      }

      const game = createGuessGame(interaction.guildId, interaction.user.id, bet);
      return interaction.update({
        embeds: [buildGuessEmbed(game)],
        components: buildGuessComponents(game),
      });
    }

    // 7. COINFLIP
    if (selected === 'coinflip') {
      const bet = 50;
      const embed = new EmbedBuilder()
        .setColor('#38BDF8')
        .setTitle('🪙 Lempar Koin Keberuntungan (Coinflip)')
        .setDescription(
          `Pemain: <@${interaction.user.id}>\n` +
          `Taruhan: ${formatCoins(bet)}\n\n` +
          `*Pilih **Gambar (Heads)** atau **Angka (Tails)** di bawah untuk melempar koin!*`
        )
        .setFooter({ text: 'Peluang 50:50 yang adil dan transparan!' });

      return interaction.update({
        embeds: [embed],
        components: buildCoinflipComponents(bet),
      });
    }
  },
};
