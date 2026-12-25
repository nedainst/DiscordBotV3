const { MessageFlags } = require('discord.js');
const {
  getHangmanGame,
  guessHangmanLetter,
  buildHangmanPayload,
} = require('../../utils/games/hangmanGame.js');

module.exports = {
  customId: 'hangman_letter',

  async execute(interaction) {
    const [, gameId] = interaction.customId.split('|');
    const game = getHangmanGame(gameId);

    if (!game) {
      return interaction.reply({
        content: '⚠️ Sesi Hangman ini sudah selesai atau kedaluwarsa.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (game.userId !== interaction.user.id) {
      return interaction.reply({
        content: '⛔ Ini sesi Hangman milik pemain lain!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const chosen = interaction.values?.[0];
    guessHangmanLetter(game, chosen);
    return interaction.update(buildHangmanPayload(game));
  },
};
