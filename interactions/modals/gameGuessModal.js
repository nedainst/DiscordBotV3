const { MessageFlags } = require('discord.js');
const {
  getGuessGame,
  processGuess,
  buildGuessEmbed,
  buildGuessComponents,
} = require('../../utils/games/numberGuessGame.js');

module.exports = {
  customId: 'guess_modal_submit',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const gameId = parts[1];

    const game = getGuessGame(gameId);
    if (!game) {
      return interaction.reply({
        content: '⚠️ Sesi tebak angka ini telah kedaluwarsa.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const rawInput = interaction.fields.getTextInputValue('guess_number_input')?.trim();
    const guessNum = parseInt(rawInput, 10);

    if (isNaN(guessNum) || guessNum < 1 || guessNum > 100) {
      return interaction.reply({
        content: '❌ Harap masukkan angka yang valid antara **1 sampai 100**!',
        flags: MessageFlags.Ephemeral,
      });
    }

    processGuess(game, guessNum);

    const embed = buildGuessEmbed(game);
    const components = buildGuessComponents(game);

    return interaction.update({
      embeds: [embed],
      components,
    });
  },
};
