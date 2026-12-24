const { MessageFlags } = require('discord.js');
const {
  HELP_CATEGORIES,
  isStaffMember,
  buildHelpHomeEmbed,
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

    if (selected === 'help_home') {
      const embed = buildHelpHomeEmbed(client, guild, member);
      return interaction.update({
        embeds: [embed],
        components: [buildHelpNavButtons('home', isStaff), buildHelpSelectMenu(isStaff, 'home')],
      });
    }

    const catKey = selected.replace(/^help_cat_/, '');
    const cat = HELP_CATEGORIES[catKey];

    if (!cat) {
      const embed = buildHelpHomeEmbed(client, guild, member);
      return interaction.update({
        embeds: [embed],
        components: [buildHelpNavButtons('home', isStaff), buildHelpSelectMenu(isStaff, 'home')],
      });
    }

    if (cat.staffOnly && !isStaff) {
      return interaction.reply({
        content: '❌ **Akses Ditolak:** Kategori ini khusus untuk Admin & Staf Server.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const embed = buildHelpCategoryEmbed(client, guild, catKey);
    const navRow = buildHelpNavButtons(catKey, isStaff);
    const selectRow = buildHelpSelectMenu(isStaff, catKey);

    return interaction.update({
      embeds: [embed],
      components: [navRow, selectRow],
    });
  },
};
