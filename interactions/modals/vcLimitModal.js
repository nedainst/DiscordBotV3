const { MessageFlags } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { syncOwnerDmPanel } = require('../../utils/tempVoicePanel.js');
const { tempVoiceChannels } = require('../../utils/tempVoiceManager.js');

module.exports = {
  customId: 'vc_modal_limit',

  async execute(interaction) {
    const [, channelId, ownerId] = interaction.customId.split('|');
    const inputStr = interaction.fields.getTextInputValue('limit_input').trim();
    const limitNum = parseInt(inputStr, 10);

    if (isNaN(limitNum) || limitNum < 0 || limitNum > 99) {
      return interaction.reply({
        embeds: [BotEmbed.error('Format Salah', 'Masukkan angka antara 0 (tanpa batas) sampai 99.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferUpdate().catch(() => {});

    const channel = interaction.guild?.channels?.cache?.get(channelId) ||
                    (await interaction.client.channels.fetch(channelId).catch(() => null));

    if (!channel) {
      return interaction.followUp({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice channel ini sudah tidak ada.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    await channel.setUserLimit(limitNum);

    const { updateVoiceControlBanner } = require('../../utils/tempVoicePanel.js');
    const vcData = tempVoiceChannels.get(channelId);
    const effectiveOwnerId = ownerId || vcData?.ownerId || interaction.user.id;

    // 1. Update banner publik
    await updateVoiceControlBanner(channel, effectiveOwnerId, vcData?.bannerMessageId);

    // 2. Sync ke panel DM
    if (vcData?.dmMessageId) {
      await syncOwnerDmPanel(interaction.client, effectiveOwnerId, channel, vcData.dmMessageId);
    }
  },
};
