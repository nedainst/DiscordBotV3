const {
  isStaffMember,
  buildHelpHomeEmbed,
  buildHelpMemberEmbed,
  buildHelpAdminEmbed,
  buildHelpCategoryEmbed,
  buildHelpNavButtons,
  buildHelpSelectMenu,
} = require('../../commands/utility/help.js');

module.exports = {
  customId: 'help_category_select',

  async execute(interaction, client) {
    const selected = interaction.values[0];
    const guild = interaction.guild;
    const member = interaction.member;
    const isStaff = isStaffMember(member);

    // Proteksi: Blokir member biasa jika memilih kategori admin
    const adminCategories = ['help_admin_all', 'help_moderation', 'help_setup'];
    if (adminCategories.includes(selected) && !isStaff) {
      return interaction.reply({
        content: '❌ **Akses Ditolak:** Anda tidak memiliki izin untuk mengakses panduan khusus Admin & Staf Server.',
        ephemeral: true,
      });
    }

    let embed;
    let currentTab = 'home';

    if (selected === 'help_home') {
      embed = buildHelpHomeEmbed(client, guild, member);
      currentTab = 'home';
    } else if (selected === 'help_member_all') {
      embed = buildHelpMemberEmbed(client, guild, member);
      currentTab = 'member';
    } else if (selected === 'help_admin_all') {
      embed = buildHelpAdminEmbed(client, guild, member);
      currentTab = 'admin';
    } else if (['help_moderation', 'help_setup'].includes(selected)) {
      embed = buildHelpCategoryEmbed(client, guild, selected, member);
      currentTab = 'admin';
    } else {
      embed = buildHelpCategoryEmbed(client, guild, selected, member);
      currentTab = 'member';
    }

    const navRow = buildHelpNavButtons(currentTab, isStaff);
    const selectRow = buildHelpSelectMenu(isStaff);

    return interaction.update({
      embeds: [embed],
      components: [navRow, selectRow],
    });
  },
};
