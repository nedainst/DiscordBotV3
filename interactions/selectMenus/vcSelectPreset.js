const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { buildVoicePublicBanner } = require('../../utils/tempVoicePanel.js');

module.exports = {
  customId: 'vc_sel_preset',

  async execute(interaction) {
    const [, channelId, ownerId] = interaction.customId.split('|');

    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    if (interaction.user.id !== ownerId && !isAdmin) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Akses Ditolak',
            `Hanya pemilik room (<@${ownerId}>) yang dapat menerapkan preset cepat!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferUpdate().catch(() => {});

    const channel =
      interaction.guild?.channels?.cache?.get(channelId) ||
      (await interaction.client.channels.fetch(channelId).catch(() => null));

    if (!channel) {
      return interaction.followUp({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice room ini sudah tidak ada atau telah dihapus.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const preset = interaction.values?.[0];
    const everyoneRole = interaction.guild.roles.everyone;
    let feedback = 'Preset berhasil diterapkan.';

    if (preset === 'duo') {
      await channel.setUserLimit(2).catch(() => {});
      feedback = '🎮 Preset **Duo (2 Orang)** diterapkan!';
    } else if (preset === 'trio') {
      await channel.setUserLimit(3).catch(() => {});
      feedback = '🎯 Preset **Trio (3 Orang)** diterapkan!';
    } else if (preset === 'squad') {
      await channel.setUserLimit(4).catch(() => {});
      feedback = '🔥 Preset **Squad (4 Orang)** diterapkan!';
    } else if (preset === 'five') {
      await channel.setUserLimit(5).catch(() => {});
      feedback = '⚔️ Preset **5-Stack / Mabar (5 Orang)** diterapkan!';
    } else if (preset === 'unlimited') {
      await channel.setUserLimit(0).catch(() => {});
      await channel.permissionOverwrites.edit(everyoneRole, { Connect: null }).catch(() => {});
      feedback = '♾️ Preset **Bebas (Tanpa Batas + Terbuka)** diterapkan!';
    } else if (preset === 'private') {
      await channel.permissionOverwrites.edit(everyoneRole, { Connect: false, ViewChannel: false }).catch(() => {});
      feedback = '🔒 Mode **Privat (Terkunci & Tersembunyi)** aktif!';
    } else if (preset === 'public') {
      await channel.permissionOverwrites.edit(everyoneRole, { Connect: null, ViewChannel: null }).catch(() => {});
      feedback = '🔓 Mode **Publik (Terbuka & Terlihat)** aktif!';
    }

    const updated = buildVoicePublicBanner(channel, ownerId);
    await interaction.editReply(updated).catch(() => {});

    return interaction
      .followUp({ content: feedback, flags: MessageFlags.Ephemeral })
      .catch(() => {});
  },
};
