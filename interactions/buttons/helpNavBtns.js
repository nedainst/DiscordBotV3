const { MessageFlags } = require('discord.js');
const {
  isStaffMember,
  buildHelpHomeEmbed,
  buildHelpCategoryEmbed,
  buildHelpNavButtons,
  buildHelpSelectMenu,
} = require('../../commands/utility/help.js');

module.exports = {
  customId: ['help_nav_home', 'help_nav_games', 'help_nav_member', 'help_nav_apps', 'help_nav_admin'],

  async execute(interaction, client) {
    const customId = interaction.customId;
    const guild = interaction.guild;
    const member = interaction.member;
    const isStaff = isStaffMember(member);

    if (customId === 'help_nav_admin' && !isStaff) {
      return interaction.reply({
        content: '❌ **Akses Ditolak:** Hanya Admin & Staf Server yang dapat membuka panduan pengaturan & moderasi.',
        flags: MessageFlags.Ephemeral,
      });
    }

    let embed;
    let activeKey = 'home';

    if (customId === 'help_nav_home') {
      embed = buildHelpHomeEmbed(client, guild, member);
      activeKey = 'home';
    } else if (customId === 'help_nav_games') {
      embed = buildHelpCategoryEmbed(client, guild, 'games_eco');
      activeKey = 'games_eco';
    } else if (customId === 'help_nav_member') {
      embed = buildHelpCategoryEmbed(client, guild, 'community');
      activeKey = 'community';
    } else if (customId === 'help_nav_apps') {
      embed = buildHelpCategoryEmbed(client, guild, 'apps');
      activeKey = 'apps';
    } else if (customId === 'help_nav_admin') {
      embed = buildHelpCategoryEmbed(client, guild, 'setup');
      activeKey = 'setup';
    }

    const navRow = buildHelpNavButtons(activeKey, isStaff);
    const selectRow = buildHelpSelectMenu(isStaff, activeKey);

    return interaction.update({
      embeds: [embed],
      components: [navRow, selectRow],
    });
  },
};
