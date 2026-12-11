const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildLeaveDashboard } = require('../../utils/leaveDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-leave')
    .setDescription('Panel Pengaturan Perpisahan (Leave) Member dengan Embed Modern & Foto/GIF Tenor')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('Saluran tempat pesan perpisahan (leave) dikirimkan')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel('channel');

    if (channel) {
      updateServerConfig(interaction.guildId, {
        leaveChannel: channel.id,
        leaveEnabled: true,
      });
    }

    const dashboard = buildLeaveDashboard(interaction.guildId, interaction.guild);

    await interaction.reply({
      embeds: [dashboard.embed],
      components: dashboard.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
