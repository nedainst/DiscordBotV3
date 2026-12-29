const { ContextMenuCommandBuilder, ApplicationCommandType, MessageFlags } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName('Get Avatar')
    .setType(ApplicationCommandType.User),
  async execute(interaction) {
    try {
      const targetUser = interaction.targetUser;

      const embed = BotEmbed.info(
        'User Avatar',
        `Berikut adalah avatar dari **${targetUser.username}**`
      ).setImage(targetUser.displayAvatarURL({ size: 1024, dynamic: true }));

      await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    } catch (error) {
      console.error('[CONTEXT MENU ERROR]', error);
      await interaction.reply({
        content: 'Terjadi kesalahan saat memproses context menu ini.',
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
