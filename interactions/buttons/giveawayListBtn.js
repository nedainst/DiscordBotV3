const { MessageFlags } = require('discord.js');
const { getGiveaway } = require('../../utils/giveawayManager.js');

module.exports = {
  customId: 'btn_giveaway_list',

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const messageId = parts[1] || interaction.message.id;

    const giveaway = getGiveaway(messageId);
    if (!giveaway) {
      return interaction.reply({
        content: '⚠️ Data giveaway tidak ditemukan.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (giveaway.participants.length === 0) {
      return interaction.reply({
        content: '👥 Belum ada peserta yang mendaftar di giveaway ini. Jadilah yang pertama!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const preview = giveaway.participants.slice(0, 30).map((id, idx) => `${idx + 1}. <@${id}>`).join('\n');
    const more = giveaway.participants.length > 30 ? `\n...dan ${giveaway.participants.length - 30} peserta lainnya.` : '';

    return interaction.reply({
      content: `👥 **Daftar Peserta Giveaway (${giveaway.participants.length} orang):**\n\n${preview}${more}`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
