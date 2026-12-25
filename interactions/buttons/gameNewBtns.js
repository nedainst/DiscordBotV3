const { MessageFlags } = require('discord.js');
const { getUserStats, formatCoins } = require('../../utils/gameManager.js');
const {
  createMinesGame,
  getMinesGame,
  revealMinesCell,
  cashoutMinesGame,
  buildMinesEmbed,
  buildMinesComponents,
} = require('../../utils/games/minesGame.js');
const {
  createElementalGame,
  getElementalGame,
  playElementalTurn,
  buildElementalEmbed,
  buildElementalComponents,
} = require('../../utils/games/elementalGame.js');
const {
  createVaultGame,
  getVaultGame,
  inputVaultDigit,
  clearVaultDraft,
  submitVaultGuess,
  buildVaultEmbed,
  buildVaultComponents,
} = require('../../utils/games/vaultGame.js');
const {
  createReactionGame,
  getReactionGame,
  armReactionTimer,
  triggerReactionClick,
  buildReactionEmbed,
  buildReactionComponents,
} = require('../../utils/games/reactionGame.js');

module.exports = {
  customId: [
    'mines_cell',
    'mines_cashout',
    'mines_replay',
    'elem_move',
    'elem_replay',
    'vault_digit',
    'vault_submit',
    'vault_clear',
    'vault_replay',
    'react_shoot',
    'react_replay',
  ],

  async execute(interaction) {
    const [baseId, p1, p2] = interaction.customId.split('|');

    // --- 1. RANJAU BERLIAN (MINES) ---
    if (baseId === 'mines_replay') {
      const bet = Math.max(10, parseInt(p1, 10) || 50);
      const stats = getUserStats(interaction.guildId, interaction.user.id);
      if (stats.coins < bet) {
        return interaction.reply({
          content: `❌ Koin tidak cukup (${formatCoins(stats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
          flags: MessageFlags.Ephemeral,
        });
      }
      const game = createMinesGame(interaction.guildId, interaction.user.id, bet);
      return interaction.update({ embeds: [buildMinesEmbed(game)], components: buildMinesComponents(game) });
    }

    if (baseId === 'mines_cell' || baseId === 'mines_cashout') {
      const game = getMinesGame(p1);
      if (!game) {
        return interaction.reply({ content: '⚠️ Sesi Ranjau Berlian sudah berakhir atau kedaluwarsa.', flags: MessageFlags.Ephemeral });
      }
      if (game.userId !== interaction.user.id) {
        return interaction.reply({ content: '⛔ Ini sesi permainan milik pemain lain!', flags: MessageFlags.Ephemeral });
      }
      if (baseId === 'mines_cell') {
        revealMinesCell(game, parseInt(p2, 10));
      } else {
        cashoutMinesGame(game);
      }
      return interaction.update({ embeds: [buildMinesEmbed(game)], components: buildMinesComponents(game) });
    }

    // --- 2. DUEL ELEMEN ---
    if (baseId === 'elem_replay') {
      const bet = Math.max(10, parseInt(p1, 10) || 75);
      const stats = getUserStats(interaction.guildId, interaction.user.id);
      if (stats.coins < bet) {
        return interaction.reply({
          content: `❌ Koin tidak cukup (${formatCoins(stats.coins)}). Butuh minimal ${formatCoins(bet)}.`,
          flags: MessageFlags.Ephemeral,
        });
      }
      const duel = createElementalGame(interaction.guildId, interaction.user.id, bet);
      return interaction.update({ embeds: [buildElementalEmbed(duel)], components: buildElementalComponents(duel) });
    }

    if (baseId === 'elem_move') {
      const duel = getElementalGame(p1);
      if (!duel) {
        return interaction.reply({ content: '⚠️ Sesi Duel Elemen sudah berakhir atau kedaluwarsa.', flags: MessageFlags.Ephemeral });
      }
      if (duel.userId !== interaction.user.id) {
        return interaction.reply({ content: '⛔ Ini duel milik pemain lain!', flags: MessageFlags.Ephemeral });
      }
      playElementalTurn(duel, p2);
      return interaction.update({ embeds: [buildElementalEmbed(duel)], components: buildElementalComponents(duel) });
    }

    // --- 3. PEMBOBOL BRANKAS (VAULT) ---
    if (baseId === 'vault_replay') {
      const game = createVaultGame(interaction.guildId, interaction.user.id);
      return interaction.update({ embeds: [buildVaultEmbed(game)], components: buildVaultComponents(game) });
    }

    if (baseId === 'vault_digit' || baseId === 'vault_clear' || baseId === 'vault_submit') {
      const game = getVaultGame(p1);
      if (!game) {
        return interaction.reply({ content: '⚠️ Sesi Pembobol Brankas sudah berakhir atau kedaluwarsa.', flags: MessageFlags.Ephemeral });
      }
      if (game.userId !== interaction.user.id) {
        return interaction.reply({ content: '⛔ Ini sesi brankas milik pemain lain!', flags: MessageFlags.Ephemeral });
      }
      if (baseId === 'vault_digit') inputVaultDigit(game, p2);
      else if (baseId === 'vault_clear') clearVaultDraft(game);
      else submitVaultGuess(game);

      return interaction.update({ embeds: [buildVaultEmbed(game)], components: buildVaultComponents(game) });
    }

    // --- 4. REFLEKS KILAT (REACTION) ---
    if (baseId === 'react_replay') {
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

    if (baseId === 'react_shoot') {
      const game = getReactionGame(p1);
      if (!game) {
        return interaction.reply({ content: '⚠️ Sesi Refleks Kilat sudah berakhir.', flags: MessageFlags.Ephemeral });
      }
      if (game.userId !== interaction.user.id) {
        return interaction.reply({ content: '⛔ Ini duel refleks milik pemain lain!', flags: MessageFlags.Ephemeral });
      }
      triggerReactionClick(game);
      return interaction.update({ embeds: [buildReactionEmbed(game)], components: buildReactionComponents(game) });
    }
  },
};
