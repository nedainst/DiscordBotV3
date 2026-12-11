const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const {
  updateVoiceControlBanner,
  syncOwnerDmPanel,
  deleteOldOwnerDmPanel,
} = require('../../utils/tempVoicePanel.js');
const { tempVoiceChannels, saveTempVoiceChannels } = require('../../utils/tempVoiceManager.js');

module.exports = {
  customId: 'vc_select_transfer',

  async execute(interaction) {
    // 1. Respon seketika dalam < 20ms agar Discord tidak timeout "didn't respond in time"
    await interaction.deferUpdate().catch(() => {});

    const [, channelId, oldOwnerId] = interaction.customId.split('|');
    const newOwnerId = interaction.values[0];

    const channel = interaction.guild?.channels?.cache?.get(channelId) ||
                    (await interaction.client.channels.fetch(channelId).catch(() => null));

    if (!channel) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice channel ini sudah tidak ada.')],
        components: [],
      });
    }

    const newOwnerMember = channel.members?.get(newOwnerId);
    if (!newOwnerMember) {
      return interaction.editReply({
        embeds: [BotEmbed.warning('Member Tidak Ditemukan', 'Member tersebut sudah tidak berada di dalam room ini.')],
        components: [],
      });
    }

    try {
      // 1. Berikan permissions ke pemilik baru
      await channel.permissionOverwrites.edit(newOwnerMember, {
        ViewChannel: true,
        ManageChannels: true,
        MoveMembers: true,
        PrioritySpeaker: true,
        Connect: true,
        Speak: true,
      }).catch(() => {});

      // 2. Cabut permission khusus pemilik lama jika ada
      const oldOwnerMember = channel.guild.members.cache.get(oldOwnerId);
      if (oldOwnerMember) {
        await channel.permissionOverwrites.delete(oldOwnerMember.id).catch(() => {});
      }

      const vcData = tempVoiceChannels.get(channelId) || {};

      // 3. HAPUS PANEL DI DM PEMILIK LAMA di background
      if (vcData.dmMessageId) {
        deleteOldOwnerDmPanel(interaction.client, oldOwnerId, vcData.dmMessageId).catch(() => {});
      }

      // 4. KIRIM PANEL BARU KE DM PEMILIK BARU di background
      syncOwnerDmPanel(interaction.client, newOwnerId, channel).then((newDmMessageId) => {
        if (newDmMessageId) {
          const latestData = tempVoiceChannels.get(channelId) || {};
          tempVoiceChannels.set(channelId, {
            ...latestData,
            dmMessageId: newDmMessageId,
          });
          saveTempVoiceChannels();
        }
      }).catch(() => {});

      // 5. Update data tracker di database
      tempVoiceChannels.set(channelId, {
        ...vcData,
        ownerId: newOwnerId,
      });
      saveTempVoiceChannels();

      // 6. Update banner publik di text chat voice channel
      updateVoiceControlBanner(channel, newOwnerId, vcData.bannerMessageId).catch(() => {});

      // 7. Kirim pesan notifikasi publik di chat channel
      await channel.send({
        embeds: [
          BotEmbed.success(
            '👑 Kepemilikan Ditransfer',
            `Status kepemilikan room ini telah diserahkan dari <@${oldOwnerId}> ke ${newOwnerMember}!\n` +
            `Panel kontrol room telah dikirimkan ke DM ${newOwnerMember}.`
          ),
        ],
      }).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Transfer Berhasil',
            `Anda telah berhasil menyerahkan kepemilikan room kepada ${newOwnerMember}.\n` +
            `Panel kontrol telah dihapus dari DM Anda dan dipindahkan ke pemilik baru.`
          ),
        ],
        components: [],
      });
    } catch (err) {
      console.error('[VC TRANSFER ERROR]', err);
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Gagal Mentransfer',
            'Terjadi kendala saat mengubah izin saluran. Pastikan bot memiliki izin Manage Channels.'
          ),
        ],
        components: [],
      });
    }
  },
};
