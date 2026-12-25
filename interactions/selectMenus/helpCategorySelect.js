const { MessageFlags } = require('discord.js');
const {
  HELP_CATEGORIES,
  isMemberStaff,
  buildHelpHome,
  buildHelpCategory,
} = require('../../commands/utility/help.js');

module.exports = {
  customId: ['help_sel_cat', 'help_category_select'],

  async execute(interaction) {
    const rawValue = interaction.values?.[0] || 'home';
    const isStaff = isMemberStaff(interaction);

    if (rawValue === 'home' || rawValue === 'help_home') {
      const home = buildHelpHome(interaction, isStaff);
      return interaction.update({
        embeds: [home.embed],
        components: home.components,
      });
    }

    const catKey = rawValue.replace(/^help_cat_/, '');
    const cat = HELP_CATEGORIES[catKey];

    if (cat?.staffOnly && !isStaff) {
      return interaction.reply({
        content: '❌ **Akses Ditolak:** Kategori ini khusus untuk Admin & Staf Server.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const view = buildHelpCategory(interaction, catKey, isStaff);
    return interaction.update({
      embeds: [view.embed],
      components: view.components,
    });
  },
};
