const { MessageFlags } = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildSuggestionDashboard, generateSuggestionPanel } = require('../../utils/suggestionDashboard.js');
const { getGuildChannel, fetchChannelMessage } = require('../../utils/suggestionManager.js');

module.exports = {
  customId: 'sug_setup_modal',
  async execute(interaction) {
    const title = interaction.fields.getTextInputValue('txt_sug_title');
    const desc = interaction.fields.getTextInputValue('txt_sug_desc');
    const footer = interaction.fields.getTextInputValue('txt_sug_footer');
    const color = interaction.fields.getTextInputValue('txt_sug_color');

    updateServerConfig(interaction.guildId, {
      suggestionTitle: title || undefined,
      suggestionDesc: desc || undefined,
      suggestionFooter: footer || undefined,
      suggestionColor: color || undefined,
    });

    const config = getServerConfig(interaction.guildId);

    const targetFormChannelId = config.suggestionFormChannel || config.suggestionChannel;
    const targetFormMsgId = config.suggestionFormMessageId || config.suggestionMessageId;

    if (targetFormChannelId && targetFormMsgId) {
      const channel = await getGuildChannel(interaction.guild, targetFormChannelId);
      if (channel) {
        const liveMsg = await fetchChannelMessage(channel, targetFormMsgId);
        if (liveMsg) {
          const { embed, components } = generateSuggestionPanel(interaction.guildId, interaction.guild);
          await liveMsg.edit({ embeds: [embed], components }).catch(console.error);
        }
      }
    }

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
          content: '✅ Tampilan Kotak Saran berhasil diperbarui!',
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      }
    }
  },
};
