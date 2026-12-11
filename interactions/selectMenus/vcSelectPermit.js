const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'vc_select_permit',

  async execute(interaction) {
    // 1. Respon seketika dalam < 20ms agar Discord tidak timeout "didn't respond in time"
    await interaction.deferUpdate().catch(() => {});

    const [, channelId, ownerId] = interaction.customId.split('|');
    const selectedUserIds = interaction.values;

    const channel = interaction.guild?.channels?.cache?.get(channelId) ||
                    (await interaction.client.channels.fetch(channelId).catch(() => null));

    if (!channel) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice channel ini sudah tidak ada atau telah dihapus.')],
        components: [],
      });
    }

    try {
      const validTargets = selectedUserIds.filter((id) => id !== ownerId);
      if (validTargets.length === 0) {
        return interaction.editReply({
          embeds: [BotEmbed.info('Tidak Ada Perubahan', 'Anda memilih diri Anda sendiri.')],
          components: [],
        });
      }

      // Berikan izin ViewChannel, Connect, dan Speak untuk setiap member yang dipilih secara paralel
      await Promise.allSettled(
        validTargets.map((targetUserId) =>
          channel.permissionOverwrites.edit(targetUserId, {
            ViewChannel: true,
            Connect: true,
            Speak: true,
          }).catch(() => {})
        )
      );

      const allowedUsers = validTargets.map((id) => `<@${id}>`);

      const userListStr = allowedUsers.join(', ');

      // Kirim pesan notifikasi di chat voice room
      await channel.send({
        embeds: [
          BotEmbed.success(
            'Akses Diberikan',
            `Pemilik room telah mengizinkan ${userListStr} untuk bergabung ke voice room ini.`
          ),
        ],
      }).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Member Berhasil Diizinkan',
            `Berhasil memberikan izin akses kepada:\n${userListStr}\n\n` +
            `Member tersebut sekarang dapat **melihat** dan **masuk** ke room Anda kapan saja meskipun room sedang dikunci (🔒) atau disembunyikan (🕶️).`
          ),
        ],
        components: [],
      });
    } catch (err) {
      console.error('[VC PERMIT ERROR]', err);
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Gagal Mengizinkan Member',
            'Terjadi kendala saat memperbarui izin saluran. Pastikan bot memiliki izin Manage Channels.'
          ),
        ],
        components: [],
      });
    }
  },
};
