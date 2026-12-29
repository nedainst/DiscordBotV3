const { MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildSuggestionDashboard } = require('../../utils/suggestionDashboard.js');

module.exports = {
  customId: 'sug_features_modal',

  async execute(interaction) {
    const rawThreshold = interaction.fields.getTextInputValue('txt_sug_threshold').trim();
    const rawCooldown = interaction.fields.getTextInputValue('txt_sug_cooldown').trim();

    const threshold = Math.max(1, Math.min(500, parseInt(rawThreshold, 10) || 5));
    const cooldownSec = Math.max(5, Math.min(3600, parseInt(rawCooldown, 10) || 30));

    updateServerConfig(interaction.guildId, {
      suggestionUpvoteThreshold: threshold,
      suggestionCooldownSec: cooldownSec,
    });

    const dashboard = buildSuggestionDashboard(interaction.guildId, interaction.guild);
    const navRow = interaction.message?.components?.find(
      (row) => row.components[0]?.customId === 'setup_main_menu'
    );
    if (navRow && dashboard.components.length < 5) {
      dashboard.components.unshift(navRow);
    }

    try {
      await interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    } catch {
      if (!interaction.replied && !interaction.deferred) {
        await interaction
          .reply({
            content: `✅ Batas Populer (**${threshold} Upvote**) & Cooldown (**${cooldownSec} detik**) berhasil disimpan!`,
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => {});
      }
    }
  },
};
