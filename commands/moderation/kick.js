const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName("kick")
    .setDescription("Mengeluarkan member dari server")
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((opt) =>
      opt
        .setName("target")
        .setDescription("Member yang ingin dikeluarkan")
        .setRequired(true),
    )
    .addStringOption((opt) =>
      opt
        .setName("alasan")
        .setDescription("Alasan tindakan kick")
        .setRequired(false),
    ),

  async execute(interaction) {
    const targetUser = interaction.options.getUser("target");
    const reason =
      interaction.options.getString("alasan") ||
      "Tidak ada alasan yang dicantumkan";

    if (targetUser.id === interaction.user.id) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            "Operasi Dibatalkan",
            "Anda tidak dapat mengeluarkan diri sendiri!",
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const member =
      interaction.guild.members.cache.get(targetUser.id) ||
      (await interaction.guild.members.fetch(targetUser.id).catch(() => null));

    if (!member) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            "Target Tidak Ditemukan",
            "Member tersebut tidak ditemukan di server ini!",
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!member.kickable) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            "Hierarki Role Tidak Cukup",
            "Bot tidak memiliki izin hierarki yang cukup untuk mengeluarkan member ini!",
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (
      interaction.member.roles.highest.position <=
        member.roles.highest.position &&
      interaction.guild.ownerId !== interaction.user.id
    ) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            "Hierarki Izin",
            "Anda tidak dapat melakukan kick terhadap member dengan role setara atau lebih tinggi dari Anda!",
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Kirim notifikasi DM ke user
    await member
      .send({
        embeds: [
          BotEmbed.warning(
            "Pemberitahuan Kick",
            `Anda telah dikeluarkan dari server **${interaction.guild.name}**.\n**Alasan:** ${reason}`,
          ),
        ],
      })
      .catch(() => {});

    // Lakukan Kick
    await member.kick(`${reason} | Moderator: ${interaction.user.tag}`);

    await interaction.reply({
      embeds: [
        BotEmbed.success(
          "Member Berhasil Dikeluarkan",
          `**Target:** ${targetUser} (\`${targetUser.id}\`)\n**Moderator:** ${interaction.user}\n**Alasan:** ${reason}`,
        ),
      ],
    });

    // Kirim Log Moderasi Terpadu
    const { LogManager } = require('../../utils/logManager.js');
    await LogManager.logModeration(interaction.guild, {
      action: 'KICK',
      moderator: interaction.user,
      target: targetUser,
      reason,
    });
  },
};
