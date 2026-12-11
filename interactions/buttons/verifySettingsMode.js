const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildVerifyDashboard } = require('../../utils/verifyDashboard.js');

const CYCLE = {
  image: 'emoji',
  emoji: 'math',
  math: 'text',
  text: 'direct',
  direct: 'rules',
  rules: 'manual',
  manual: 'image',
};

module.exports = {
  customId: 'verify_cfg_toggle_mode',

  async execute(interaction) {
    const currentConfig = getServerConfig(interaction.guildId);
    const currentMode = currentConfig.verifyMode || 'image';
    const nextMode = CYCLE[currentMode] || 'image';

    updateServerConfig(interaction.guildId, { verifyMode: nextMode });

    const dashboard = buildVerifyDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
