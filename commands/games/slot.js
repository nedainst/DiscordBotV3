const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const {
  playSlot,
  buildSlotEmbed,
  buildSlotComponents,
} = require('../../utils/games/slotGame.js');
const { getUserStats, formatCoins } = require('../../utils/gameManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('slot')
    .setDescription('Putar Mesin Slot Kasino 3-Reel dengan jackpot 50x')
    .addIntegerOption((opt) =>
      opt.setName('taruhan').setDescription('Jumlah koin taruhan (minimal 10)').setMinValue(10).setMaxValue(50000).setRequired(false)
    ),

  async execute(interaction) {
    const bet = interaction.options.getInteger('taruhan') || 50;
    const userStats = getUserStats(interaction.guildId, interaction.user.id);

    if (userStats.coins < bet) {
      return interaction.reply({
        content: `❌ Saldo koin tidak mencukupi (${formatCoins(userStats.coins)}). Taruhan: ${formatCoins(bet)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const result = playSlot(interaction.guildId, interaction.user.id, bet);
    const embed = buildSlotEmbed(result, bet, interaction.user);
    const components = buildSlotComponents(bet);

    return interaction.reply({
      embeds: [embed],
      components,
    });
  },
};
