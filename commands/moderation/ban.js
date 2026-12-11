const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');
const { LogManager } = require('../../utils/logManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Memblokir (banned) member secara permanen dari server')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((opt) => opt.setName('target').setDescription('Member yang ingin di-ban').setRequired(true))
    .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan tindakan ban').setRequired(false))
    .addIntegerOption((opt) =>
      opt
        .setName('hapus_pesan_hari')
        .setDescription('Hapus riwayat pesan target beberapa hari terakhir (0-7 hari)')
        .setMinValue(0)
        .setMaxValue(7)
        .setRequired(false)
    ),

  async execute(interaction) {
    const targetUser = interaction.options.getUser('target');
    const reason = interaction.options.getString('alasan') || 'Tidak ada alasan yang dicantumkan';
    const deleteDays = interaction.options.getInteger('hapus_pesan_hari') || 0;

    if (targetUser.id === interaction.user.id) {
      return interaction.reply({
        embeds: [BotEmbed.error('Operasi Dibatalkan', 'Anda tidak dapat memblokir diri Anda sendiri!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const member = interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null));

    if (member) {
      if (!member.bannable) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Hierarki Role Tidak Cukup',
              'Bot tidak memiliki izin hierarki yang cukup untuk melakukan ban terhadap member ini!'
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
              'Anda tidak dapat melakukan ban terhadap member dengan role setara atau lebih tinggi dari Anda!'
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      // DM ke member
      await member
        .send({
          embeds: [
            BotEmbed.error(
              'Pemberitahuan Banned',
              `Anda telah diblokir secara permanen dari server **${interaction.guild.name}**.\n**Alasan:** ${reason}`
            ),
          ],
        })
        .catch(() => {});
    }

    // Eksekusi Ban
    await interaction.guild.members.ban(targetUser.id, {
      deleteMessageSeconds: deleteDays * 24 * 60 * 60,
      reason: `${reason} | Moderator: ${interaction.user.tag}`,
    });

    await interaction.reply({
      embeds: [
        BotEmbed.success(
          'Member Berhasil Dibanned',
          `**Target:** ${targetUser.tag} (\`${targetUser.id}\`)\n**Moderator:** ${interaction.user}\n**Hapus Pesan:** ${deleteDays} hari terakhir\n**Alasan:** ${reason}`
        ),
      ],
    });

    // Kirim Log Moderasi Terpadu
    await LogManager.logModeration(interaction.guild, {
      action: 'BAN',
      moderator: interaction.user,
      target: targetUser,
      reason,
      fields: [{ name: 'Pesan Dihapus', value: `${deleteDays} Hari`, inline: true }],
    });
  },
};

