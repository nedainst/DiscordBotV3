const { buildModPanel } = require('../../utils/modPanel.js');

module.exports = {
  customId: 'mod_panel_user',

  async execute(interaction) {
    const selectedUserId = interaction.values?.[0];
    const target = selectedUserId
      ? interaction.guild.members.cache.get(selectedUserId) ||
        (await interaction.guild.members.fetch(selectedUserId).catch(() => null))
      : null;

    const panel = await buildModPanel(interaction.guild, interaction.channel, target);
    return interaction.update({
      embeds: [panel.embed],
      components: panel.components,
    });
  },
};
