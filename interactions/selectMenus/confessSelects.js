const { MessageFlags } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const {
  CONFESSION_CATEGORIES,
  getOrCreateDraft,
  updateDraft,
  buildConfessionComposer,
} = require('../../utils/confessionManager.js');
const { buildConfessionDashboard } = require('../../utils/confessionDashboard.js');

module.exports = {
  customId: [
    'confess_select_cat',
    'confess_draft_tag',
    'confess_draft_cat',
    'confess_setup_channel',
    'confess_setup_panel_channel',
    'confess_setup_log',
  ],

  async execute(interaction) {
    const baseId = interaction.customId.split('|')[0];
    const guildId = interaction.guildId;

    // 1. Member memilih kategori dari Panel Publik -> buka Studio Menfess (dengan User Tag Picker)
    if (baseId === 'confess_select_cat') {
      const cfg = getServerConfig(guildId);
      if (!cfg.confessionEnabled || !cfg.confessionChannel) {
        return interaction.reply({
          content: '⚠️ Fitur Menfess sedang tidak aktif di server ini.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const catKey = interaction.values?.[0] || 'random';
      const draft = getOrCreateDraft(guildId, interaction.user.id, catKey);
      const composer = buildConfessionComposer(guildId, interaction.user.id, draft);

      return interaction.reply({
        embeds: [composer.embed],
        components: composer.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Member memilih target member untuk di-tag di Studio Menfess
    if (baseId === 'confess_draft_tag') {
      const cfg = getServerConfig(guildId);
      const optOutSet = new Set(Array.isArray(cfg.confessionOptOutUsers) ? cfg.confessionOptOutUsers : []);
      const pickedIds = Array.isArray(interaction.values) ? interaction.values : [];

      const validIds = [];
      const blockedNotices = [];

      for (const uid of pickedIds) {
        const pickedUser = interaction.users?.get(uid);
        if (pickedUser?.bot) {
          blockedNotices.push(`<@${uid}> (bot tidak bisa di-tag)`);
          continue;
        }
        if (optOutSet.has(uid)) {
          blockedNotices.push(`<@${uid}> (menonaktifkan Privasi Tag)`);
          continue;
        }
        validIds.push(uid);
      }

      const draft = updateDraft(guildId, interaction.user.id, { taggedUserIds: validIds });
      const composer = buildConfessionComposer(guildId, interaction.user.id, draft);

      await interaction.update({
        embeds: [composer.embed],
        components: composer.components,
      });

      if (blockedNotices.length > 0) {
        return interaction
          .followUp({
            content: `🔕 Beberapa pilihan dilewati: ${blockedNotices.join(', ')}.`,
            flags: MessageFlags.Ephemeral,
          })
          .catch(() => {});
      }
      return;
    }

    // 3. Member mengganti kategori di dalam Studio Menfess
    if (baseId === 'confess_draft_cat') {
      const catKey = CONFESSION_CATEGORIES[interaction.values?.[0]] ? interaction.values[0] : 'random';
      const draft = updateDraft(guildId, interaction.user.id, { categoryKey: catKey });
      const composer = buildConfessionComposer(guildId, interaction.user.id, draft);

      return interaction.update({
        embeds: [composer.embed],
        components: composer.components,
      });
    }

    // 4. Admin memilih Channel Feed Menfess di Dashboard Setup
    if (baseId === 'confess_setup_channel') {
      const selectedChannelId = interaction.values?.[0] || null;
      updateServerConfig(guildId, {
        confessionChannel: selectedChannelId,
        confessionEnabled: Boolean(selectedChannelId),
      });

      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    // 5. Admin memilih Channel Khusus Panel Kirim (Terpisah dari Feed)
    if (baseId === 'confess_setup_panel_channel') {
      const selectedPanelId = interaction.values?.[0] || null;
      updateServerConfig(guildId, {
        confessionPanelChannel: selectedPanelId,
        confessionPanelMessageId: null,
      });

      const dash = buildConfessionDashboard(guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    // 6. Admin memilih Channel Log Rahasia Staf di Dashboard Setup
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
