const { MessageFlags } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildTrapWarningEmbed } = require('../../utils/spamTrapManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'sec_btn_send_trap_warning',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    if (!serverConfig.trapChannel) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Channel Belum Dipilih', 'Silakan pilih channel jebakan terlebih dahulu.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const channel =
      interaction.guild.channels.cache.get(serverConfig.trapChannel) ||
      (await interaction.guild.channels.fetch(serverConfig.trapChannel).catch(() => null));
    if (!channel) {
      return interaction.reply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Channel yang dipilih sudah tidak ada atau bot tidak punya akses.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    try {
      // Hapus pesan peringatan lama jika ada agar tidak menumpuk
      if (serverConfig.trapWarningMessageId) {
        const oldMsg = await channel.messages.fetch(serverConfig.trapWarningMessageId).catch(() => null);
        if (oldMsg) await oldMsg.delete().catch(() => {});
      }

      const warningEmbed = buildTrapWarningEmbed(interaction.guild, serverConfig);
      const sentMsg = await channel.send({ embeds: [warningEmbed] });
      await sentMsg.pin().catch(() => {});

      updateServerConfig(interaction.guildId, { trapWarningMessageId: sentMsg.id });

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Pesan Peringatan Terpasang',
            `Pesan peringatan minimalis telah dikirim dan disematkan di ${channel}.`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    } catch (error) {
      console.error('[SEND TRAP WARNING ERROR]', error);
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Gagal Mengirim Pesan',
            `Pastikan bot memiliki izin **Send Messages** dan **Embed Links** di ${channel}.`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
