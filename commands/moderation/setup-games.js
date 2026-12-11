const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const { buildGameDashboard } = require('../../utils/gameDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-games')
    .setDescription('Buka Panel Pengaturan Game & Pembatasan Saluran Khusus')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction) {
    const dashboard = buildGameDashboard(interaction.guildId, interaction.guild);

    return interaction.reply({
      embeds: [dashboard.embed],
      components: dashboard.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
