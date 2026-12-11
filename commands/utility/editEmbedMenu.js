const {
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const {
  getOrCreateDraft,
  loadMessageIntoDraft,
  buildStudioView,
} = require('../../utils/embedBuilderStudio.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName('Edit Embed Message')
    .setType(ApplicationCommandType.Message)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  async execute(interaction) {
    try {
      const targetMessage = interaction.targetMessage;

      if (!targetMessage) {
        return interaction.reply({
          content: '⚠️ Pesan target tidak ditemukan.',
          flags: MessageFlags.Ephemeral,
        });
      }

      if (targetMessage.author.id !== interaction.client.user.id) {
        return interaction.reply({
          embeds: [BotEmbed.error('Aksi Ditolak', 'Hanya pesan embed yang dikirimkan oleh bot ini yang dapat diedit secara langsung!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!targetMessage.embeds || targetMessage.embeds.length === 0) {
        return interaction.reply({
          embeds: [BotEmbed.warning('Tidak Ada Embed', 'Pesan ini tidak memiliki elemen embed Discord.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const draft = getOrCreateDraft(interaction.guildId, interaction.user.id);
      loadMessageIntoDraft(targetMessage, draft);

      const studioView = buildStudioView(draft);
      return interaction.reply({
        ...studioView,
        flags: MessageFlags.Ephemeral,
      });
    } catch (error) {
      console.error('[CONTEXT MENU EDIT EMBED ERROR]', error);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: '❌ Terjadi kesalahan saat memuat pesan embed ke studio.',
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  },
};
