const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  customId: ['confess_btn_new', 'confess_btn_reply'],

  async execute(interaction) {
    const [baseId, confessionNumber] = interaction.customId.split('|');
    const cfg = getServerConfig(interaction.guildId);

    if (!cfg.confessionEnabled || !cfg.confessionChannel) {
      return interaction.reply({
        content: '⚠️ Fitur Menfess sedang tidak aktif di server ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (baseId === 'confess_btn_new') {
      const modal = new ModalBuilder()
        .setCustomId('confess_modal_new')
        .setTitle('💌 Kirim Menfess Anonim');

      const catInput = new TextInputBuilder()
        .setCustomId('confess_category')
        .setLabel('Kategori (curhat/rahasia/crush/apresiasi/random)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('random')
        .setRequired(false)
        .setMaxLength(20);

      const contentInput = new TextInputBuilder()
        .setCustomId('confess_content')
        .setLabel('Isi Pesan Menfess Anda')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Tulis curhatan, salam, atau pesan rahasia Anda di sini...')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(1800);

      modal.addComponents(
        new ActionRowBuilder().addComponents(catInput),
        new ActionRowBuilder().addComponents(contentInput)
      );

      return interaction.showModal(modal);
    }

    if (baseId === 'confess_btn_reply') {
      const modal = new ModalBuilder()
        .setCustomId(`confess_modal_reply|${confessionNumber}`)
        .setTitle(`💬 Balas Anonim Menfess #${confessionNumber}`);

      const replyInput = new TextInputBuilder()
        .setCustomId('confess_reply_content')
        .setLabel('Isi Balasan Anonim Anda')
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder('Tulis tanggapan atau balasan anonim Anda...')
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(1500);

      modal.addComponents(new ActionRowBuilder().addComponents(replyInput));
      return interaction.showModal(modal);
    }
  },
};
