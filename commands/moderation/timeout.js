const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Membatasi (mute/timeout) member agar tidak dapat mengirim pesan atau masuk voice')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) => opt.setName('target').setDescription('Member yang ingin di-timeout').setRequired(true))
    .addIntegerOption((opt) =>
      opt
        .setName('durasi')
        .setDescription('Durasi waktu timeout')
        .setRequired(true)
        .addChoices(
          { name: '60 Detik', value: 60 * 1000 },
          { name: '5 Menit', value: 5 * 60 * 1000 },
          { name: '10 Menit', value: 10 * 60 * 1000 },
          { name: '1 Jam', value: 60 * 60 * 1000 },
          { name: '1 Hari', value: 24 * 60 * 60 * 1000 },
          { name: '1 Minggu', value: 7 * 24 * 60 * 60 * 1000 }
        )
    )
    .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan timeout').setRequired(false)),

  async execute(interaction) {
    const targetUser = interaction.options.getUser('target');
    const duration = interaction.options.getInteger('durasi');
    const reason = interaction.options.getString('alasan') || 'Tidak ada alasan yang dicantumkan';

    if (targetUser.id === interaction.user.id) {
      return interaction.reply({
        embeds: [BotEmbed.error('Operasi Dibatalkan', 'Anda tidak dapat menerapkan timeout ke diri sendiri!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const member = interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null));

    if (!member) {
      return interaction.reply({
        embeds: [BotEmbed.error('Target Tidak Ditemukan', 'Member tidak ditemukan di server!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!member.moderatable) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Hierarki Role Tidak Cukup',
            'Bot tidak memiliki izin hierarki yang cukup untuk melakukan timeout pada member ini!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (
      interaction.member.roles.highest.position <= member.roles.highest.position &&
      interaction.guild.ownerId !== interaction.user.id
    ) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Hierarki Izin',
            'Anda tidak dapat melakukan timeout pada member dengan role setara atau lebih tinggi dari Anda!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    await member.timeout(duration, `${reason} | Moderator: ${interaction.user.tag}`);

    const durationMinutes = Math.round(duration / 60000);
    const durationText = durationMinutes < 60 ? `${durationMinutes} Menit` : `${Math.round(durationMinutes / 60)} Jam`;

    await interaction.reply({
      embeds: [
        BotEmbed.success(
          'Timeout Berhasil Diterapkan',
          `**Target:** ${targetUser} (\`${targetUser.id}\`)\n**Durasi:** ${durationText}\n**Moderator:** ${interaction.user}\n**Alasan:** ${reason}`
        ),
      ],
    });

    // Kirim Log Moderasi Terpadu
    const { LogManager } = require('../../utils/logManager.js');
    await LogManager.logModeration(interaction.guild, {
      action: 'TIMEOUT',
      moderator: interaction.user,
      target: targetUser,
      reason,
      fields: [{ name: 'Durasi', value: durationText, inline: true }],
    });
  },
};

