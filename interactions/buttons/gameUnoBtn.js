const { MessageFlags } = require('discord.js');
const {
  createUnoLobby,
  getUnoGame,
  deleteUnoGame,
  joinUnoLobby,
  startUnoMatch,
  chooseWildColor,
  drawCardAction,
  callUno,
  catchUno,
  runBotTurns,
  buildUnoLobbyPayload,
  buildUnoTablePayload,
  buildUnoHandPayload,
} = require('../../utils/games/unoGame.js');

async function syncTableAndReply(interaction, game) {
  const isEphemeral = interaction.message?.flags?.has(MessageFlags.Ephemeral);
  if (isEphemeral) {
    if (game.tableMessage) {
      await game.tableMessage.edit(buildUnoTablePayload(game)).catch(() => {});
    }
    const player = game.players.find((p) => p.id === interaction.user.id);
    if (!player || game.status === 'finished') {
      return interaction.update({
        content: game.status === 'finished' ? '🏁 Match UNO telah selesai! Lihat hasil lengkap di papan meja.' : '✅ Aksi selesai.',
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
}

module.exports = {
  customId: [
    'game_uno_solo1',
    'game_uno_solo3',
    'game_uno_join',
    'game_uno_start',
    'game_uno_hand',
    'game_uno_draw',
    'game_uno_uno',
    'game_uno_catch',
    'game_uno_color',
    'game_uno_leave',
    'game_uno_rematch',
  ],

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const action = parts[0];
    const gameId = parts[1];
    const game = getUnoGame(gameId);

    if (!game) {
      return interaction.reply({
        content: '⏳ Sesi meja UNO ini sudah berakhir. Mulai meja baru dari `/game hub` atau `/game uno`!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'game_uno_solo1' || action === 'game_uno_solo3') {
      if (interaction.user.id !== game.hostId) {
        return interaction.reply({ content: '❌ Hanya Host meja yang bisa memulai mode Solo!', flags: MessageFlags.Ephemeral });
      }
      startUnoMatch(game, action === 'game_uno_solo1' ? 'solo1' : 'solo3');
      game.tableMessage = interaction.message;
      return interaction.update(buildUnoTablePayload(game));
    }

    if (action === 'game_uno_join') {
      const res = joinUnoLobby(game, interaction.user);
      if (!res.ok) {
        return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
      }
      return interaction.update(buildUnoLobbyPayload(game));
    }

    if (action === 'game_uno_start') {
      if (interaction.user.id !== game.hostId) {
        return interaction.reply({ content: '❌ Hanya Host meja yang bisa memulai match!', flags: MessageFlags.Ephemeral });
      }
      const res = startUnoMatch(game, 'multi');
      if (!res.ok) {
        return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
      }
      game.tableMessage = interaction.message;
      return interaction.update(buildUnoTablePayload(game));
    }

    if (action === 'game_uno_rematch') {
      const fresh = createUnoLobby(interaction.guildId, interaction.user);
      deleteUnoGame(game.id);
      return interaction.update(buildUnoLobbyPayload(fresh));
    }

    const player = game.players.find((p) => p.id === interaction.user.id);
    if (!player) {
      return interaction.reply({ content: '❌ Anda bukan peserta di meja UNO ini.', flags: MessageFlags.Ephemeral });
    }

    if (action === 'game_uno_hand') {
      game.tableMessage = interaction.message;
      return interaction.reply({
        ...buildUnoHandPayload(game, player),
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'game_uno_draw') {
      const res = drawCardAction(game, interaction.user.id);
      if (!res.ok) {
        return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
      }
      if (!res.playableDrawn) {
        runBotTurns(game);
      }
      return syncTableAndReply(interaction, game);
    }

    if (action === 'game_uno_color') {
      const chosenColor = parts[2];
      const res = chooseWildColor(game, interaction.user.id, chosenColor);
      if (!res.ok) {
        return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
      }
      runBotTurns(game);
      return syncTableAndReply(interaction, game);
    }

    if (action === 'game_uno_uno') {
      const res = callUno(game, interaction.user.id);
      if (!res.ok) {
        return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
      }
      return syncTableAndReply(interaction, game);
    }

    if (action === 'game_uno_catch') {
      const res = catchUno(game, interaction.user.id);
      if (!res.ok) {
        return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
      }
      return syncTableAndReply(interaction, game);
    }

    if (action === 'game_uno_leave') {
      if (!game.isMultiplayer) {
        game.status = 'finished';
        const bot = game.players.find((p) => p.isBot);
        game.winnerId = bot ? bot.id : null;
        game.logs.push(`🏳️ **${player.username}** menyerah dari meja UNO.`);
        return syncTableAndReply(interaction, game);
      }

      // Multiplayer leave: remove player and adjust turn index
      const idx = game.players.findIndex((p) => p.id === interaction.user.id);
      if (idx !== -1) {
        game.players.splice(idx, 1);
        game.logs.push(`🚪 **${player.username}** meninggalkan meja UNO.`);
        if (game.players.length <= 1) {
          game.status = 'finished';
          game.winnerId = game.players[0]?.id || null;
        } else {
          game.currentIndex = game.currentIndex % game.players.length;
          runBotTurns(game);
        }
      }
      return syncTableAndReply(interaction, game);
    }
  },
};
