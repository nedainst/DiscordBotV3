const {
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName('Laporkan Member')
    .setType(ApplicationCommandType.User),

  async execute(interaction) {
    try {
      const targetUser = interaction.targetUser;

      if (targetUser.id === interaction.user.id) {
        return interaction.reply({
          embeds: [BotEmbed.error('Aksi Ditolak', 'Anda tidak dapat melaporkan diri sendiri!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (targetUser.id === interaction.client.user.id) {
        return interaction.reply({
          embeds: [BotEmbed.error('Aksi Ditolak', 'Anda tidak dapat melaporkan bot sistem!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const { StringSelectMenuBuilder, StringSelectMenuOptionBuilder } = require('discord.js');

      const embed = new EmbedBuilder()
        .setColor('#ED4245')
        .setTitle('🚨 Laporkan Member')
        .setDescription(`Silakan pilih **kategori pelanggaran** untuk member <@${targetUser.id}> dari menu di bawah.\n\n> 💡 *Setelah memilih, Anda akan diminta mengisi kronologi.*`)
        .setFooter({ text: 'Langkah 1 dari 2' })
        .setTimestamp();

      const categorySelect = new StringSelectMenuBuilder()
        .setCustomId(`report_flow_select_cat_ctx|${targetUser.id}`)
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
      console.error('[REPORT USER CONTEXT MENU ERROR]', error);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: '❌ Terjadi kesalahan saat membuka formulir laporan member.',
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  },
};
