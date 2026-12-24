const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildChatDropDashboard } = require('../../utils/chatDropDashboard.js');
const { spawnChatDrop } = require('../../utils/chatDropManager.js');

module.exports = {
  customId: ['chatdrop_btn_toggle', 'chatdrop_btn_timing', 'chatdrop_btn_allchan', 'chatdrop_btn_spawn'],

  async execute(interaction) {
    const id = interaction.customId;
    const guildId = interaction.guildId;
    const cfg = getServerConfig(guildId);

    if (id === 'chatdrop_btn_toggle') {
      updateServerConfig(guildId, { chatDropEnabled: !cfg.chatDropEnabled });
      const dash = buildChatDropDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (id === 'chatdrop_btn_allchan') {
      updateServerConfig(guildId, { chatDropChannels: [] });
      const dash = buildChatDropDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (id === 'chatdrop_btn_timing') {
      const modal = new ModalBuilder()
        .setCustomId('chatdrop_modal_timing')
        .setTitle('⚙️ Atur Interval & Cooldown Chat Drop');

      const intervalInput = new TextInputBuilder()
        .setCustomId('cd_interval')
        .setLabel('Interval Pesan Sebelum Drop (10 - 500)')
        .setStyle(TextInputStyle.Short)
        .setValue(String(cfg.chatDropInterval || 35))
        .setRequired(true);

      const cooldownInput = new TextInputBuilder()
        .setCustomId('cd_cooldown_min')
        .setLabel('Cooldown Antar Drop dalam Menit (1 - 120)')
        .setStyle(TextInputStyle.Short)
        .setValue(String(Math.max(1, Math.round((cfg.chatDropCooldownSec || 600) / 60))))
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(intervalInput),
        new ActionRowBuilder().addComponents(cooldownInput)
      );

      return interaction.showModal(modal);
    }

    if (id === 'chatdrop_btn_spawn') {
      await interaction.reply({
        content: '🎁 Menjatuhkan 1 peti harta karun tes di channel ini...',
        flags: MessageFlags.Ephemeral,
      });
      await spawnChatDrop(interaction.channel, guildId, 60);
    }
  },
};
