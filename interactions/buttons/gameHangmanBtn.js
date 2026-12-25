const { MessageFlags } = require('discord.js');
const {
  createHangmanGame,
  getHangmanGame,
  useHangmanHint,
  buildHangmanPayload,
} = require('../../utils/games/hangmanGame.js');

module.exports = {
  customId: ['hangman_hint', 'hangman_replay'],

  async execute(interaction) {
    const [baseId, gameId] = interaction.customId.split('|');

    if (baseId === 'hangman_replay') {
      const game = createHangmanGame(interaction.guildId, interaction.user.id);
      return interaction.update(buildHangmanPayload(game));
    }

    if (baseId === 'hangman_hint') {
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

      const revealed = useHangmanHint(game);
      await interaction.update(buildHangmanPayload(game));
      if (revealed) {
        await interaction.followUp({
          content: `💡 Petunjuk membuka huruf **\`${revealed}\`**!`,
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      }
    }
  },
};
