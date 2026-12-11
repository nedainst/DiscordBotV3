const { MessageFlags } = require('discord.js');
const { LogManager } = require('../../utils/logManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'log_btn_test_join',

  async execute(interaction) {
    try {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const channel = await LogManager.sendTestLog(interaction.guild, 'join', interaction.user);

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Tes Log Masuk Berhasil!',
            `Pesan simulasi log masuk berhasil dikirim ke saluran ${channel}.`
          ),
        ],
      });
    } catch (err) {
      if (interaction.deferred || interaction.replied) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Mengirim Log', err.message)],
        });
      }
      return interaction.reply({
        embeds: [BotEmbed.error('Gagal Mengirim Log', err.message)],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
