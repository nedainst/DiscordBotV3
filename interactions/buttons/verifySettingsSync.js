const { MessageFlags } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const { buildVerifyDashboard, generateLivePanel } = require('../../utils/verifyDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'verify_cfg_sync',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    if (!serverConfig.verifyChannel || !serverConfig.verifyMessageId) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Panel Belum Terpasang', 'Tidak ada pesan panel aktif yang dapat disinkronkan.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const channel = interaction.guild.channels.cache.get(serverConfig.verifyChannel);
    if (!channel) {
      return interaction.reply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Channel tempat panel dipasang sudah tidak dapat diakses.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    try {
      await interaction.deferUpdate();

      const liveMsg = await channel.messages.fetch(serverConfig.verifyMessageId).catch(() => null);
      if (!liveMsg) {
        return interaction.followUp({
          embeds: [
            BotEmbed.error(
              'Pesan Panel Hilang',
              'Pesan panel verifikasi di channel tersebut mungkin sudah terhapus secara manual.'
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const { embed, components, files } = generateLivePanel(interaction.guildId, interaction.guild);
      await liveMsg.edit({ embeds: [embed], components, files, attachments: [] });

      const dashboard = buildVerifyDashboard(interaction.guildId, interaction.guild);
      await interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });

      await interaction.followUp({
        embeds: [
          BotEmbed.success(
            'Sinkronisasi Berhasil',
            `Pesan panel verifikasi di channel <#${serverConfig.verifyChannel}> telah berhasil diperbarui secara langsung!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    } catch (error) {
      console.error('[VERIFY SYNC ERROR]', error);
      return interaction.followUp({
        embeds: [BotEmbed.error('Gagal Sinkronisasi', 'Terjadi kesalahan saat memperbarui pesan di Discord.')],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
