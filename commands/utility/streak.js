const { SlashCommandBuilder } = require('discord.js');
const { buildStreakPanel } = require('../../utils/questDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('streak')
    .setDescription('Lihat status daily streak pribadi atau papan peringkat konsistensi server')
    .addBooleanOption((opt) =>
      opt
        .setName('leaderboard')
        .setDescription('Tampilkan papan peringkat streak seluruh member server (True/False)')
        .setRequired(false)
    ),

  async execute(interaction) {
    const isLeaderboard = interaction.options.getBoolean('leaderboard') || false;
    const panel = buildStreakPanel(interaction.guild, interaction.user, isLeaderboard);

    return interaction.reply({
      embeds: [panel.embed],
      components: panel.components,
    });
  },
};
