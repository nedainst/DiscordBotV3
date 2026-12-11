const { MessageFlags } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildVerifyDashboard } = require('../../utils/verifyDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'verify_cfg_delete',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    if (serverConfig.verifyChannel && serverConfig.verifyMessageId) {
      const channel = interaction.guild.channels.cache.get(serverConfig.verifyChannel);
      if (channel) {
        try {
          const oldMsg = await channel.messages.fetch(serverConfig.verifyMessageId).catch(() => null);
          if (oldMsg) await oldMsg.delete().catch(() => {});
        } catch (e) {}
      }
    }

    // Reset status pesan panel aktif
    updateServerConfig(interaction.guildId, { verifyMessageId: null });

    const dashboard = buildVerifyDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });

    await interaction.followUp({
      embeds: [
        BotEmbed.info(
          'Panel Dinonaktifkan',
          'Pesan panel verifikasi telah dihapus dari channel dan status sistem telah dinonaktifkan.'
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
