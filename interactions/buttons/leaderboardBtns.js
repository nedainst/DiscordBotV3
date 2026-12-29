const { MessageFlags } = require('discord.js');
const {
  buildMemberLevelHub,
  buildLeaderboardPayload,
} = require('../../utils/levelManager.js');

module.exports = {
  customId: ['btn_lb_prev', 'btn_lb_next', 'btn_lb_refresh', 'lb_page', 'lvl_view'],

  async execute(interaction) {
    const [baseId, p1, p2] = interaction.customId.split('|');

    // Interactive 4-Tab Profile Hub (Profil | Sumber XP | Achievement | Hadiah Role)
    if (baseId === 'lvl_view') {
      const tab = ['profile', 'sources', 'achievements', 'rewards'].includes(p1) ? p1 : 'profile';
      const targetId = p2 || interaction.user.id;

      const targetMember =
        interaction.guild.members.cache.get(targetId) ||
        (await interaction.guild.members.fetch(targetId).catch(() => null));
      const targetUser =
        targetMember?.user ||
        (await interaction.client.users.fetch(targetId).catch(() => null)) ||
        interaction.user;

      if (targetUser.bot) {
        return interaction.reply({ content: 'Akun bot tidak memiliki profil level.', flags: MessageFlags.Ephemeral });
      }

      const payload = buildMemberLevelHub(interaction.guild, targetUser, targetMember, tab);
      return interaction.update(payload);
    }

    // Leaderboard Pagination & Filter Switcher
    const targetPage = parseInt(p1, 10) || 1;
    const mode = p2 || 'xp';
    const payload = buildLeaderboardPayload(interaction.guild, targetPage, interaction.user.id, mode);
    return interaction.update(payload);
  },
};
