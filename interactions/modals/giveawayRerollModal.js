const { MessageFlags } = require('discord.js');
const { getGiveaway, updateGiveaway, pickRandomWinners } = require('../../utils/giveawayManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'giveaway_modal_reroll',

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const msgId = interaction.fields.getTextInputValue('giveaway_msg_id').trim();

    const giveaway = getGiveaway(msgId);
    if (!giveaway) {
      return interaction.editReply({
        embeds: [BotEmbed.warning('Giveaway Tidak Ditemukan', `Data giveaway dengan ID pesan \`${msgId}\` tidak ditemukan atau sudah dibersihkan.`)],
      });
    }

    if (giveaway.participants.length === 0) {
      return interaction.editReply({
        embeds: [BotEmbed.warning('Tidak Ada Peserta', 'Tidak ada peserta yang terdaftar pada giveaway tersebut untuk di-reroll.')],
      });
    }

    // Ambil pemenang baru yang belum pernah menang jika memungkinkan
    const available = giveaway.participants.filter(id => !giveaway.winners.includes(id));
    const pool = available.length > 0 ? available : giveaway.participants;

    const newWinners = pickRandomWinners(pool, giveaway.winnersCount || 1);
    updateGiveaway(msgId, { winners: newWinners });

    // Kirim pengumuman di channel tempat giveaway dibuat
    try {
      const channel = interaction.guild.channels.cache.get(giveaway.channelId);
      if (channel) {
        await channel.send({
          content: `🎲 **REROLL PEMENANG GIVEAWAY!**\nSelamat kepada pemenang baru: ${newWinners.map(w => `<@${w}>`).join(', ')} untuk hadiah **${giveaway.prize}**! 🎁🎉`,
        });
      }
    } catch (err) {
      console.error('[REROLL SEND ERROR]', err);
    }

    return interaction.editReply({
      embeds: [
        BotEmbed.success(
          'Reroll Berhasil!',
          `Pemenang baru yang terpilih: ${newWinners.map(w => `<@${w}>`).join(', ')} untuk hadiah **${giveaway.prize}**.`
        ),
      ],
    });
  },
};
