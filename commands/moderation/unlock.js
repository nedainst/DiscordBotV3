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
    .setName('unlock')
    .setDescription('Membuka kembali saluran yang sebelumnya dikunci (Lockdown)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addChannelOption((opt) =>
      opt
        .setName('saluran')
        .setDescription('Saluran yang ingin dibuka kuncinya (biarkan kosong untuk saluran saat ini)')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('alasan')
        .setDescription('Alasan pembukaan kunci saluran')
        .setRequired(false)
    ),

  async execute(interaction) {
    const targetChannel = interaction.options.getChannel('saluran') || interaction.channel;
    const reason = interaction.options.getString('alasan') || 'Situasi telah kondusif / Kembali normal';

    const botMember = interaction.guild.members.me;
    if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
      return interaction.reply({
        embeds: [BotEmbed.error('Izin Tidak Cukup', 'Bot memerlukan izin **Manage Channels** untuk membuka kunci saluran!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    try {
      // Buka kembali izin @everyone
      const everyoneRole = interaction.guild.roles.everyone;
      await targetChannel.permissionOverwrites.edit(
        everyoneRole,
        {
          SendMessages: null,
          AddReactions: null,
          CreatePublicThreads: null,
          CreatePrivateThreads: null,
        },
        { reason: `UNLOCK: ${reason} | Moderator: ${interaction.user.tag}` }
      );

      // Kirim banner pengumuman di channel yang dibuka
      const unlockEmbed = new EmbedBuilder()
        .setColor(botConfig.colors.success)
        .setTitle('🔓 SALURAN TELAH DIBUKA KEMBALI')
        .setDescription(
          `Penguncian saluran ini telah dicabut oleh pihak Moderator.\n\n` +
          `• **Keterangan:** ${reason}\n` +
          `• **Petugas:** ${interaction.user}\n\n` +
          `*Member dipersilakan melanjutkan percakapan dengan tetap menaati peraturan server yang berlaku.*`
        )
        .setFooter({ text: 'Sistem Keamanan Server' })
        .setTimestamp();

      await targetChannel.send({ embeds: [unlockEmbed] }).catch(() => {});

      await interaction.reply({
        embeds: [
          BotEmbed.success(
            'Saluran Berhasil Dibuka',
            `Kunci saluran ${targetChannel} telah berhasil dibuka kembali (**Unlocked**).\n**Alasan:** ${reason}`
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
                'UNLOCK',
                interaction.user,
                targetChannel,
                reason,
                [{ name: 'Saluran Terbuka', value: `${targetChannel}`, inline: true }],
                interaction.guild
              ),
            ],
          }).catch(() => {});
        }
      }
    } catch (err) {
      console.error('[UNLOCK ERROR]', err);
      return interaction.reply({
        embeds: [BotEmbed.error('Gagal Membuka Saluran', `Terjadi kesalahan teknis: ${err.message}`)],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
