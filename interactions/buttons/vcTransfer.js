const {
  MessageFlags,
  PermissionFlagsBits,
  ActionRowBuilder,
  StringSelectMenuBuilder,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'vc_btn_transfer',

  async execute(interaction) {
    const [, channelId, ownerId] = interaction.customId.split('|');

    // Cek pemilik room atau admin
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) || false;
    if (interaction.user.id !== ownerId && !isAdmin) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Akses Ditolak', 'Hanya pemilik voice room ini yang dapat mentransfer kepemilikan room!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const channel = interaction.guild?.channels?.cache?.get(channelId) ||
                    (await interaction.client.channels.fetch(channelId).catch(() => null));
    if (!channel) {
      return interaction.reply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Voice channel ini sudah tidak ada atau telah dihapus.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Ambil member yang ada di room selain bot dan pemilik
    const eligibleMembers = channel.members.filter(
      (m) => !m.user.bot && m.id !== interaction.user.id
    );

    if (eligibleMembers.size === 0) {
      return interaction.reply({
        embeds: [
          BotEmbed.info(
            'Tidak Ada Penerima',
            'Tidak ada member lain di dalam voice room Anda saat ini untuk menerima kepemilikan.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const options = eligibleMembers.map((m) => ({
      label: m.displayName || m.user.username,
      description: `@${m.user.tag} (ID: ${m.id})`,
      value: m.id,
      emoji: '👑',
    }));

    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId(`vc_select_transfer|${channelId}|${ownerId}`)
      .setPlaceholder('Pilih member calon pemilik baru...')
      .addOptions(options.slice(0, 25));

    const row = new ActionRowBuilder().addComponents(selectMenu);

    return interaction.reply({
      embeds: [
        BotEmbed.info(
          'Transfer Kepemilikan Voice Room',
          'Pilih salah satu teman Anda di bawah ini untuk menyerahkan status kepemilikan voice chat pribadi Anda:'
        ),
      ],
      components: [row],
      flags: MessageFlags.Ephemeral,
    });
  },
};
