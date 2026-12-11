const { MessageFlags } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { updateVoiceControlBanner, syncOwnerDmPanel } = require('../../utils/tempVoicePanel.js');
const { tempVoiceChannels } = require('../../utils/tempVoiceManager.js');

module.exports = {
  customId: 'vc_modal_rename',

  async execute(interaction) {
    const [, channelId, ownerId] = interaction.customId.split('|');
    const newName = interaction.fields.getTextInputValue('name_input').trim();

    await interaction.deferUpdate().catch(() => {});

    const channel = interaction.guild?.channels?.cache?.get(channelId) ||
                    (await interaction.client.channels.fetch(channelId).catch(() => null));

    if (!channel) {
      return interaction.followUp({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice channel ini sudah tidak ada.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    try {
      await channel.setName(newName);

      const vcData = tempVoiceChannels.get(channelId);
      const effectiveOwnerId = ownerId || vcData?.ownerId || interaction.user.id;

      // 1. Update banner publik di text chat voice channel
      await updateVoiceControlBanner(channel, effectiveOwnerId, vcData?.bannerMessageId);

      // 2. Sync ke panel DM owner jika ada
      if (vcData?.dmMessageId) {
        await syncOwnerDmPanel(interaction.client, effectiveOwnerId, channel, vcData.dmMessageId);
      }
    } catch (err) {
      console.error('[RENAME VC ERROR]', err);
      return interaction.followUp({
        embeds: [
          BotEmbed.error('Gagal Mengubah Nama', 'Discord membatasi perubahan nama channel maksimal 2 kali per 10 menit (Rate Limit). Silakan coba lagi beberapa saat lagi.'),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
