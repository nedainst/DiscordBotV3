const {
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName('Jadikan Saran / Kritik')
    .setType(ApplicationCommandType.Message),

  async execute(interaction) {
    const targetMessage = interaction.targetMessage;
    const rawContent = targetMessage.content || '';
    const firstAttachment = targetMessage.attachments.find((att) =>
      att.contentType?.startsWith('image/')
    );

    const defaultTitle = rawContent.length > 0
      ? rawContent.split('\n')[0].slice(0, 80)
      : `Usulan dari Pesan @${targetMessage.author.username}`;

    const defaultDesc = rawContent.slice(0, 1400) || `Saran berdasarkan pesan terlampir dari <@${targetMessage.author.id}>.`;

    const modal = new ModalBuilder()
      .setCustomId('sug_create_modal|Umum')
      .setTitle('💡 Jadikan Saran / Kritik');

    const titleInput = new TextInputBuilder()
      .setCustomId('sug_title')
      .setLabel('Judul Usulan / Ide')
      .setStyle(TextInputStyle.Short)
      .setValue(defaultTitle)
      .setRequired(true)
      .setMaxLength(100);

    const descInput = new TextInputBuilder()
      .setCustomId('sug_description')
      .setLabel('Detail Isi Saran / Kritik')
      .setStyle(TextInputStyle.Paragraph)
      .setValue(defaultDesc)
      .setRequired(true)
      .setMaxLength(1500);

    const imageInput = new TextInputBuilder()
      .setCustomId('sug_image')
      .setLabel('Link Gambar (Otomatis terisi jika ada)')
      .setStyle(TextInputStyle.Short)
      .setValue(firstAttachment ? firstAttachment.url : '')
      .setRequired(false)
      .setMaxLength(300);

    const anonInput = new TextInputBuilder()
      .setCustomId('sug_anon')
      .setLabel('Kirim Anonim? (Ya / Tidak)')
      .setStyle(TextInputStyle.Short)
      .setValue('Tidak')
      .setRequired(false)
      .setMaxLength(10);

    modal.addComponents(
      new ActionRowBuilder().addComponents(titleInput),
      new ActionRowBuilder().addComponents(descInput),
      new ActionRowBuilder().addComponents(imageInput),
      new ActionRowBuilder().addComponents(anonInput)
    );

    return interaction.showModal(modal);
  },
};
