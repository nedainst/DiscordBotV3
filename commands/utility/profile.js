const { SlashCommandBuilder } = require('discord.js');
const { buildProfilePanel } = require('../../utils/questDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('profile')
    .setDescription('Lihat profil lengkap member (Level, Koin, Quests, Streak, dan Badges)')
    .addUserOption((opt) =>
      opt
        .setName('user')
        .setDescription('Pilih member yang ingin dilihat profilnya (default: diri sendiri)')
        .setRequired(false)
    ),

  async execute(interaction) {
    const targetUser = interaction.options.getUser('user') || interaction.user;

    if (targetUser.bot) {
      return interaction.reply({
        content: '🤖 Bot Discord tidak memiliki kartu profil aktivitas member.',
        ephemeral: true,
      });
    }

    const targetMember =
      interaction.guild.members.cache.get(targetUser.id) ||
      (await interaction.guild.members.fetch(targetUser.id).catch(() => null));

    const panel = buildProfilePanel(interaction.guild, targetUser, targetMember);

    return interaction.reply({
      embeds: [panel.embed],
      components: panel.components,
    });
  },
};
