const { MessageFlags } = require('discord.js');
const { LogManager, CATEGORY_META } = require('../../utils/logManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'log_btn_test_active',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const category = parts[1] || 'general';
    const meta = CATEGORY_META[category] || CATEGORY_META.general;

    try {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const channel = await LogManager.sendTestLog(interaction.guild, category, interaction.user);

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            `Uji Coba ${meta.name} Berhasil!`,
            `Pesan simulasi log telah berhasil dikirimkan ke saluran ${channel}. Silakan periksa saluran tersebut untuk memverifikasi tampilan log.`
          ),
        ],
      });
    } catch (err) {
      if (interaction.deferred || interaction.replied) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Gagal Mengirim Pesan Uji Coba',
              `Terjadi kendala saat mengirim pesan log uji coba: ${err.message}`
            ),
          ],
        });
      }
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Gagal Mengirim Pesan Uji Coba',
            `Terjadi kendala saat mengirim pesan log uji coba: ${err.message}`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
