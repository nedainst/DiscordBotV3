const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { buildVoiceControlPayload, syncOwnerDmPanel } = require('../../utils/tempVoicePanel.js');
const { tempVoiceChannels } = require('../../utils/tempVoiceManager.js');

module.exports = {
  customId: 'vc_btn_lock',

  async execute(interaction) {
    const [, channelId, ownerId] = interaction.customId.split('|');

    // Cek pemilik room atau admin
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    if (interaction.user.id !== ownerId && !isAdmin) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik voice room ini yang dapat mengunci atau membuka room!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1. Respon seketika dalam < 20ms agar Discord tidak timeout "didn't respond in time"
    await interaction.deferUpdate().catch(() => {});

    const channel = interaction.guild?.channels?.cache?.get(channelId) ||
                    (await interaction.client.channels.fetch(channelId).catch(() => null));

    if (!channel) {
      return interaction.followUp({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice channel ini sudah tidak ada atau telah dihapus.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Periksa status kunci saat ini
    const everyoneRole = channel.guild.roles.everyone;
    const everyoneOverwrite = channel.permissionOverwrites.cache.get(everyoneRole.id);
    const isLocked = everyoneOverwrite ? everyoneOverwrite.deny.has(PermissionFlagsBits.Connect) : false;

    // Toggle kunci di Discord channel
    await channel.permissionOverwrites.edit(everyoneRole, {
      Connect: isLocked ? null : false,
    }).catch((err) => console.error('[LOCK VC ERROR]', err));

    // Bangun payload baru dengan status terupdate
    const newPayload = buildVoiceControlPayload(channel, ownerId);

    // Update pesan panel di layar secara instan (Tombol & Status langsung berubah!)
    await interaction.editReply(newPayload).catch(() => {});

    // Sync ke panel DM secara asynchronous di background
    const vcData = tempVoiceChannels.get(channelId);
    if (vcData?.dmMessageId) {
      syncOwnerDmPanel(interaction.client, ownerId, channel, vcData.dmMessageId).catch(() => {});
    }
  },
};
