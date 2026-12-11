const { MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildSuggestionDashboard } = require('../../utils/suggestionDashboard.js');

module.exports = {
  customId: 'sug_features_modal',

  async execute(interaction) {
    const rawThread = interaction.fields.getTextInputValue('txt_sug_auto_thread').trim().toLowerCase();
    const rawDirect = interaction.fields.getTextInputValue('txt_sug_direct_vote').trim().toLowerCase();
    const rawAnon = interaction.fields.getTextInputValue('txt_sug_allow_anon').trim().toLowerCase();
    const rawNotify = interaction.fields.getTextInputValue('txt_sug_notify_dm').trim().toLowerCase();
    const rawThreshold = interaction.fields.getTextInputValue('txt_sug_threshold').trim();

    const isYes = (str) => ['ya', 'yes', 'true', '1', 'aktif', 'enable', 'on'].includes(str);

    const autoThread = isYes(rawThread);
    const directVote = isYes(rawDirect);
    const allowAnon = isYes(rawAnon);
    const notifyAuthor = isYes(rawNotify);
    const threshold = Math.max(1, parseInt(rawThreshold, 10) || 5);

    updateServerConfig(interaction.guildId, {
      suggestionAutoThread: autoThread,
      suggestionDirectVote: directVote,
      suggestionAllowAnonymous: allowAnon,
      suggestionNotifyAuthor: notifyAuthor,
      suggestionUpvoteThreshold: threshold,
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
        await interaction.reply({
          content: '✅ Pengaturan fitur saran berhasil diperbarui!',
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      }
    }
  },
};
