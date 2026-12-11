const {
  MessageFlags,
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');
const botConfig = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('lockdown')
    .setDescription('Mengunci saluran teks darurat agar member biasa tidak dapat mengirim pesan')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption((opt) =>
      opt
        .setName('saluran')
        .setDescription('Saluran yang ingin dikunci (biarkan kosong untuk saluran saat ini)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('alasan')
        .setDescription('Alasan penguncian saluran (misal: Serangan spam, investigasi admin)')
        .setRequired(false)
    ),

  async execute(interaction) {
    const targetChannel = interaction.options.getChannel('saluran') || interaction.channel;
    const reason = interaction.options.getString('alasan') || 'Situasi darurat / Pengamanan server';

    const botMember = interaction.guild.members.me;
    if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
      return interaction.reply({
        embeds: [BotEmbed.error('Izin Tidak Cukup', 'Bot memerlukan izin **Manage Channels** untuk mengunci saluran!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    try {
      // Kunci izin @everyone
      const everyoneRole = interaction.guild.roles.everyone;
      await targetChannel.permissionOverwrites.edit(
        everyoneRole,
        {
          SendMessages: false,
          AddReactions: false,
          CreatePublicThreads: false,
          CreatePrivateThreads: false,
        },
        { reason: `LOCKDOWN: ${reason} | Moderator: ${interaction.user.tag}` }
      );

      // Kirim banner pengumuman darurat di channel yang dikunci
      const alertEmbed = new EmbedBuilder()
        .setColor(botConfig.colors.danger)
        .setTitle('🔒 SALURAN DIKUNCI SEMENTARA (LOCKDOWN)')
        .setDescription(
          `Saluran ini telah dikunci sementara oleh pihak Moderator.\n\n` +
          `• **Alasan:** ${reason}\n` +
          `• **Petugas:** ${interaction.user}\n\n` +
          `*Seluruh izin pengiriman pesan dan reaksi dinonaktifkan sementara hingga situasi terkendali.*`
        )
        .setFooter({ text: 'Sistem Keamanan Server' })
        .setTimestamp();

      await targetChannel.send({ embeds: [alertEmbed] }).catch(() => {});

      await interaction.reply({
        embeds: [
          BotEmbed.success(
            'Saluran Berhasil Dikunci',
            `Saluran ${targetChannel} telah berhasil dikunci (**Lockdown**).\n**Alasan:** ${reason}`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });

      // Kirim Log Keamanan
      const config = getServerConfig(interaction.guildId);
      if (config.logChannel) {
        const logChan = interaction.guild.channels.cache.get(config.logChannel);
        if (logChan) {
          logChan.send({
            embeds: [
              BotEmbed.modLog(
                'LOCKDOWN',
                interaction.user,
                targetChannel,
                reason,
                [{ name: 'Saluran Terkunci', value: `${targetChannel}`, inline: true }],
                interaction.guild
              ),
            ],
          }).catch(() => {});
        }
      }
    } catch (err) {
      console.error('[LOCKDOWN ERROR]', err);
      return interaction.reply({
        embeds: [BotEmbed.error('Gagal Mengunci Saluran', `Terjadi kesalahan teknis: ${err.message}`)],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
