const { MessageFlags } = require('discord.js');
const {
  getUnoGame,
  playCard,
  runBotTurns,
  buildUnoTablePayload,
  buildUnoHandPayload,
} = require('../../utils/games/unoGame.js');

module.exports = {
  customId: 'game_uno_play',

  async execute(interaction) {
    const gameId = interaction.customId.split('|')[1];
    const game = getUnoGame(gameId);
    if (!game) {
      return interaction.reply({
        content: '⏳ Sesi meja UNO ini sudah berakhir. Mulai meja baru dari `/game hub` atau `/game uno`!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const cardId = interaction.values[0];
    const res = playCard(game, interaction.user.id, cardId);
    if (!res.ok) {
      return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
    }

    if (!res.needsColor) {
      runBotTurns(game);
    }

    const isEphemeral = interaction.message?.flags?.has(MessageFlags.Ephemeral);
    if (isEphemeral) {
      if (game.tableMessage) {
        await game.tableMessage.edit(buildUnoTablePayload(game)).catch(() => {});
      }
      const player = game.players.find((p) => p.id === interaction.user.id);
      if (!player || game.status === 'finished') {
        return interaction.update({
          content: '🏁 Match UNO telah selesai! Lihat hasil pemenang di papan meja.',
          embeds: [],
          components: [],
          files: [],
          attachments: [],
        });
      }
      return interaction.update(buildUnoHandPayload(game, player));
    }

    game.tableMessage = interaction.message;
    return interaction.update(buildUnoTablePayload(game));
  },
};
