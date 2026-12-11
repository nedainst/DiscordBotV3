const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildSecurityDashboard } = require('../../utils/securityDashboard.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-security')
    .setDescription('Panel Kontrol & Pengaturan Sistem Keamanan serta Log Server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((opt) =>
      opt
        .setName('log_channel')
        .setDescription('Channel tempat pencatatan audit log server')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt.setName('anti_invite').setDescription('Aktifkan/Nonaktifkan filter link invite Discord lain').setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt.setName('anti_spam').setDescription('Aktifkan/Nonaktifkan filter spam pesan cepat berulang').setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt.setName('anti_raid').setDescription('Aktifkan/Nonaktifkan proteksi akun baru (<3 hari)').setRequired(false)
    ),

  async execute(interaction) {
    const logChannel = interaction.options.getChannel('log_channel');
    const antiInvite = interaction.options.getBoolean('anti_invite');
    const antiSpam = interaction.options.getBoolean('anti_spam');
    const antiRaid = interaction.options.getBoolean('anti_raid');

    const updates = {};
    if (logChannel) updates.logChannel = logChannel.id;
    if (antiInvite !== null) updates.antiInvite = antiInvite;
    if (antiSpam !== null) updates.antiSpam = antiSpam;
    if (antiRaid !== null) updates.antiRaid = antiRaid;

    if (Object.keys(updates).length > 0) {
      updateServerConfig(interaction.guildId, updates);
    }

    const dashboard = buildSecurityDashboard(interaction.guildId, interaction.guild);

    await interaction.reply({
      embeds: [dashboard.embed],
      components: dashboard.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
