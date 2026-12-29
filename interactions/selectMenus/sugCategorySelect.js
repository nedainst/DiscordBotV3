const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const {
  getOrCreateSugDraft,
  updateSugDraft,
  buildSuggestionComposer,
  getSuggestion,
  getCategoryEmoji,
} = require('../../utils/suggestionManager.js');

module.exports = {
  customId: ['sug_select_category', 'sug_draft_cat', 'sug_my_manage'],

  async execute(interaction) {
    const baseId = interaction.customId.split('|')[0];
    const serverConfig = getServerConfig(interaction.guildId);

    // 1. Member memilih kategori dari Panel Publik -> buka Studio Saran (Ephemeral)
    if (baseId === 'sug_select_category') {
      const selectedCategory = interaction.values?.[0] || 'Umum';
      const draft = getOrCreateSugDraft(interaction.guildId, interaction.user.id, selectedCategory);
      const composer = buildSuggestionComposer(interaction.guildId, interaction.user.id, serverConfig, draft);

      return interaction.reply({
        embeds: [composer.embed],
        components: composer.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Member mengganti kategori di dalam Studio Saran
    if (baseId === 'sug_draft_cat') {
      const selectedCategory = interaction.values?.[0] || 'Umum';
      const patch = { category: selectedCategory };
      if (selectedCategory === 'Kritik & Keluhan') patch.isAnonymous = true;
      const draft = updateSugDraft(interaction.guildId, interaction.user.id, patch);
      const composer = buildSuggestionComposer(interaction.guildId, interaction.user.id, serverConfig, draft);

      return interaction.update({
        embeds: [composer.embed],
        components: composer.components,
      });
    }

    // 3. Member memilih salah satu usulan aktif miliknya untuk di-Edit atau Ditarik
    if (baseId === 'sug_my_manage') {
      const sugId = interaction.values?.[0];
      const sug = getSuggestion(sugId);

      if (!sug || sug.authorId !== interaction.user.id) {
        return interaction.reply({
          content: '⚠️ Usulan tersebut tidak ditemukan atau bukan milik Anda.',
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!['review', 'voting', 'considered'].includes(sug.status)) {
        return interaction.reply({
          content: `🔒 Usulan **#${sug.id}** sudah berstatus **${sug.status.toUpperCase()}** sehingga tidak bisa diubah lagi.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const catEmoji = getCategoryEmoji(sug.category);
      const embed = new EmbedBuilder()
        .setColor('#6366F1')
        .setTitle(`✏️ Kelola Usulan #${sug.id}`)
        .setDescription(
          `${catEmoji} **${sug.title}**\n\n` +
          `> ${String(sug.description || '').slice(0, 600)}\n\n` +
          'Pilih tindakan di bawah untuk memperbaiki teks (typo) atau menarik kembali usulan ini.'
        );

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`btn_sug_my_edit|${sug.id}`)
          .setLabel('Edit Judul & Isi')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('✏️'),
        new ButtonBuilder()
          .setCustomId(`btn_sug_my_withdraw|${sug.id}`)
          .setLabel('Tarik / Hapus Usulan')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('🗑️')
      );

      return interaction.update({ embeds: [embed], components: [row] });
    }
  },
};
