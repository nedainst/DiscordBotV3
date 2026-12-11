const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const {
  getGuessGame,
  createGuessGame,
  buildGuessEmbed,
  buildGuessComponents,
} = require('../../utils/games/numberGuessGame.js');
const { recordGame, getUserStats, formatCoins } = require('../../utils/gameManager.js');

module.exports = {
  customId: ['guess_modal_btn', 'guess_giveup', 'guess_again'],

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const action = parts[0];

    // Main Lagi
    if (action === 'guess_again') {
      const bet = parseInt(parts[1], 10) || 50;
      const stats = getUserStats(interaction.guildId, interaction.user.id);
      if (stats.coins < bet) {
        return interaction.reply({
          content: `❌ Koin tidak cukup (${formatCoins(stats.coins)}). Taruhan: ${formatCoins(bet)}.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const newGame = createGuessGame(interaction.guildId, interaction.user.id, bet);
      return interaction.update({
        embeds: [buildGuessEmbed(newGame)],
        components: buildGuessComponents(newGame),
      });
    }

    const gameId = parts[1];
    const game = getGuessGame(gameId);

    if (!game) {
      return interaction.reply({
        content: '⚠️ Sesi permainan tebak angka ini telah kedaluwarsa.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (interaction.user.id !== game.userId) {
      return interaction.reply({
        content: '⛔ Ini bukan permainan Anda!',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Menyerah
    if (action === 'guess_giveup') {
      game.status = 'loss';
      recordGame(game.guildId, game.userId, 'tebakangka', 'loss', -game.bet);

      return interaction.update({
        embeds: [buildGuessEmbed(game)],
        components: buildGuessComponents(game),
      });
    }

    // Buka Modal Input Tebakan
    if (action === 'guess_modal_btn') {
      const modal = new ModalBuilder()
        .setCustomId(`guess_modal_submit|${gameId}`)
        .setTitle(`🔢 Tebak Angka (1-100)`);

      const numberInput = new TextInputBuilder()
        .setCustomId('guess_number_input')
        .setLabel(`Tebakan Angka (Sisa: ${game.attemptsLeft}x)`)
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Ketik angka antara 1 sampai 100...')
        .setRequired(true)
        .setMinLength(1)
        .setMaxLength(3);

      modal.addComponents(new ActionRowBuilder().addComponents(numberInput));
      return interaction.showModal(modal);
    }
  },
};
