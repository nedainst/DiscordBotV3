const { MessageFlags } = require('discord.js');
const {
  isMemberStaff,
  buildHelpHome,
  buildHelpCategory,
} = require('../../commands/utility/help.js');

module.exports = {
  customId: [
    'help_btn_home',
    'help_btn_cat',
    // Kompatibilitas tombol pesan /help versi sebelumnya
    'help_nav_home',
    'help_nav_games',
    'help_nav_member',
    'help_nav_apps',
    'help_nav_admin',
  ],

  async execute(interaction) {
    const [baseId, param] = interaction.customId.split('|');
    const isStaff = isMemberStaff(interaction);

    let targetKey = 'home';
    if (baseId === 'help_btn_cat') {
      targetKey = param || 'home';
    } else if (baseId === 'help_nav_games') {
      targetKey = 'games_eco';
    } else if (baseId === 'help_nav_member') {
      targetKey = 'community';
    } else if (baseId === 'help_nav_apps') {
      targetKey = 'apps';
    } else if (baseId === 'help_nav_admin') {
      targetKey = 'admin_setup';
    }

    if (targetKey === 'admin_setup' && !isStaff) {
      return interaction.reply({
        content: '❌ **Akses Ditolak:** Hanya Admin & Staf Server yang dapat membuka panduan setup & moderasi.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const view = targetKey === 'home'
      ? buildHelpHome(interaction, isStaff)
      : buildHelpCategory(interaction, targetKey, isStaff);

    return interaction.update({
      embeds: [view.embed],
      components: view.components,
    });
  },
};
