const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildLogSetupDashboard } = require('../../utils/logDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-logs')
    .setDescription('Panel Kontrol & Pengaturan Saluran Audit Log Terpadu & Terpisah (Pro)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((opt) =>
      opt
        .setName('moderasi')
        .setDescription('Saluran khusus tindakan moderasi & keamanan (Ban, Kick, Timeout, Warn, Lockdown)')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('pesan')
        .setDescription('Saluran khusus pencatatan pesan dihapus, diedit, dan purge massal')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('masuk')
        .setDescription('Saluran khusus pencatatan member baru bergabung & deteksi anti-raid')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('keluar')
        .setDescription('Saluran khusus pencatatan member keluar, kick, & ban')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('verifikasi')
        .setDescription('Saluran khusus pencatatan penyelesaian verifikasi member')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('voice')
        .setDescription('Saluran khusus aktivitas voice chat (join, leave, switch, server mute)')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('server')
        .setDescription('Saluran khusus perubahan server, saluran (channel) & peran (role)')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('umum')
        .setDescription('Saluran log umum / fallback master jika channel khusus belum diatur')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    ),

  async execute(interaction) {
    const modChan = interaction.options.getChannel('moderasi');
    const msgChan = interaction.options.getChannel('pesan');
    const joinChan = interaction.options.getChannel('masuk');
    const leaveChan = interaction.options.getChannel('keluar');
    const verifyChan = interaction.options.getChannel('verifikasi');
    const voiceChan = interaction.options.getChannel('voice');
    const serverChan = interaction.options.getChannel('server');
    const genChan = interaction.options.getChannel('umum');

    const updates = {};
    if (modChan) updates.logModChannel = modChan.id;
    if (msgChan) updates.logMsgChannel = msgChan.id;
    if (joinChan) updates.logJoinChannel = joinChan.id;
    if (leaveChan) updates.logLeaveChannel = leaveChan.id;
    if (verifyChan) updates.logVerifyChannel = verifyChan.id;
    if (voiceChan) updates.logVoiceChannel = voiceChan.id;
    if (serverChan) updates.logServerChannel = serverChan.id;
    if (genChan) updates.logChannel = genChan.id;

    if (Object.keys(updates).length > 0) {
      updateServerConfig(interaction.guildId, updates);
    }

    const dashboard = buildLogSetupDashboard(interaction.guildId, interaction.guild, 'general');

    await interaction.reply({
      embeds: [dashboard.embed],
      components: dashboard.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
