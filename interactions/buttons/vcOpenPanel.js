const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { buildVoiceControlPayload } = require('../../utils/tempVoicePanel.js');

module.exports = {
  customId: 'vc_btn_open_panel',

  async execute(interaction) {
    const [, channelId, ownerId] = interaction.customId.split('|');

    // Cek apakah yang klik adalah pemilik room atau admin
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    if (interaction.user.id !== ownerId && !isAdmin) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Akses Ditolak',
            `Panel pengaturan room ini **bersifat pribadi** dan hanya dapat dibuka oleh pemilik room (<@${ownerId}>)!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1. Respon seketika dalam < 20ms agar Discord tidak timeout "didn't respond in time"
    await interaction.deferReply({ flags: MessageFlags.Ephemeral }).catch(() => {});

    const channel = interaction.guild?.channels?.cache?.get(channelId) ||
                    (await interaction.client.channels.fetch(channelId).catch(() => null));

    if (!channel) {
      return interaction.editReply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice channel ini sudah tidak ada atau telah dihapus.')],
      });
    }

    // Bangun payload panel kontrol rahasia
    const payload = buildVoiceControlPayload(channel, ownerId);

    // Kirim secara EPHEMERAL
    return interaction.editReply(payload);
  },
};
