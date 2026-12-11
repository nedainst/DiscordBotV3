const { MessageFlags } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const {
  updateVoiceControlBanner,
  syncOwnerDmPanel,
  deleteOldOwnerDmPanel,
} = require('../../utils/tempVoicePanel.js');
const { tempVoiceChannels, saveTempVoiceChannels } = require('../../utils/tempVoiceManager.js');

module.exports = {
  customId: 'vc_btn_claim',

  async execute(interaction) {
    const [, channelId, currentOwnerId] = interaction.customId.split('|');

    const channel = interaction.guild?.channels?.cache?.get(channelId) ||
                    (await interaction.client.channels.fetch(channelId).catch(() => null));
    if (!channel) {
      return interaction.reply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice channel ini sudah tidak ada atau telah dihapus.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Pastikan yang klaim saat ini sedang berada di dalam channel tersebut
    if (interaction.member?.voice?.channelId !== channel.id) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Tidak Di Room', 'Anda harus berada di dalam voice room ini untuk dapat mengklaimnya!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Jika yang mengklik sudah merupakan pemilik room
    if (interaction.user.id === currentOwnerId) {
      return interaction.reply({
        embeds: [BotEmbed.info('Sudah Menjadi Pemilik', 'Anda sudah menjadi pemilik dari voice room ini.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Cek apakah pemilik lama masih ada di dalam channel
    const isOwnerStillInRoom = channel.members.has(currentOwnerId);
    if (isOwnerStillInRoom) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Klaim Ditolak',
            `Pemilik room saat ini (<@${currentOwnerId}>) masih aktif berada di dalam voice room ini. Anda hanya dapat mengklaim room jika pemilik asli telah keluar.`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Pemilik lama sudah tidak ada di room, proses klaim kepemilikan!
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      // 1. Berikan permissions ke pemilik baru & cabut permission pemilik lama secara paralel
      await Promise.all([
        channel.permissionOverwrites.edit(interaction.member, {
          ManageChannels: true,
          MoveMembers: true,
          PrioritySpeaker: true,
          Connect: true,
          Speak: true,
        }),
        channel.permissionOverwrites.delete(currentOwnerId).catch(() => {}),
      ]);

      const vcData = tempVoiceChannels.get(channelId) || {};

      // 2. HAPUS PANEL DARI DM PEMILIK LAMA (Background task)
      if (vcData.dmMessageId) {
        deleteOldOwnerDmPanel(interaction.client, currentOwnerId, vcData.dmMessageId).catch(() => {});
      }

      // 3. KIRIM PANEL BARU KE DM PEMILIK BARU
      const newDmMessageId = await syncOwnerDmPanel(interaction.client, interaction.user.id, channel);

      // 4. Update data tracker di database
      tempVoiceChannels.set(channelId, {
        ...vcData,
        ownerId: interaction.user.id,
        dmMessageId: newDmMessageId,
      });
      saveTempVoiceChannels();

      // 5. Update banner publik di voice text chat & kirim pengumuman
      Promise.allSettled([
        updateVoiceControlBanner(channel, interaction.user.id, vcData.bannerMessageId),
        channel.send({
          embeds: [
            BotEmbed.success(
              '👑 Kepemilikan Room Diklaim!',
              `${interaction.member} telah resmi mengambil alih kepemilikan voice room ini karena pemilik sebelumnya telah meninggalkan room.\n` +
              `Panel kontrol rahasia telah dikirimkan ke DM ${interaction.member}.`
            ),
          ],
        }),
      ]).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Klaim Berhasil!',
            'Selamat! Anda sekarang adalah pemilik resmi dari voice room ini.\n' +
            'Panel kontrol telah dikirimkan ke DM Anda atau dapat dibuka melalui tombol "Buka Panel Kontrol" di chat room ini.'
          ),
        ],
      });
    } catch (err) {
      console.error('[VC CLAIM ERROR]', err);
      return interaction.editReply({
        embeds: [BotEmbed.error('Gagal Mengklaim', 'Terjadi kesalahan sistem saat memproses klaim kepemilikan.')],
      });
    }
  },
};
