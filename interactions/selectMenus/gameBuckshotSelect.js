const { MessageFlags } = require('discord.js');
const {
  getBuckshotGame,
  useItem,
  buildBuckshotTablePayload,
} = require('../../utils/games/buckshotGame.js');

module.exports = {
  customId: 'game_bs_item',

  async execute(interaction) {
    const gameId = interaction.customId.split('|')[1];
    const game = getBuckshotGame(gameId);
    if (!game) {
      return interaction.reply({
        content: '⏳ Sesi Buckshot Roulette ini sudah berakhir.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const itemKey = interaction.values[0];
    const res = useItem(game, interaction.user.id, itemKey);
    if (!res.ok) {
      return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
    }

    await interaction.update(buildBuckshotTablePayload(game));

    // Magnifying Glass & Burner Phone deliver their intel privately so opponents can't peek!
    if (res.secretMessage) {
      return interaction.followUp({
        content: res.secretMessage,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
