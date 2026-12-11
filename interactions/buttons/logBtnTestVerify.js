const { MessageFlags } = require('discord.js');
const { LogManager } = require('../../utils/logManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'log_btn_test_verify',

  async execute(interaction) {
    try {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const channel = await LogManager.sendTestLog(interaction.guild, 'verify', interaction.user);

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Tes Log Verifikasi Berhasil!',
            `Pesan simulasi log verifikasi berhasil dikirim ke saluran ${channel}.`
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
