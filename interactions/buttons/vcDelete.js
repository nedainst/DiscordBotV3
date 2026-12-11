const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { deleteOldOwnerDmPanel } = require('../../utils/tempVoicePanel.js');
const { tempVoiceChannels, saveTempVoiceChannels } = require('../../utils/tempVoiceManager.js');

module.exports = {
  customId: 'vc_btn_delete',

  async execute(interaction) {
    const [, channelId, ownerId] = interaction.customId.split('|');

    // Cek pemilik room atau admin
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) || false;
    if (interaction.user.id !== ownerId && !isAdmin) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik voice room ini yang dapat menutup room!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Defer reply secepatnya untuk mencegah interaksi kedaluwarsa (Code 10062)
    await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});

    const channel = interaction.guild?.channels?.cache?.get(channelId) ||
                    (await interaction.client.channels.fetch(channelId).catch(() => null));
    if (!channel) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice channel ini sudah tidak ada atau telah dihapus.')],
      });
    }

    try {
      await interaction.editReply({
        embeds: [BotEmbed.info('Menutup Room', 'Voice room ini sedang dihapus oleh pemiliknya...')],
      });

      const vcData = tempVoiceChannels.get(channelId);
      if (vcData?.dmMessageId) {
        await deleteOldOwnerDmPanel(interaction.client, ownerId, vcData.dmMessageId).catch(() => {});
      }

      // Hapus dari data tracker
      tempVoiceChannels.delete(channelId);
      saveTempVoiceChannels();

      // Hapus channel langsung
      await channel.delete('Ditutup langsung oleh pemilik room.').catch(() => {});
    } catch (err) {
      console.error('[VC DELETE ERROR]', err);
    }
  },
};
