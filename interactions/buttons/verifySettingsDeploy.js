const { MessageFlags } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildVerifyDashboard, generateLivePanel } = require('../../utils/verifyDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'verify_cfg_deploy',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    if (!serverConfig.verifyChannel || !serverConfig.verifyRole) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Konfigurasi Belum Lengkap',
            'Silakan atur Role dan Channel verifikasi terlebih dahulu menggunakan perintah `/verify-settings`!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const channel = interaction.guild.channels.cache.get(serverConfig.verifyChannel);
    if (!channel) {
      return interaction.reply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Channel yang dipilih tidak dapat ditemukan atau bot tidak memiliki izin.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    try {
      await interaction.deferUpdate();

      // Hapus pesan lama jika ada
      if (serverConfig.verifyMessageId) {
        try {
          const oldMsg = await channel.messages.fetch(serverConfig.verifyMessageId).catch(() => null);
          if (oldMsg) await oldMsg.delete().catch(() => {});
        } catch (e) {}
      }

      // Kirim panel baru
      const { embed, components, files } = generateLivePanel(interaction.guildId, interaction.guild);
      const sentMessage = await channel.send({ embeds: [embed], components, files });

      // Simpan ID pesan ke konfigurasi
      updateServerConfig(interaction.guildId, { verifyMessageId: sentMessage.id });

      const dashboard = buildVerifyDashboard(interaction.guildId, interaction.guild);

      await interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });

      await interaction.followUp({
        embeds: [
          BotEmbed.success(
            'Panel Berhasil Dipasang!',
            `Panel verifikasi baru telah berhasil dikirimkan ke channel <#${serverConfig.verifyChannel}>.`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    } catch (error) {
      console.error('[VERIFY DEPLOY ERROR]', error);
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Gagal Mengirim Panel',
            'Pastikan bot memiliki izin **Send Messages**, **Embed Links**, dan **View Channel** di channel tersebut!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
