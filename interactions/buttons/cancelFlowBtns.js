const { MessageFlags } = require('discord.js');

module.exports = {
  customId: [
    'btn_sug_cancel_flow',
    'btn_giveaway_cancel_flow',
    'btn_report_cancel_flow',
  ],

  async execute(interaction) {
    let type = 'Proses';
    if (interaction.customId.includes('sug')) type = 'Pembuatan saran';
    if (interaction.customId.includes('giveaway')) type = 'Pembuatan giveaway';
    if (interaction.customId.includes('report')) type = 'Pelaporan';

    return interaction.update({
      content: `❌ ${type} dibatalkan.`,
      embeds: [],
      components: [],
    });
  },
};
