const {
  isStaffMember,
  buildHelpHomeEmbed,
  buildHelpMemberEmbed,
  buildHelpAdminEmbed,
  buildHelpNavButtons,
  buildHelpSelectMenu,
} = require('../../commands/utility/help.js');

module.exports = {
  customId: ['help_nav_home', 'help_nav_member', 'help_nav_admin'],

  async execute(interaction, client) {
    const customId = interaction.customId;
    const guild = interaction.guild;
    const member = interaction.member;
    const isStaff = isStaffMember(member);

    // Proteksi: Blokir member biasa jika mengklik tombol Admin
    if (customId === 'help_nav_admin' && !isStaff) {
      return interaction.reply({
        content: '❌ **Akses Ditolak:** Anda tidak memiliki izin untuk mengakses panduan khusus Admin & Staf Server.',
        ephemeral: true,
      });
    }

    let embed;
    let currentTab = 'home';

    if (customId === 'help_nav_home') {
      embed = buildHelpHomeEmbed(client, guild, member);
      currentTab = 'home';
    } else if (customId === 'help_nav_member') {
      embed = buildHelpMemberEmbed(client, guild, member);
      currentTab = 'member';
    } else if (customId === 'help_nav_admin') {
      embed = buildHelpAdminEmbed(client, guild, member);
      currentTab = 'admin';
    }

    const navRow = buildHelpNavButtons(currentTab, isStaff);
    const selectRow = buildHelpSelectMenu(isStaff);

    return interaction.update({
      embeds: [embed],
      components: [navRow, selectRow],
    });
  },
};
