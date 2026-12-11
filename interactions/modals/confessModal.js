const { MessageFlags } = require('discord.js');
const { postConfession, postConfessionReply, CONFESSION_CATEGORIES } = require('../../utils/confessionManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: ['confess_modal_new', 'confess_modal_reply'],

  async execute(interaction) {
    const [baseId, confessionNumber] = interaction.customId.split('|');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (baseId === 'confess_modal_new') {
      const rawCat = (interaction.fields.getTextInputValue('confess_category') || 'random').trim().toLowerCase();
      const categoryKey = CONFESSION_CATEGORIES[rawCat] ? rawCat : 'random';
      const content = interaction.fields.getTextInputValue('confess_content');

      const result = await postConfession({
        guild: interaction.guild,
        author: interaction.user,
        content,
        categoryKey,
      });

      if (!result.success) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Mengirim Menfess', result.error)],
        });
      }

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            `💌 Menfess #${result.number} Terkirim!`,
            `Pesan Anda telah dipublikasikan secara anonim.\n🔗 [Lihat Menfess #${result.number}](${result.messageUrl})`
          ),
        ],
      });
    }

    if (baseId === 'confess_modal_reply') {
      const content = interaction.fields.getTextInputValue('confess_reply_content');
      const result = await postConfessionReply({
        guild: interaction.guild,
        author: interaction.user,
        confessionNumber: parseInt(confessionNumber, 10),
        content,
      });

      if (!result.success) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Mengirim Balasan', result.error)],
        });
      }

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            `💬 Balasan Anonim Terkirim!`,
            `Balasan Anda untuk **Menfess #${result.number}** berhasil dipublikasikan.\n🔗 [Lihat Balasan](${result.messageUrl})`
          ),
        ],
      });
    }
  },
};
