const { MessageFlags } = require('discord.js');
const { claimDrop, buildLeaderboardPayload } = require('../../utils/chatDropManager.js');

module.exports = {
  customId: ['chat_drop_claim', 'chat_drop_lb'],

  async execute(interaction) {
    const [baseId, p1, p2] = interaction.customId.split('|');

    if (baseId === 'chat_drop_lb') {
      const sortBy = ['claims', 'coins', 'fastest'].includes(p1) ? p1 : 'claims';
      const payload = buildLeaderboardPayload(
        interaction.guildId,
        interaction.guild?.name || 'Server',
        sortBy,
        interaction.user.id
      );

      // Jika diklik dari dalam pesan leaderboard itu sendiri, update in-place tanpa menumpuk ephemeral baru
      const isAlreadyLeaderboard = interaction.message?.embeds?.[0]?.title?.startsWith('Top Pemburu');
      if (isAlreadyLeaderboard) {
        return interaction.update(payload);
      }

      return interaction.reply({
        ...payload,
        flags: MessageFlags.Ephemeral,
      });
    }

    await claimDrop(p1, interaction, p2 || null);
  },
};
