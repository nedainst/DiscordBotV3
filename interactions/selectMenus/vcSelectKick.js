const { MessageFlags } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { syncOwnerDmPanel } = require('../../utils/tempVoicePanel.js');
const { tempVoiceChannels } = require('../../utils/tempVoiceManager.js');

module.exports = {
  customId: 'vc_select_kick',

  async execute(interaction) {
    // 1. Respon seketika dalam < 20ms agar Discord tidak timeout "didn't respond in time"
    await interaction.deferUpdate().catch(() => {});

    const [, channelId, ownerId] = interaction.customId.split('|');
    const targetUserId = interaction.values[0];

    // Validasi: tidak boleh mengeluarkan diri sendiri
    if (targetUserId === interaction.user.id) {
      return interaction.editReply({
        embeds: [BotEmbed.warning('Aksi Tidak Valid', 'Anda tidak dapat mengeluarkan diri Anda sendiri dari voice room!')],
        components: [],
      });
    }

    const channel = interaction.guild?.channels?.cache?.get(channelId) ||
                    (await interaction.client.channels.fetch(channelId).catch(() => null));

    if (!channel) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice channel ini sudah tidak ada atau telah dihapus.')],
        components: [],
      });
    }

    const targetMember = channel.members?.get(targetUserId);
    if (!targetMember) {
      const targetUserObj = await interaction.client.users.fetch(targetUserId).catch(() => null);
      const nameStr = targetUserObj ? `@${targetUserObj.tag}` : `<@${targetUserId}>`;

      return interaction.editReply({
        embeds: [
          BotEmbed.warning(
            'Member Tidak Ada di Room',
            `Member ${nameStr} sedang tidak berada di dalam voice room ini.`
          ),
        ],
        components: [],
      });
    }

    try {
      // Putuskan koneksi voice member dari channel
      await targetMember.voice.disconnect('Dikeluarkan oleh pemilik voice room pribadi.').catch(() => {});

      // Sync ke panel DM di background jika ada
      const vcData = tempVoiceChannels.get(channelId);
      if (vcData?.dmMessageId) {
        syncOwnerDmPanel(interaction.client, ownerId, channel, vcData.dmMessageId).catch(() => {});
      }

      // Kirim pengumuman di chat voice
      await channel.send({
        embeds: [
          BotEmbed.warning(
            '🚫 Member Dikeluarkan',
            `Member ${targetMember} (\`${targetMember.user.tag}\`) telah dikeluarkan dari voice room oleh pemilik room.`
          ),
        ],
      }).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Member Berhasil Dikeluarkan',
            `Berhasil memutuskan koneksi **${targetMember.displayName}** (\`${targetMember.user.tag}\`) dari voice room Anda.`
          ),
        ],
        components: [],
      });
    } catch (err) {
      console.error('[VC KICK ERROR]', err);
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Gagal Mengeluarkan Member',
            'Bot tidak memiliki izin yang cukup (Move Members) untuk memutuskan koneksi member tersebut.'
          ),
        ],
        components: [],
      });
    }
  },
};
