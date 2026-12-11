const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Menghapus sejumlah pesan di channel ini (Purge)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((opt) =>
      opt
        .setName('jumlah')
        .setDescription('Jumlah pesan yang ingin dihapus (1-100)')
        .setMinValue(1)
        .setMaxValue(100)
        .setRequired(true)
    )
    .addUserOption((opt) => opt.setName('target').setDescription('Hanya hapus pesan dari member ini').setRequired(false)),

  async execute(interaction) {
    const amount = interaction.options.getInteger('jumlah');
    const target = interaction.options.getUser('target');

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      const messages = await interaction.channel.messages.fetch({ limit: amount });
      let filtered = messages;

      if (target) {
        filtered = messages.filter((m) => m.author.id === target.id);
      }

      // Filter pesan di bawah 14 hari
      const twoWeeksAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
      const validMessages = filtered.filter((m) => m.createdTimestamp > twoWeeksAgo);

      const deleted = await interaction.channel.bulkDelete(validMessages, true);

      await interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Pesan Dihapus',
            `Berhasil membersihkan **${deleted.size}** pesan${target ? ` dari ${target}` : ''}.\n_(Pesan berusia lebih dari 14 hari tidak dapat dihapus massal oleh Discord)._`
          ),
        ],
      });

      // Kirim Log Moderasi Terpadu
      const { LogManager } = require('../../utils/logManager.js');
      await LogManager.logModeration(interaction.guild, {
        action: 'CLEAR MESSAGES',
        moderator: interaction.user,
        target: target ? target.tag : 'Semua Pengguna',
        reason: `Membersihkan ${deleted.size} pesan di saluran ${interaction.channel}`,
        fields: [{ name: 'Saluran', value: `${interaction.channel}`, inline: true }],
      });
    } catch (error) {
      console.error('[CLEAR ERROR]', error);
      return interaction.editReply({
        embeds: [BotEmbed.error('Gagal Menghapus Pesan', 'Terjadi kesalahan sistem saat mencoba menghapus pesan!')],
      });
    }
  },
};

