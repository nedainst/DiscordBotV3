const { SlashCommandBuilder } = require('discord.js');
const { buildQuestsPanel, renderQuestsPanel } = require('../../utils/questDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('quests')
    .setDescription('Lihat misi harian, progres daily streak, dan klaim hadiah koin & XP'),

  async execute(interaction) {
    const member = interaction.member;
    const panel = typeof renderQuestsPanel === 'function'
      ? await renderQuestsPanel(interaction.guild, interaction.user, member)
      : buildQuestsPanel(interaction.guild, interaction.user, member);

    return interaction.reply({
      content: panel.content,
      embeds: panel.embeds || [panel.embed],
      components: panel.components,
    });
  },
};
