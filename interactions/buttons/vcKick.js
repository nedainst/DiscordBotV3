const {
  MessageFlags,
  ActionRowBuilder,
  UserSelectMenuBuilder,
  PermissionFlagsBits,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'vc_btn_kick',

  async execute(interaction) {
    const [, channelId, ownerId] = interaction.customId.split('|');

    // Cek pemilik room atau admin
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) || false;
    if (interaction.user.id !== ownerId && !isAdmin) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik voice room ini yang dapat mengeluarkan member!')],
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

    // Tampilkan Dropdown User Select Menu interaktif (User Picker Discord)
    const userSelect = new UserSelectMenuBuilder()
      .setCustomId(`vc_select_kick|${channelId}|${ownerId}`)
      .setPlaceholder('Pilih member yang ingin Anda keluarkan...')
      .setMinValues(1)
      .setMaxValues(1);

    const row = new ActionRowBuilder().addComponents(userSelect);

    return interaction.reply({
      embeds: [
        BotEmbed.warning(
          '🚫 Keluarkan Member dari Voice Room',
          'Pilih akun member dari dropdown pemilih user di bawah ini untuk mengeluarkannya (*disconnect*) dari voice room pribadi Anda:'
        ),
      ],
      components: [row],
      flags: MessageFlags.Ephemeral,
    });
  },
};
