const { PermissionFlagsBits } = require('discord.js');
const { getTicket } = require('../../utils/ticketManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'ticket_sel_add_member',

  async execute(interaction) {
    const ticket = getTicket(interaction.channelId);
    if (!ticket) {
      return interaction.update({ content: '⚠️ Tiket tidak ditemukan.', components: [] });
    }

    const userId = interaction.values?.[0];
    if (!userId) {
      return interaction.update({ content: '⚠️ Tidak ada pengguna yang dipilih.', components: [] });
    }

    await interaction.channel.permissionOverwrites.edit(userId, {
      ViewChannel: true,
      SendMessages: true,
      ReadMessageHistory: true,
      AttachFiles: true,
      EmbedLinks: true,
    }).catch(() => {});

    await interaction.channel.send({
      embeds: [
        BotEmbed.success(
          '👥 Anggota Ditambahkan ke Tiket',
          `<@${userId}> telah ditambahkan ke ruang tiket ini oleh ${interaction.user}.`
        ),
      ],
    }).catch(() => {});

    return interaction.update({
      content: `✅ <@${userId}> berhasil ditambahkan ke tiket ini.`,
      components: [],
    });
  },
};
