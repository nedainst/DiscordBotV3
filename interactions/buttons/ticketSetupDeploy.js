const { MessageFlags } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildTicketDashboard, generateTicketPanel } = require('../../utils/ticketDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'ticket_cfg_deploy',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    if (!serverConfig.ticketPanelChannel) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Saluran Belum Dipilih',
            'Silakan pilih saluran penempatan panel terlebih dahulu pada menu dropdown di atas!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const channel = interaction.guild.channels.cache.get(serverConfig.ticketPanelChannel);
    if (!channel) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Saluran Tidak Ditemukan',
            'Saluran yang dipilih tidak dapat ditemukan atau bot tidak memiliki izin mengaksesnya.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    try {
      await interaction.deferUpdate();

      // Hapus pesan panel lama jika ada agar saluran tetap rapi
      if (serverConfig.ticketMessageId) {
        try {
          const oldMsg = await channel.messages.fetch(serverConfig.ticketMessageId).catch(() => null);
          if (oldMsg) await oldMsg.delete().catch(() => {});
        } catch (e) {}
      }

      // Kirim panel tiket baru
      const { embed, components } = generateTicketPanel(interaction.guildId, interaction.guild);
      const sentMessage = await channel.send({ embeds: [embed], components });

      // Simpan ID pesan panel ke database
      updateServerConfig(interaction.guildId, { ticketMessageId: sentMessage.id });

      const dashboard = buildTicketDashboard(interaction.guildId, interaction.guild);

      await interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });

      await interaction.followUp({
        embeds: [
          BotEmbed.success(
            'Panel Tiket Berhasil Dipasang!',
            `Panel tiket interaktif telah berhasil dipasang di saluran ${channel}.\n` +
            `Anggota sekarang dapat membuka tiket bantuan melalui tombol dan modal interaktif.`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    } catch (error) {
      console.error('[TICKET DEPLOY ERROR]', error);
      return interaction.followUp({
        embeds: [
          BotEmbed.error(
            'Gagal Mengirim Panel',
            `Terjadi kendala saat mengirim panel ke ${channel}: ${error.message}. Pastikan bot memiliki izin **Send Messages**, **Embed Links**, dan **View Channel**!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
