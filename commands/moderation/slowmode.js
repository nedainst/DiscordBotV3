const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Mengatur jeda waktu pengiriman pesan (slowmode) di channel ini')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addIntegerOption((opt) =>
      opt
        .setName('detik')
        .setDescription('Durasi jeda antar pesan dalam detik (0 untuk mematikan slowmode, maks 21600 detik)')
        .setMinValue(0)
        .setMaxValue(21600)
        .setRequired(true)
    ),

  async execute(interaction) {
    const seconds = interaction.options.getInteger('detik');

    try {
      await interaction.channel.setRateLimitPerUser(seconds);

      if (seconds === 0) {
        return interaction.reply({
          embeds: [BotEmbed.success('Slowmode Dinonaktifkan', 'Member sekarang dapat mengirim pesan tanpa jeda waktu.')],
        });
      }

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Slowmode Diaktifkan',
            `Jeda waktu pengiriman pesan di channel ini telah diatur ke **${seconds} detik** per member.`
          ),
        ],
      });
    } catch (error) {
      console.error('[SLOWMODE ERROR]', error);
      return interaction.reply({
        embeds: [BotEmbed.error('Gagal Mengatur Slowmode', 'Bot tidak memiliki izin yang cukup untuk mengedit channel ini!')],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};

