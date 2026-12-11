const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  ChannelType,
} = require('discord.js');
const { buildChannelDashboard } = require('../../utils/channelDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('manage-channel')
    .setDescription('Buka panel kontrol interaktif untuk mengelola saluran (lock, nuke, slowmode, hide, edit, dll)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption((opt) =>
      opt
        .setName('saluran')
        .setDescription('Saluran atau kategori yang ingin dikelola (biarkan kosong untuk Overview Server)')
        .addChannelTypes(
          ChannelType.GuildText,
          ChannelType.GuildVoice,
          ChannelType.GuildAnnouncement,
          ChannelType.GuildStageVoice,
          ChannelType.GuildForum,
          ChannelType.GuildCategory
        )
        .setRequired(false)
    ),

  async execute(interaction) {
    // Validasi Izin Eksekutor
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    const canManage = interaction.member?.permissions?.has(PermissionFlagsBits.ManageChannels);

    if (!isOwner && !isAdmin && !canManage) {
      return interaction.reply({
        content: '⛔ **Akses Ditolak:** Anda membutuhkan izin **Manage Channels** atau **Administrator** untuk mengelola saluran ini!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const targetChannel = interaction.options.getChannel('saluran') || null;
    const dashboard = buildChannelDashboard(
      interaction.guildId,
      interaction.guild,
      targetChannel,
      'main'
    );

    return interaction.reply({
      embeds: [dashboard.embed],
      components: dashboard.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
