const { MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'v_cfg_delete',

  async execute(interaction) {
    updateServerConfig(interaction.guildId, {
      tempVoiceMasterChannel: null,
      tempVoiceCategory: null,
      tempVoiceEnabled: false,
    });

    const dashboard = buildVoiceDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });

    await interaction.followUp({
      embeds: [
        BotEmbed.info(
          'Fitur Dimatikan',
          'Sistem pembuatan voice chat pribadi telah dinonaktifkan dan konfigurasi direset.'
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
