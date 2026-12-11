const { MessageFlags } = require('discord.js');
const {
  playCoinflip,
  buildCoinflipEmbed,
  buildCoinflipComponents,
} = require('../../utils/games/coinflipGame.js');
const { getUserStats, formatCoins } = require('../../utils/gameManager.js');

module.exports = {
  customId: 'cf_play',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const choice = parts[1]; // 'heads' or 'tails'
    const bet = parseInt(parts[2], 10) || 50;

    const stats = getUserStats(interaction.guildId, interaction.user.id);
    if (stats.coins < bet) {
      return interaction.reply({
        content: `❌ Koin Anda tidak mencukupi (${formatCoins(stats.coins)}). Taruhan: ${formatCoins(bet)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const result = playCoinflip(interaction.guildId, interaction.user.id, choice, bet);
    const embed = buildCoinflipEmbed(result, interaction.user);
    const components = buildCoinflipComponents(bet);

    return interaction.update({
      embeds: [embed],
      components,
    });
  },
};
