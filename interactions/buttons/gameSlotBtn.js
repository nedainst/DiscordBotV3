const { MessageFlags } = require('discord.js');
const {
  playSlot,
  buildSlotEmbed,
  buildSlotComponents,
} = require('../../utils/games/slotGame.js');
const { getUserStats, formatCoins } = require('../../utils/gameManager.js');

module.exports = {
  customId: 'slot_spin',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const bet = parseInt(parts[1], 10) || 50;

    const stats = getUserStats(interaction.guildId, interaction.user.id);
    if (stats.coins < bet) {
      return interaction.reply({
        content: `❌ Koin Anda tidak mencukupi untuk memutar slot dengan taruhan ${formatCoins(bet)} (Saldo: ${formatCoins(stats.coins)}). Klaim koin harian di \`/game daily\`!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const result = playSlot(interaction.guildId, interaction.user.id, bet);
    const embed = buildSlotEmbed(result, bet, interaction.user);
    const components = buildSlotComponents(bet);

    return interaction.update({
      embeds: [embed],
      components,
    });
  },
};
