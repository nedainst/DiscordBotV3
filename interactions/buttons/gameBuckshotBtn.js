const { MessageFlags, EmbedBuilder } = require('discord.js');
const {
  ITEMS,
  createBuckshotLobby,
  getBuckshotGame,
  deleteBuckshotGame,
  joinBuckshotLobby,
  startBuckshotMatch,
  shootTarget,
  applyHandcuffTarget,
  runBotTurns,
  buildBuckshotLobbyPayload,
  buildBuckshotTablePayload,
} = require('../../utils/games/buckshotGame.js');

module.exports = {
  customId: [
    'game_bs_solo1',
    'game_bs_solo3',
    'game_bs_join',
    'game_bs_start',
    'game_bs_shoot',
    'game_bs_cuff',
    'game_bs_guide',
    'game_bs_leave',
    'game_bs_rematch',
  ],

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const action = parts[0];
    const gameId = parts[1];
    const game = getBuckshotGame(gameId);

    if (!game) {
      return interaction.reply({
        content: '⏳ Sesi Buckshot Roulette ini sudah berakhir. Mulai meja baru lewat `/game buckshot` atau `/game hub`!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'game_bs_guide') {
      const lines = Object.values(ITEMS)
        .map((it) => `${it.emoji} **${it.name}** — ${it.desc}`)
        .join('\n');
      const embed = new EmbedBuilder()
        .setColor('#22C55E')
        .setTitle('📖 Panduan Item & Aturan Buckshot Roulette')
        .setDescription(
          `${lines}\n\n` +
          '**⚡ Aturan Inti:**\n' +
          '• **Tembak Diri Sendiri & BLANK 🔵:** Selamat + dapat **Extra Turn!**\n' +
          '• **Tembak Lawan & LIVE 🔴:** Lawan kena `-1 HP` (atau `-2 HP` jika pakai Gergaji 🪚).\n' +
          '• Saat semua peluru habis, shotgun diisi ulang & semua pemain hidup dapat **+2 item acak**!'
        );
      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    if (action === 'game_bs_solo1' || action === 'game_bs_solo3') {
      if (interaction.user.id !== game.hostId) {
        return interaction.reply({ content: '❌ Hanya Host meja yang bisa memulai mode Solo!', flags: MessageFlags.Ephemeral });
      }
      startBuckshotMatch(game, action === 'game_bs_solo1' ? 'solo1' : 'solo3');
      return interaction.update(buildBuckshotTablePayload(game));
    }

    if (action === 'game_bs_join') {
      const res = joinBuckshotLobby(game, interaction.user);
      if (!res.ok) {
        return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
      }
      return interaction.update(buildBuckshotLobbyPayload(game));
    }

    if (action === 'game_bs_start') {
      if (interaction.user.id !== game.hostId) {
        return interaction.reply({ content: '❌ Hanya Host meja yang bisa memulai match!', flags: MessageFlags.Ephemeral });
      }
      const res = startBuckshotMatch(game, 'multi');
      if (!res.ok) {
        return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
      }
      return interaction.update(buildBuckshotTablePayload(game));
    }

    if (action === 'game_bs_rematch') {
      const fresh = createBuckshotLobby(interaction.guildId, interaction.user);
      deleteBuckshotGame(game.id);
      return interaction.update(buildBuckshotLobbyPayload(fresh));
    }

    const player = game.players.find((p) => p.id === interaction.user.id);
    if (!player) {
      return interaction.reply({ content: '❌ Anda bukan peserta di meja ini.', flags: MessageFlags.Ephemeral });
    }

    if (action === 'game_bs_shoot') {
      const targetId = parts[2];
      const res = shootTarget(game, interaction.user.id, targetId);
      if (!res.ok) {
        return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
      }
      runBotTurns(game);
      return interaction.update(buildBuckshotTablePayload(game));
    }

    if (action === 'game_bs_cuff') {
      const targetId = parts[2];
      const res = applyHandcuffTarget(game, interaction.user.id, targetId);
      if (!res.ok) {
        return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
      }
      return interaction.update(buildBuckshotTablePayload(game));
    }

    if (action === 'game_bs_leave') {
      if (player.hp <= 0) {
        return interaction.reply({ content: 'Anda sudah tereliminasi dari meja ini.', flags: MessageFlags.Ephemeral });
      }
      player.hp = 0;
      game.logs.push(`🏳️ **${player.username}** menyerah dan meninggalkan meja.`);
      const alive = game.players.filter((p) => p.hp > 0);
      if (alive.length <= 1) {
        game.status = 'finished';
        game.winnerId = alive[0]?.id || null;
        game.lastBanner = `${(alive[0]?.username || 'PLAYER').toUpperCase()} MENANG!`;
      } else {
        if (game.players[game.currentIndex]?.id === player.id) {
          let nextIdx = (game.currentIndex + 1) % game.players.length;
          while (game.players[nextIdx].hp <= 0) nextIdx = (nextIdx + 1) % game.players.length;
          game.currentIndex = nextIdx;
        }
        runBotTurns(game);
      }
      return interaction.update(buildBuckshotTablePayload(game));
    }
  },
};
