const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { CONFESSION_CATEGORIES } = require('../../utils/confessionManager.js');
const { buildConfessionDashboard } = require('../../utils/confessionDashboard.js');

module.exports = {
  customId: [
    'confess_select_cat',
    'confess_setup_channel',
    'confess_setup_panel_channel',
    'confess_setup_log',
  ],

  async execute(interaction) {
    const baseId = interaction.customId.split('|')[0];
    const guildId = interaction.guildId;

    // 1. Member memilih kategori menfess dari Panel Publik
    if (baseId === 'confess_select_cat') {
      const cfg = getServerConfig(guildId);
      if (!cfg.confessionEnabled || !cfg.confessionChannel) {
        return interaction.reply({
          content: '⚠️ Fitur Menfess sedang tidak aktif di server ini.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const catKey = interaction.values?.[0] || 'random';
      const cat = CONFESSION_CATEGORIES[catKey] || CONFESSION_CATEGORIES.random;

      const modal = new ModalBuilder()
        .setCustomId(`confess_modal_new|${cat.key}`)
        .setTitle(`${cat.emoji} Menfess: ${cat.label}`.substring(0, 45));

      const recipientInput = new TextInputBuilder()
        .setCustomId('confess_recipient')
        .setLabel('Untuk Siapa? (Opsional)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: Seseorang di voice chat, Admin, atau kosongkan...')
        .setRequired(false)
        .setMaxLength(80);

      const contentInput = new TextInputBuilder()
        .setCustomId('confess_content')
        .setLabel('Isi Pesan Menfess Anonim')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder(cat.desc)
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(1800);

      const imageInput = new TextInputBuilder()
        .setCustomId('confess_image')
        .setLabel('Link Gambar / GIF Langsung (Opsional)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('https://... (atau pakai /confess untuk upload gambar)')
        .setRequired(false)
        .setMaxLength(300);

      modal.addComponents(
        new ActionRowBuilder().addComponents(recipientInput),
        new ActionRowBuilder().addComponents(contentInput),
        new ActionRowBuilder().addComponents(imageInput)
      );

      return interaction.showModal(modal);
    }

    // 2. Admin memilih Channel Feed Menfess di Dashboard Setup
    if (baseId === 'confess_setup_channel') {
      const selectedChannelId = interaction.values?.[0] || null;
      updateServerConfig(guildId, {
        confessionChannel: selectedChannelId,
        confessionEnabled: Boolean(selectedChannelId),
      });

      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    // 3. Admin memilih Channel Khusus Panel Kirim (Terpisah dari Feed)
    if (baseId === 'confess_setup_panel_channel') {
      const selectedPanelId = interaction.values?.[0] || null;
      updateServerConfig(guildId, {
        confessionPanelChannel: selectedPanelId,
        confessionPanelMessageId: null,
      });

      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    // 4. Admin memilih Channel Log Rahasia Staf di Dashboard Setup
    if (baseId === 'confess_setup_log') {
      const selectedLogId = interaction.values?.[0] || null;
      updateServerConfig(guildId, {
        confessionLogChannel: selectedLogId,
      });

      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }
  },
};
