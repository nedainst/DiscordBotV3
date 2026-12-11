const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const {
  createPanel,
  buildStudioDashboard,
} = require('../../utils/reactionRoleManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-reactionrole')
    .setDescription('Panel Kontrol & Studio Desain Reaction Roles (Tombol, Menu & Emoji)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('Saluran tempat panel reaction role akan dipasang')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('judul')
        .setDescription('Judul utama panel embed')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('mode')
        .setDescription('Tampilan komponen role')
        .addChoices(
          { name: '🔘 Tombol Interaktif (Button Roles - Rekomendasi)', value: 'button' },
          { name: '🔽 Menu Dropdown (Select Menu Roles)', value: 'menu' },
          { name: '✨ Reaksi Emoji Klasik (Emoji Reactions)', value: 'reaction' }
        )
        .setRequired(false)
    ),

  async execute(interaction, client) {
    const targetChannel = interaction.options.getChannel('channel') || interaction.channel;
    const title = interaction.options.getString('judul') || '🎭 Ambil Role Server';
    const mode = interaction.options.getString('mode') || 'button';

    const panel = createPanel(interaction.guildId, {
      channelId: targetChannel.id,
      title,
      description: 'Pilih role yang Anda inginkan di bawah ini untuk mendapatkan notifikasi dan akses saluran khusus.',
      mode,
      type: 'toggle',
      color: '#5865F2',
    });

    const { studioEmbed, previewEmbed, components } = buildStudioDashboard(panel, interaction.guild);

    return interaction.reply({
      embeds: [studioEmbed, previewEmbed],
      components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
