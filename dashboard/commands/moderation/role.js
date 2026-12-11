const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('role')
    .setDescription('Menambahkan atau mencabut role dari seorang member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Memberikan role kepada member')
        .addUserOption((opt) => opt.setName('target').setDescription('Member yang ingin diberikan role').setRequired(true))
        .addRoleOption((opt) => opt.setName('role').setDescription('Role yang ingin diberikan').setRequired(true))
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan pemberian role').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Mencabut role dari member')
        .addUserOption((opt) => opt.setName('target').setDescription('Member yang ingin dicabut rolenya').setRequired(true))
        .addRoleOption((opt) => opt.setName('role').setDescription('Role yang ingin dicabut').setRequired(true))
        .addStringOption((opt) => opt.setName('alasan').setDescription('Alasan pencabutan role').setRequired(false))
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();
    const targetUser = interaction.options.getUser('target');
    const role = interaction.options.getRole('role');
    const reason = interaction.options.getString('alasan') || 'Tidak ada alasan yang dicantumkan';

    const member = interaction.guild.members.cache.get(targetUser.id) || (await interaction.guild.members.fetch(targetUser.id).catch(() => null));
    if (!member) {
      return interaction.reply({
        embeds: [BotEmbed.error('Member Tidak Ditemukan', 'Member tersebut tidak ditemukan di server ini!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const botMember = interaction.guild.members.me;
    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return interaction.reply({
        embeds: [BotEmbed.error('Izin Tidak Cukup', 'Bot memerlukan izin **Manage Roles** untuk mengubah role member!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Role Managed (misal bot integration role, booster role) tidak bisa diedit sembarangan
    if (role.managed) {
      return interaction.reply({
        embeds: [BotEmbed.error('Role Khusus', 'Role ini dikelola oleh sistem integrasi eksternal / bot dan tidak dapat diubah secara manual!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Cek hierarki bot
    if (botMember.roles.highest.position <= role.position) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Hierarki Role Bot Rendah',
            `Posisi role bot harus berada **di atas** role <@&${role.id}> agar dapat menambah atau mencabutnya!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Cek hierarki moderator
    if (
      interaction.member.roles.highest.position <= role.position &&
      interaction.guild.ownerId !== interaction.user.id
    ) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Hierarki Moderator Terbatas',
            `Anda tidak dapat mengelola role <@&${role.id}> karena posisinya setara atau lebih tinggi dari role tertinggi Anda!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    try {
      if (subcommand === 'add') {
        if (member.roles.cache.has(role.id)) {
          return interaction.reply({
            embeds: [BotEmbed.warning('Role Sudah Ada', `Member ${member} sudah memiliki role <@&${role.id}> sebelumnya.`)],
            flags: MessageFlags.Ephemeral,
          });
        }

        await member.roles.add(role, `${reason} | Oleh: ${interaction.user.tag}`);

        await interaction.reply({
          embeds: [
            BotEmbed.success(
              'Role Berhasil Diberikan',
              `Role <@&${role.id}> telah berhasil diberikan kepada ${member}.\n**Alasan:** ${reason}`
            ),
          ],
        });

        // Log Moderasi
        const config = getServerConfig(interaction.guildId);
        if (config.logChannel) {
          const logChan = interaction.guild.channels.cache.get(config.logChannel);
          if (logChan) {
            logChan.send({
              embeds: [
                BotEmbed.modLog(
                  'ROLE_ADD',
                  interaction.user,
                  targetUser,
                  reason,
                  [{ name: 'Role Diberikan', value: `<@&${role.id}>`, inline: true }],
                  interaction.guild
                ),
              ],
            }).catch(() => {});
          }
        }
      } else if (subcommand === 'remove') {
        if (!member.roles.cache.has(role.id)) {
          return interaction.reply({
            embeds: [BotEmbed.warning('Role Tidak Dimiliki', `Member ${member} memang tidak memiliki role <@&${role.id}>.`)],
            flags: MessageFlags.Ephemeral,
          });
        }

        await member.roles.remove(role, `${reason} | Oleh: ${interaction.user.tag}`);

        await interaction.reply({
          embeds: [
            BotEmbed.success(
              'Role Berhasil Dicabut',
              `Role <@&${role.id}> telah berhasil dicabut dari ${member}.\n**Alasan:** ${reason}`
            ),
          ],
        });

        // Log Moderasi
        const config = getServerConfig(interaction.guildId);
        if (config.logChannel) {
          const logChan = interaction.guild.channels.cache.get(config.logChannel);
          if (logChan) {
            logChan.send({
              embeds: [
                BotEmbed.modLog(
                  'ROLE_REMOVE',
                  interaction.user,
                  targetUser,
                  reason,
                  [{ name: 'Role Dicabut', value: `<@&${role.id}>`, inline: true }],
                  interaction.guild
                ),
              ],
            }).catch(() => {});
          }
        }
      }
    } catch (err) {
      console.error('[ROLE COMMAND ERROR]', err);
      return interaction.reply({
        embeds: [BotEmbed.error('Gagal Mengubah Role', `Terjadi kesalahan teknis: ${err.message}`)],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
