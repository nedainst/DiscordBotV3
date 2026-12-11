const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildHideChannelsDashboard } = require('../../utils/verifyDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'verify_cfg_unlock_all',

  async execute(interaction) {
    const botMember = interaction.guild.members.me;
    if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
      return interaction.reply({
        embeds: [BotEmbed.error('Izin Kurang', 'Bot membutuhkan izin **Manage Channels** untuk mereset izin.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferUpdate();

    try {
      const channels = await interaction.guild.channels.fetch();
      const everyoneRole = interaction.guild.roles.everyone;

      let resetCount = 0;
      for (const [id, channel] of channels) {
        if (!channel || channel.isThread?.() || !channel.permissionOverwrites) continue;

        // Reset izin ViewChannel untuk @everyone
        await channel.permissionOverwrites.edit(everyoneRole, {
          ViewChannel: null,
        }).catch(() => {});

        resetCount++;
        if (resetCount % 3 === 0) {
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      }

      // Nonaktifkan status hide channels
      updateServerConfig(interaction.guildId, { hideChannelsEnabled: false });

      const dashboard = buildHideChannelsDashboard(interaction.guildId, interaction.guild);

      await interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });

      await interaction.followUp({
        embeds: [
          BotEmbed.info(
            'Proteksi Dinonaktifkan',
            'Izin visibilitas channel telah direset. Semua channel server kini dapat dilihat kembali seperti semula.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    } catch (error) {
      console.error('[UNLOCK ALL ERROR]', error);
      await interaction.followUp({
        embeds: [BotEmbed.error('Gagal Reset', 'Terjadi kesalahan teknis saat mereset izin channel.')],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
