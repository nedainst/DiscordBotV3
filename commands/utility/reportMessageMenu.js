const {
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder, MessageFlags } = require('discord.js');

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName('Report Message')
    .setType(ApplicationCommandType.Message),

  async execute(interaction) {
    try {
      const targetMessage = interaction.targetMessage;

      const { StringSelectMenuBuilder, StringSelectMenuOptionBuilder, MessageFlags, EmbedBuilder } = require('discord.js');

      const embed = new EmbedBuilder()
        .setColor('#ED4245')
        .setTitle('🚨 Laporkan Pesan')
        .setDescription(`Silakan pilih **kategori pelanggaran** untuk pesan ini dari menu di bawah.\n\n> 💡 *Setelah memilih, Anda akan diminta mengisi kronologi.*`)
        .setFooter({ text: 'Langkah 1 dari 2' })
        .setTimestamp();

      const categorySelect = new StringSelectMenuBuilder()
        .setCustomId(`report_flow_msg_cat_ctx|${targetMessage.id}`)
        .setPlaceholder('⚖️ Pilih kategori pelanggaran...')
        .addOptions(
          new StringSelectMenuOptionBuilder().setLabel('Spam / Promosi').setValue('spam').setEmoji('📢'),
          new StringSelectMenuOptionBuilder().setLabel('Pelecehan / Toxic').setValue('harassment').setEmoji('🤬'),
          new StringSelectMenuOptionBuilder().setLabel('Penipuan / Scam').setValue('scam').setEmoji('🚨'),
          new StringSelectMenuOptionBuilder().setLabel('Konten NSFW').setValue('nsfw').setEmoji('🔞'),
          new StringSelectMenuOptionBuilder().setLabel('Pelanggaran Aturan').setValue('rules').setEmoji('📜'),
          new StringSelectMenuOptionBuilder().setLabel('Lainnya').setValue('other').setEmoji('❓')
        );

      await interaction.reply({
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(categorySelect)],
        flags: MessageFlags.Ephemeral
      });
    } catch (error) {
      console.error('[CONTEXT MENU REPORT MESSAGE ERROR]', error);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: 'Terjadi kesalahan saat membuka formulir laporan pesan.',
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  },
};
