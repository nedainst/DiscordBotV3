const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('untimeout')
    .setDescription('Mencabut pembatasan (timeout/mute) dari seorang member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((opt) =>
      opt
        .setName('target')
        .setDescription('Member yang ingin dicabut status timeout-nya')
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('alasan')
        .setDescription('Alasan pencabutan status timeout')
        .setRequired(false)
    ),

  async execute(interaction) {
    const targetUser = interaction.options.getUser('target');
    const reason = interaction.options.getString('alasan') || 'Tidak ada alasan yang dicantumkan';

    const member = interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null));
    if (!member) {
      return interaction.reply({
        embeds: [BotEmbed.error('Target Tidak Ditemukan', 'Member tidak ditemukan di server ini!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!member.isCommunicationDisabled()) {
      return interaction.reply({
        embeds: [
          BotEmbed.warning(
            'Member Tidak Sedang Timeout',
            `Member ${member} saat ini tidak sedang dalam masa pembatasan (timeout).`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!member.moderatable) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Hierarki Role Tidak Cukup',
            'Bot tidak memiliki izin hierarki yang cukup untuk mencabut timeout member ini!'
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
            'Anda tidak dapat memodifikasi status member dengan role setara atau lebih tinggi dari Anda!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    try {
      await member.timeout(null, `${reason} | Moderator: ${interaction.user.tag}`);

      await interaction.reply({
        embeds: [
          BotEmbed.success(
            'Timeout Berhasil Dicabut',
            `**Target:** ${targetUser} (\`${targetUser.tag}\`)\n` +
            `**Moderator:** ${interaction.user}\n` +
            `**Alasan:** ${reason}`
          ),
        ],
      });

      // Kirim Log Moderasi Terpadu
      const { LogManager } = require('../../utils/logManager.js');
      await LogManager.logModeration(interaction.guild, {
        action: 'UNTIMEOUT',
        moderator: interaction.user,
        target: targetUser,
        reason,
        fields: [{ name: 'Status', value: 'Masa timeout dihentikan lebih awal', inline: true }],
      });
    } catch (err) {
      console.error('[UNTIMEOUT ERROR]', err);
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Gagal Mencabut Timeout',
            `Terjadi kesalahan teknis: ${err.message}`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
