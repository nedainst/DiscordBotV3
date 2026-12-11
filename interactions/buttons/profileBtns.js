const { MessageFlags } = require('discord.js');
const {
  buildQuestsPanel,
  buildBadgesPanel,
  buildProfilePanel,
  buildStreakPanel,
} = require('../../utils/questDashboard.js');

module.exports = {
  customId: [
    'profile_view_quests',
    'profile_view_badges',
    'profile_view_streak',
    'profile_refresh',
    'streak_view_leaderboard',
  ],

  async execute(interaction) {
    const [action, targetUserId] = interaction.customId.split('|');
    const guild = interaction.guild;
    const user = interaction.user;

    const targetUser = targetUserId
      ? (await interaction.client.users.fetch(targetUserId).catch(() => user))
      : user;
    const targetMember =
      guild.members.cache.get(targetUser.id) ||
      (await guild.members.fetch(targetUser.id).catch(() => null));

    // 1. Tampilkan Panel Misi Harian
    if (action === 'profile_view_quests') {
      const panel = buildQuestsPanel(guild, user, interaction.member);
      return interaction.update({
        embeds: [panel.embed],
        components: panel.components,
      });
    }

    // 2. Tampilkan Galeri Badges
    if (action === 'profile_view_badges') {
      const panel = buildBadgesPanel(guild, targetUser, targetMember, user.id);
      return interaction.update({
        embeds: [panel.embed],
        components: panel.components,
      });
    }

    // 3. Tampilkan Info Streak Pribadi
    if (action === 'profile_view_streak') {
      const panel = buildStreakPanel(guild, targetUser, false);
      return interaction.update({
        embeds: [panel.embed],
        components: panel.components,
      });
    }

    // 4. Tampilkan Leaderboard Streak Server
    if (action === 'streak_view_leaderboard') {
      const panel = buildStreakPanel(guild, user, true);
      return interaction.update({
        embeds: [panel.embed],
        components: panel.components,
      });
    }

    // 5. Segarkan Tampilan Profil
    if (action === 'profile_refresh') {
      const panel = buildProfilePanel(guild, targetUser, targetMember);
      return interaction.update({
        embeds: [panel.embed],
        components: panel.components,
      });
    }
  },
};
