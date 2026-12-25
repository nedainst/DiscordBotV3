const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const { buildModPanel } = require('../../utils/modPanel.js');

module.exports = {
  moduleName: 'moderation',
  data: new SlashCommandBuilder()
    .setName('mod')
    .setDescription('🛡️ Buka Pusat Kendali Moderasi (Warn, Timeout, Kick, Ban, Clear, Slowmode, Lock)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt
        .setName('target')
        .setDescription('Langsung pilih member target (opsional — bisa juga dipilih di menu)')
        .setRequired(false)
    ),

  async execute(interaction) {
    const targetUser = interaction.options.getUser('target');
    const targetMember = targetUser
      ? interaction.guild.members.cache.get(targetUser.id) ||
        (await interaction.guild.members.fetch(targetUser.id).catch(() => null))
      : null;

    const panel = await buildModPanel(interaction.guild, interaction.channel, targetMember);
    return interaction.reply({
      embeds: [panel.embed],
      components: panel.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
