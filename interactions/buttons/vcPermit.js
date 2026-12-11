const {
  MessageFlags,
  ActionRowBuilder,
  UserSelectMenuBuilder,
  PermissionFlagsBits,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'vc_btn_permit',

  async execute(interaction) {
    const [, channelId, ownerId] = interaction.customId.split('|');

    // Cek pemilik room atau admin
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    if (interaction.user.id !== ownerId && !isAdmin) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik voice room ini yang dapat mengizinkan member masuk!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const channel = interaction.guild?.channels?.cache?.get(channelId) ||
                    (await interaction.client.channels.fetch(channelId).catch(() => null));

    if (!channel) {
      return interaction.reply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice channel ini sudah tidak ada atau telah dihapus.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Buat UserSelectMenu untuk memilih 1 sampai 10 member sekaligus
    const userSelect = new UserSelectMenuBuilder()
      .setCustomId(`vc_select_permit|${channelId}|${ownerId}`)
      .setPlaceholder('Pilih satu atau beberapa teman untuk diizinkan...')
      .setMinValues(1)
      .setMaxValues(10);

    const row = new ActionRowBuilder().addComponents(userSelect);

    return interaction.reply({
      embeds: [
        BotEmbed.info(
          '✅ Izinkan Teman Masuk ke Room',
          'Pilih satu atau beberapa teman dari pemilih akun di bawah ini.\n\n' +
          '• **Akses Khusus:** Member yang Anda pilih akan dapat **melihat (unhide)** dan **bergabung (connect)** ke room ini meskipun room sedang **dikunci (🔒)** atau **disembunyikan (🕶️)**.\n' +
          '• *Anda dapat memilih hingga 10 member sekaligus.*'
        ),
      ],
      components: [row],
      flags: MessageFlags.Ephemeral,
    });
  },
};
