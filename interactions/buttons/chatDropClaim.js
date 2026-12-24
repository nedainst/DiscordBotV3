const { MessageFlags } = require('discord.js');
const { claimDrop, buildLeaderboardEmbed } = require('../../utils/chatDropManager.js');

module.exports = {
  customId: ['chat_drop_claim', 'chat_drop_lb'],

  async execute(interaction) {
    const [baseId, dropId, chosenKey] = interaction.customId.split('|');

    if (baseId === 'chat_drop_lb') {
      const embed = buildLeaderboardEmbed(interaction.guildId, interaction.guild?.name || 'Server');
      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    await claimDrop(dropId, interaction, chosenKey || null);
  },
};
