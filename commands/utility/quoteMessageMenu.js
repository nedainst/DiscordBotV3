const {
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle, MessageFlags } = require('discord.js');

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName('Kutip Pesan')
    .setType(ApplicationCommandType.Message),

  async execute(interaction) {
    try {
      const msg = interaction.targetMessage;

      const embed = new EmbedBuilder()
        .setColor('#5865F2')
        .setAuthor({
          name: `${msg.author.tag}`,
          iconURL: msg.author.displayAvatarURL({ dynamic: true }),
        })
        .setDescription(
          msg.content
            ? `>>> ${msg.content}`
            : '*[Pesan ini hanya berisi media/lampiran]*'
        )
        .setFooter({
          text: `Dikutip oleh @${interaction.user.tag} dari #${interaction.channel.name}`,
          iconURL: interaction.user.displayAvatarURL({ dynamic: true }),
        })
        .setTimestamp(msg.createdAt);

      // Tangani lampiran gambar jika ada
      const firstImage = msg.attachments.find((att) =>
        att.contentType?.startsWith('image/')
      );
      if (firstImage) {
        embed.setImage(firstImage.url);
      }

      const buttonRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel('Loncat ke Pesan Asli')
          .setStyle(ButtonStyle.Link)
          .setURL(msg.url)
          .setEmoji('🔗')
      );

      await interaction.reply({
        embeds: [embed],
        components: [buttonRow],
      });
    } catch (error) {
      console.error('[QUOTE CONTEXT MENU ERROR]', error);
      await interaction.reply({
        content: '❌ Terjadi kesalahan saat mengutip pesan.',
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
