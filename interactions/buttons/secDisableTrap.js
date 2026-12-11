const { MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildTrapChannelDashboard } = require('../../utils/securityDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'sec_btn_disable_trap',

  async execute(interaction) {
    updateServerConfig(interaction.guildId, { trapChannelEnabled: false });

    const dashboard = buildTrapChannelDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });

    await interaction.followUp({
      embeds: [
        BotEmbed.info(
          'Trap Auto-Kick Dinonaktifkan',
          'Fitur trap auto-kick telah dinonaktifkan. Pengiriman pesan di channel tersebut tidak akan memicu kick lagi.'
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
