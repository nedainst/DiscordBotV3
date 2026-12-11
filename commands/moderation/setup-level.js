const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildLevelDashboard } = require('../../utils/levelDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-level')
    .setDescription('Panel Kontrol & Pengaturan Sistem Leveling, Role Rewards, & XP Chat/Voice')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addBooleanOption((opt) =>
      opt
        .setName('aktif')
        .setDescription('Aktifkan atau nonaktifkan sistem leveling server')
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('saluran_pengumuman')
        .setDescription('Saluran khusus untuk mengirim pesan notifikasi naik level')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('mode_pengumuman')
        .setDescription('Tentukan di mana pesan kenaikan level akan dikirimkan')
        .setRequired(false)
        .addChoices(
          { name: '💬 Saluran Tempat Pesan Dikirim (Current)', value: 'current' },
          { name: '📢 Saluran Pengumuman Khusus', value: 'channel' },
          { name: '📩 Pesan Langsung (Direct Message / DM)', value: 'dm' },
          { name: '🔕 Hening (Tanpa Notifikasi)', value: 'none' }
        )
    )
    .addStringOption((opt) =>
      opt
        .setName('format_tampilan')
        .setDescription('Pilih format tampilan pengumuman level up')
        .setRequired(false)
        .addChoices(
          { name: '🖼️ Kartu Canvas Modern (Gambar Grafis Mewah)', value: 'card' },
          { name: '🌟 Discord Rich Embed (Thumbnail & Aksen)', value: 'embed' },
          { name: '📝 Pesan Teks Sederhana', value: 'text' }
        )
    )
    .addBooleanOption((opt) =>
      opt
        .setName('voice_xp')
        .setDescription('Aktifkan perolehan XP saat member aktif di Voice Channel')
        .setRequired(false)
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const aktif = interaction.options.getBoolean('aktif');
    const channel = interaction.options.getChannel('saluran_pengumuman');
    const mode = interaction.options.getString('mode_pengumuman');
    const format = interaction.options.getString('format_tampilan');
    const voiceXp = interaction.options.getBoolean('voice_xp');

    const updates = {};
    if (aktif !== null) updates.levelingEnabled = aktif;
    if (channel) updates.levelingChannel = channel.id;
    if (mode) updates.levelingChannelMode = mode;
    if (format) updates.levelingCardMode = format;
    if (voiceXp !== null) updates.levelingVoiceEnabled = voiceXp;

    if (Object.keys(updates).length > 0) {
      updateServerConfig(interaction.guildId, updates);
    }

    const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);

    await interaction.editReply({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
