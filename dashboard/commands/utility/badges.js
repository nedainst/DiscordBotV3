const { SlashCommandBuilder } = require('discord.js');
const { buildBadgesPanel } = require('../../utils/questDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('badges')
    .setDescription('Lihat galeri lencana prestasi & pasang lencana favorit ke profil')
    .addUserOption((opt) =>
      opt
        .setName('user')
        .setDescription('Pilih member yang ingin dilihat lencananya (default: diri sendiri)')
        .setRequired(false)
    ),

  async execute(interaction) {
    const targetUser = interaction.options.getUser('user') || interaction.user;

    if (targetUser.bot) {
      return interaction.reply({
        content: '🤖 Bot Discord tidak memiliki lencana prestasi.',
        ephemeral: true,
      });
    }

    const targetMember =
      interaction.guild.members.cache.get(targetUser.id) ||
      (await interaction.guild.members.fetch(targetUser.id).catch(() => null));

    const panel = buildBadgesPanel(
      interaction.guild,
      targetUser,
      targetMember,
      interaction.user.id
    );

    return interaction.reply({
      embeds: [panel.embed],
      components: panel.components,
    });
  },
};
