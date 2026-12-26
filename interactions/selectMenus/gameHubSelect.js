const { EmbedBuilder, MessageFlags } = require('discord.js');
const { getUserStats, formatCoins } = require('../../utils/gameManager.js');
const { createTttGame, buildTttEmbed, buildTttComponents } = require('../../utils/games/tictactoeGame.js');
const { createBlackjackGame, calculateHand, buildBlackjackEmbed, buildBlackjackComponents } = require('../../utils/games/blackjackGame.js');
const { playSlot, buildSlotEmbed, buildSlotComponents } = require('../../utils/games/slotGame.js');
const { buildRpsSoloComponents } = require('../../utils/games/rpsGame.js');
const { createTriviaSession, buildTriviaEmbed, buildTriviaComponents } = require('../../utils/games/triviaGame.js');
const { createGuessGame, buildGuessEmbed, buildGuessComponents } = require('../../utils/games/numberGuessGame.js');
const { buildCoinflipComponents } = require('../../utils/games/coinflipGame.js');
const { createMinesGame, buildMinesPayload } = require('../../utils/games/minesGame.js');
const { createElementalGame, buildElementalPayload } = require('../../utils/games/elementalGame.js');
const { createVaultGame, buildVaultPayload } = require('../../utils/games/vaultGame.js');
const { createHangmanGame, buildHangmanPayload } = require('../../utils/games/hangmanGame.js');
const { createUnoLobby, buildUnoLobbyPayload } = require('../../utils/games/unoGame.js');
const { createBuckshotLobby, buildBuckshotLobbyPayload } = require('../../utils/games/buckshotGame.js');
const { renderTttBoard, renderBlackjackBoard } = require('../../utils/games/gameRenderer.js');
const {
  createReactionGame,
  armReactionTimer,
  buildReactionEmbed,
  buildReactionComponents,
} = require('../../utils/games/reactionGame.js');

async function launchGameByKey(interaction, selected) {
  const userStats = getUserStats(interaction.guildId, interaction.user.id);

  if (selected === 'buckshot') {
    const lobby = createBuckshotLobby(interaction.guildId, interaction.user);
    return interaction.update(buildBuckshotLobbyPayload(lobby));
  }

  if (selected === 'uno') {
    const lobby = createUnoLobby(interaction.guildId, interaction.user);
    return interaction.update(buildUnoLobbyPayload(lobby));
  }

  if (selected === 'hangman') {
    const game = createHangmanGame(interaction.guildId, interaction.user.id);
    return interaction.update(buildHangmanPayload(game));
  }

  if (selected === 'mines') {
    const bet = 50;
    if (userStats.coins < bet) {
      return interaction.reply({
        content: `❌ Koin tidak cukup (${formatCoins(userStats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    const game = createMinesGame(interaction.guildId, interaction.user.id, bet);
    return interaction.update(buildMinesPayload(game));
  }

  if (selected === 'elemental') {
    const bet = 75;
    if (userStats.coins < bet) {
      return interaction.reply({
        content: `❌ Koin tidak cukup (${formatCoins(userStats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    const duel = createElementalGame(interaction.guildId, interaction.user.id, bet);
    return interaction.update(buildElementalPayload(duel));
  }

  if (selected === 'vault') {
    const game = createVaultGame(interaction.guildId, interaction.user.id);
    return interaction.update(buildVaultPayload(game));
  }

  if (selected === 'reaction') {
    const game = createReactionGame(interaction.guildId, interaction.user.id);
    await interaction.update({ embeds: [buildReactionEmbed(game)], components: buildReactionComponents(game) });
    armReactionTimer(game, async (armed) => {
      await interaction.message.edit({
        embeds: [buildReactionEmbed(armed)],
        components: buildReactionComponents(armed),
      }).catch(() => {});
    });
    return;
  }

  if (selected === 'tictactoe') {
    const bet = 50;
    if (userStats.coins < bet) {
      return interaction.reply({
        content: `❌ Koin tidak cukup (${formatCoins(userStats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    const playerX = { id: interaction.user.id, username: interaction.user.username };
    const playerO = { id: interaction.client.user.id, username: 'Bot AI', isBot: true };
    const game = createTttGame(playerX, playerO, interaction.guildId, bet);
    const emb = buildTttEmbed(game).setImage('attachment://ttt-board.png');
    return interaction.update({
      embeds: [emb],
      files: [renderTttBoard(game)],
      attachments: [],
      components: buildTttComponents(game),
    });
  }

  if (selected === 'blackjack') {
    const bet = 100;
    if (userStats.coins < bet) {
      return interaction.reply({
        content: `❌ Koin tidak cukup (${formatCoins(userStats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    const game = createBlackjackGame(interaction.guildId, interaction.user.id, bet);
    const emb = buildBlackjackEmbed(game).setImage('attachment://blackjack-board.png');
    return interaction.update({
      embeds: [emb],
      files: [renderBlackjackBoard(game, calculateHand)],
      attachments: [],
      components: buildBlackjackComponents(game),
    });
  }

  if (selected === 'slot') {
    const bet = 50;
    if (userStats.coins < bet) {
      return interaction.reply({
        content: `❌ Koin tidak cukup (${formatCoins(userStats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    const result = playSlot(interaction.guildId, interaction.user.id, bet);
    return interaction.update({ embeds: [buildSlotEmbed(result, bet, interaction.user)], components: buildSlotComponents(bet) });
  }

  if (selected === 'rps') {
    const bet = 50;
    const embed = new EmbedBuilder()
      .setColor('#38BDF8')
      .setTitle('✊ Suit — Gunting Batu Kertas')
      .setDescription(`Pemain: <@${interaction.user.id}>\nTaruhan: ${formatCoins(bet)}\n\n*Pilih salah satu tombol di bawah ini untuk mengadu pilihan dengan Bot!*`)
      .setFooter({ text: 'Batu kalahkan Gunting, Gunting kalahkan Kertas, Kertas kalahkan Batu' });
    return interaction.update({ embeds: [embed], components: buildRpsSoloComponents(bet) });
  }

  if (selected === 'trivia') {
    const session = createTriviaSession(interaction.guildId, interaction.user.id);
    return interaction.update({ embeds: [buildTriviaEmbed(session)], components: buildTriviaComponents(session) });
  }

  if (selected === 'tebakangka') {
    const bet = 50;
    if (userStats.coins < bet) {
      return interaction.reply({
        content: `❌ Koin tidak cukup (${formatCoins(userStats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    const game = createGuessGame(interaction.guildId, interaction.user.id, bet);
    return interaction.update({ embeds: [buildGuessEmbed(game)], components: buildGuessComponents(game) });
  }

  if (selected === 'coinflip') {
    const bet = 50;
    const embed = new EmbedBuilder()
      .setColor('#38BDF8')
      .setTitle('🪙 Lempar Koin Keberuntungan (Coinflip)')
      .setDescription(`Pemain: <@${interaction.user.id}>\nTaruhan: ${formatCoins(bet)}\n\n*Pilih **Gambar (Heads)** atau **Angka (Tails)** di bawah untuk melempar koin!*`)
      .setFooter({ text: 'Peluang 50:50 yang adil dan transparan!' });
    return interaction.update({ embeds: [embed], components: buildCoinflipComponents(bet) });
  }
}

module.exports = {
  customId: 'game_hub_select',
  launchGameByKey,

  async execute(interaction) {
    return launchGameByKey(interaction, interaction.values[0]);
  },
};
