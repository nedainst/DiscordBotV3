const { MessageFlags } = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildAntiNukeDashboard } = require('../../utils/antinukeManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'antinuke_modal_threshold',

  async execute(interaction) {
    const rawChanDel = interaction.fields.getTextInputValue('limit_chan_del');
    const rawRoleDel = interaction.fields.getTextInputValue('limit_role_del');
    const rawBan = interaction.fields.getTextInputValue('limit_ban');
    const rawKick = interaction.fields.getTextInputValue('limit_kick');
    const rawWindow = interaction.fields.getTextInputValue('limit_window');

    const chanDel = Math.max(1, parseInt(rawChanDel, 10) || 3);
    const roleDel = Math.max(1, parseInt(rawRoleDel, 10) || 3);
    const banLimit = Math.max(1, parseInt(rawBan, 10) || 3);
    const kickLimit = Math.max(1, parseInt(rawKick, 10) || 3);
    const windowSec = Math.max(5, parseInt(rawWindow, 10) || 15);

    const cfg = getServerConfig(interaction.guildId);
    const newLimits = {
      ...(cfg.antiNukeLimits || {}),
      channelDelete: chanDel,
      roleDelete: roleDel,
      banAdd: banLimit,
      kickMember: kickLimit,
      windowSec,
    };

    updateServerConfig(interaction.guildId, { antiNukeLimits: newLimits });

    const dash = buildAntiNukeDashboard(interaction.guildId, interaction.guild);

    return interaction.reply({
      content: '✅ **Batas Ambang Anti-Nuke Berhasil Diperbarui!**',
      embeds: [dash.embed],
      components: dash.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
