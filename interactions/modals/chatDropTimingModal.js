const { MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildChatDropDashboard } = require('../../utils/chatDropDashboard.js');

module.exports = {
  customId: 'chatdrop_modal_timing',

  async execute(interaction) {
    const rawInterval = parseInt(interaction.fields.getTextInputValue('cd_interval').trim(), 10);
    const rawCooldownMin = parseInt(interaction.fields.getTextInputValue('cd_cooldown_min').trim(), 10);

    if (isNaN(rawInterval) || rawInterval < 10 || rawInterval > 500) {
      return interaction.reply({
        content: '❌ Interval pesan harus berupa angka antara **10 sampai 500**.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (isNaN(rawCooldownMin) || rawCooldownMin < 1 || rawCooldownMin > 120) {
      return interaction.reply({
        content: '❌ Cooldown harus berupa angka antara **1 sampai 120 menit**.',
        flags: MessageFlags.Ephemeral,
      });
    }

    updateServerConfig(interaction.guildId, {
      chatDropInterval: rawInterval,
      chatDropCooldownSec: rawCooldownMin * 60,
    });

    const dash = buildChatDropDashboard(interaction.guildId, interaction.guild);
    return interaction.update({
      embeds: [dash.embed],
      components: dash.components,
    }).catch(async () => {
      await interaction.reply({
        embeds: [dash.embed],
        components: dash.components,
        flags: MessageFlags.Ephemeral,
      });
    });
  },
};
