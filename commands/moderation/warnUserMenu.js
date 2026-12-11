const {
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName('Peringatkan Member')
    .setType(ApplicationCommandType.User)
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  async execute(interaction) {
    try {
      const targetUser = interaction.targetUser;

      if (targetUser.id === interaction.user.id) {
        return interaction.reply({
          embeds: [BotEmbed.error('Aksi Ditolak', 'Anda tidak dapat memperingatkan diri sendiri!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (targetUser.bot) {
        return interaction.reply({
          embeds: [BotEmbed.error('Aksi Ditolak', 'Anda tidak dapat memperingatkan akun bot!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const modal = new ModalBuilder()
        .setCustomId(`warn_user_modal|${targetUser.id}`)
        .setTitle(`⚠️ Peringatkan: ${targetUser.username.substring(0, 30)}`);

      const reasonInput = new TextInputBuilder()
        .setCustomId('warn_reason')
        .setLabel('Alasan Peringatan Resmi')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Contoh: Spam berlebihan / Mengirim tautan tidak pantas')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(500);

      modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));

      await interaction.showModal(modal);
    } catch (error) {
      console.error('[WARN CONTEXT MENU ERROR]', error);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: '❌ Terjadi kesalahan saat membuka formulir peringatan.',
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  },
};
