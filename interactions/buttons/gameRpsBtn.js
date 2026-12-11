const { MessageFlags } = require('discord.js');
const {
  playRpsSolo,
  buildRpsSoloEmbed,
  buildRpsSoloComponents,
} = require('../../utils/games/rpsGame.js');
const { getUserStats, formatCoins } = require('../../utils/gameManager.js');

module.exports = {
  customId: 'rps_play',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const choice = parts[1]; // 'rock', 'paper', 'scissors'
    const bet = parseInt(parts[2], 10) || 50;

    const stats = getUserStats(interaction.guildId, interaction.user.id);
    if (stats.coins < bet) {
      return interaction.reply({
        content: `❌ Koin Anda tidak mencukupi (${formatCoins(stats.coins)}). Taruhan: ${formatCoins(bet)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const result = playRpsSolo(interaction.guildId, interaction.user.id, choice, bet);
    const embed = buildRpsSoloEmbed(result, interaction.user);
    const components = buildRpsSoloComponents(bet);

    return interaction.update({
      embeds: [embed],
      components,
    });
  },
};
