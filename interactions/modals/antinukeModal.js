const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildAntiNukeDashboard } = require('../../utils/antinukeManager.js');
const { buildAntiRaidDashboard } = require('../../utils/securityDashboard.js');

module.exports = {
  customId: ['antinuke_modal_threshold', 'sec_ar_modal_config'],

  async execute(interaction) {
    if (interaction.customId === 'antinuke_modal_threshold') {
      const chanDel = Math.max(1, Math.min(20, parseInt(interaction.fields.getTextInputValue('limit_chan_del'), 10) || 3));
      const roleDel = Math.max(1, Math.min(20, parseInt(interaction.fields.getTextInputValue('limit_role_del'), 10) || 3));
      const banLimit = Math.max(1, Math.min(20, parseInt(interaction.fields.getTextInputValue('limit_ban'), 10) || 3));
      const kickLimit = Math.max(1, Math.min(20, parseInt(interaction.fields.getTextInputValue('limit_kick'), 10) || 3));
      const windowSec = Math.max(5, Math.min(120, parseInt(interaction.fields.getTextInputValue('limit_window'), 10) || 15));

      const cfg = getServerConfig(interaction.guildId);
      updateServerConfig(interaction.guildId, {
        antiNukeLimits: {
          ...(cfg.antiNukeLimits || {}),
          channelDelete: chanDel,
          roleDelete: roleDel,
          banAdd: banLimit,
          kickMember: kickLimit,
          windowSec,
        },
      });

      const dash = buildAntiNukeDashboard(
        interaction.guildId,
        interaction.guild,
        `Ambang batas diperbarui (${chanDel} ch / ${roleDel} role / ${banLimit} ban / ${kickLimit} kick per ${windowSec}s).`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (interaction.customId === 'sec_ar_modal_config') {
      const minAge = Math.max(0, Math.min(365, parseInt(interaction.fields.getTextInputValue('ar_min_age'), 10) || 0));
      const threshold = Math.max(2, Math.min(50, parseInt(interaction.fields.getTextInputValue('ar_threshold'), 10) || 8));
      const windowSec = Math.max(5, Math.min(120, parseInt(interaction.fields.getTextInputValue('ar_window'), 10) || 15));
      const minTrust = Math.max(0, Math.min(100, parseInt(interaction.fields.getTextInputValue('ar_min_trust'), 10) || 30));

      updateServerConfig(interaction.guildId, {
        antiRaidMinAccountAgeDays: minAge,
        antiRaidJoinThreshold: threshold,
        antiRaidWindowSec: windowSec,
        antiRaidMinTrustScore: minTrust,
      });

      const dash = buildAntiRaidDashboard(
        interaction.guildId,
        interaction.guild,
        `Parameter Anti-Raid disimpan (usia min ${minAge}h, lonjakan ${threshold}/${windowSec}s, trust ${minTrust}%).`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }
  },
};
