const { MessageFlags } = require('discord.js');
const { LogManager } = require('../../utils/logManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'sec_btn_test_log',

  async execute(interaction) {
    try {
      const channel = await LogManager.sendTestLog(interaction.guild, 'general', interaction.user);

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Tes Log Berhasil Dikirim!',
            `Pesan simulasi log audit telah berhasil dikirimkan ke saluran ${channel}. Silakan periksa saluran tersebut!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    } catch (error) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Gagal Mengirim Log',
            `Terjadi kesalahan saat mengirim tes log: ${error.message}`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
