const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { buildVoiceControlPayload, syncOwnerDmPanel } = require('../../utils/tempVoicePanel.js');
const { tempVoiceChannels } = require('../../utils/tempVoiceManager.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  customId: 'vc_btn_hide',

  async execute(interaction) {
    const [, channelId, ownerId] = interaction.customId.split('|');

    // Cek pemilik room atau admin
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    if (interaction.user.id !== ownerId && !isAdmin) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik voice room ini yang dapat menyembunyikan atau menampilkan room!')],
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

    const guild = channel.guild;
    const everyoneRole = guild.roles.everyone;
    const everyoneOverwrite = channel.permissionOverwrites.cache.get(everyoneRole.id);
    const isHidden = everyoneOverwrite ? everyoneOverwrite.deny.has(PermissionFlagsBits.ViewChannel) : false;

    const serverConfig = getServerConfig(guild.id);

    try {
      // 1. Pastikan pemilik room & bot selalu memiliki izin melihat saluran
      await channel.permissionOverwrites.edit(ownerId, {
        ViewChannel: true,
        Connect: true,
        Speak: true,
        ManageChannels: true,
      }).catch(() => {});

      if (guild.members.me) {
        await channel.permissionOverwrites.edit(guild.members.me.id, {
          ViewChannel: true,
          Connect: true,
          Speak: true,
          ManageChannels: true,
        }).catch(() => {});
      }

      // 2. Toggle visibilitas untuk @everyone
      await channel.permissionOverwrites.edit(everyoneRole, {
        ViewChannel: isHidden ? null : false,
      }).catch(() => {});

      // 3. Jika server memiliki role terverifikasi (verifyRole), kunci/buka juga
      if (serverConfig.verifyRole) {
        const verifyRoleObj = guild.roles.cache.get(serverConfig.verifyRole);
        if (verifyRoleObj) {
          await channel.permissionOverwrites.edit(verifyRoleObj, {
            ViewChannel: isHidden ? null : false,
          }).catch(() => {});
        }
      }

      // 4. Bangun payload baru dengan status terupdate
      const newPayload = buildVoiceControlPayload(channel, ownerId);

      // 5. Update pesan panel di layar secara instan (Tombol & Status langsung berubah!)
      await interaction.editReply(newPayload).catch(() => {});

      // 6. Sync ke panel DM di background
      const vcData = tempVoiceChannels.get(channelId);
      if (vcData?.dmMessageId) {
        syncOwnerDmPanel(interaction.client, ownerId, channel, vcData.dmMessageId).catch(() => {});
      }
    } catch (err) {
      console.error('[VC HIDE ERROR]', err);
    }
  },
};
