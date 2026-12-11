const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildWelcomeDashboard } = require('../../utils/welcomeDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-welcome')
    .setDescription('Panel Pengaturan Sambutan (Welcome) Member dengan Embed Modern & Foto/GIF Tenor')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('Saluran tempat pesan sambutan (welcome) dikirimkan')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel('channel');

    if (channel) {
      updateServerConfig(interaction.guildId, {
        welcomeChannel: channel.id,
        welcomeEnabled: true,
      });
    }

    const dashboard = buildWelcomeDashboard(interaction.guildId, interaction.guild);

    await interaction.reply({
      embeds: [dashboard.embed],
      components: dashboard.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
