const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-voice')
    .setDescription('Panel Kontrol & Pengaturan Voice Chat Pribadi (Join-To-Create)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addBooleanOption((opt) =>
      opt
        .setName('buat_otomatis')
        .setDescription('Langsung buatkan Kategori dan Channel Hub pembuat voice otomatis')
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('hub_channel')
        .setDescription('Channel Voice yang diklik member untuk membuat room pribadi')
        .addChannelTypes(ChannelType.GuildVoice)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('kategori')
        .setDescription('Kategori tempat room-room baru akan ditempatkan')
        .addChannelTypes(ChannelType.GuildCategory)
        .setRequired(false)
    ),

  async execute(interaction) {
    const autoSetup = interaction.options.getBoolean('buat_otomatis');
    const hubChannel = interaction.options.getChannel('hub_channel');
    const category = interaction.options.getChannel('kategori');

    if (autoSetup) {
      try {
        // Buat Kategori baru
        const newCategory = await interaction.guild.channels.create({
          name: '🔊 VOICE PRIBADI',
          type: ChannelType.GuildCategory,
        });

        // Buat Master Hub Channel di dalam kategori tersebut
        const newHub = await interaction.guild.channels.create({
          name: '➕ Buat Voice Pribadi',
          type: ChannelType.GuildVoice,
          parent: newCategory.id,
        });

        updateServerConfig(interaction.guildId, {
          tempVoiceMasterChannel: newHub.id,
          tempVoiceCategory: newCategory.id,
          tempVoiceEnabled: true,
        });
      } catch (err) {
        console.error('[AUTO SETUP VOICE ERROR]', err);
      }
    } else {
      const updates = {};
      if (hubChannel) {
        updates.tempVoiceMasterChannel = hubChannel.id;
        updates.tempVoiceEnabled = true;
      }
      if (category) {
        updates.tempVoiceCategory = category.id;
      }

      if (Object.keys(updates).length > 0) {
        updateServerConfig(interaction.guildId, updates);
      }
    }

    const dashboard = buildVoiceDashboard(interaction.guildId, interaction.guild);

    await interaction.reply({
      embeds: [dashboard.embed],
      components: dashboard.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
