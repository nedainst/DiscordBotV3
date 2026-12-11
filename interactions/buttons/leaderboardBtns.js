const { buildLeaderboardPayload } = require('../../utils/levelManager.js');

module.exports = {
  customId: ['btn_lb_prev', 'btn_lb_next', 'btn_lb_refresh', 'lb_page'],

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const targetPage = parseInt(parts[1], 10) || 1;

    const payload = buildLeaderboardPayload(
      interaction.guild,
      targetPage,
      interaction.user.id
    );

    await interaction.update(payload);
  },
};
