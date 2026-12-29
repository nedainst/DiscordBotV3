const { updateServerConfig } = require('../../config/database.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');

module.exports = {
  customId: ['v_setup_modal', 'v_defaults_modal'],

  async execute(interaction) {
    if (interaction.customId === 'v_setup_modal') {
      const title = interaction.fields.getTextInputValue('txt_v_title')?.trim() || null;
      let desc = null;
      try {
        desc = interaction.fields.getTextInputValue('txt_v_desc')?.trim() || null;
      } catch (_) {}
      const footer = interaction.fields.getTextInputValue('txt_v_footer')?.trim() || null;
      const rawColor = interaction.fields.getTextInputValue('txt_v_color')?.trim() || '#2B2D31';
      const color = /^#[0-9A-Fa-f]{6}$/.test(rawColor) ? rawColor.toUpperCase() : '#2B2D31';

      updateServerConfig(interaction.guildId, {
        voicePanelTitle: title,
        voicePanelDesc: desc,
        voicePanelFooter: footer,
        voicePanelColor: color,
      });

      const dashboard = buildVoiceDashboard(interaction.guildId, interaction.guild, 'Tampilan panel Control Deck diperbarui.');
      return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
    }

    if (interaction.customId === 'v_defaults_modal') {
      const defName = interaction.fields.getTextInputValue('txt_v_def_name')?.trim() || 'Room {user}';
      const rawLimit = parseInt(interaction.fields.getTextInputValue('txt_v_def_limit'), 10);
      const rawBitrate = parseInt(interaction.fields.getTextInputValue('txt_v_def_bitrate'), 10);
      const maxBps = interaction.guild.maximumBitrate || 96000;

      const voiceDefaultLimit = Number.isNaN(rawLimit) ? 0 : Math.max(0, Math.min(99, rawLimit));
      const voiceDefaultBitrate = Number.isNaN(rawBitrate)
        ? 64000
        : Math.max(8000, Math.min(maxBps, rawBitrate * 1000));

      updateServerConfig(interaction.guildId, {
        voiceDefaultName: defName.slice(0, 80),
        voiceDefaultLimit,
        voiceDefaultBitrate,
      });

      const dashboard = buildVoiceDashboard(
        interaction.guildId,
        interaction.guild,
        `Default room disimpan: "${defName.slice(0, 40)}" • Limit ${voiceDefaultLimit || 'Bebas'} • ${Math.round(voiceDefaultBitrate / 1000)} kbps.`
      );
      return interaction.update({ embeds: [dashboard.embed], components: dashboard.components });
    }
  },
};
