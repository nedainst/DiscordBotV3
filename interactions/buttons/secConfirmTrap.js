const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildTrapChannelDashboard } = require('../../utils/securityDashboard.js');
const { getTrapActionMeta } = require('../../utils/spamTrapManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'sec_btn_confirm_trap',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    if (!serverConfig.trapChannel) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Channel Belum Dipilih', 'Silakan pilih channel jebakan terlebih dahulu pada dropdown.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const actionMeta = getTrapActionMeta(serverConfig.trapAction);
    const botMember = interaction.guild.members.me;
    const neededPerm =
      actionMeta.key === 'timeout'
        ? PermissionFlagsBits.ModerateMembers
        : actionMeta.key === 'ban' || actionMeta.key === 'softban'
          ? PermissionFlagsBits.BanMembers
          : PermissionFlagsBits.KickMembers;

    if (!botMember.permissions.has(neededPerm) || !botMember.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Izin Bot Tidak Cukup',
            `Mode **${actionMeta.label}** membutuhkan izin **Manage Messages** serta izin moderasi yang sesuai (Timeout / Kick / Ban Members).`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    updateServerConfig(interaction.guildId, { trapChannelEnabled: true });

    const dashboard = buildTrapChannelDashboard(interaction.guildId, interaction.guild);
    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });

    await interaction.followUp({
      embeds: [
        BotEmbed.success(
          'Spam Trap Aktif',
          `Honeypot aktif di <#${serverConfig.trapChannel}> dengan tindakan **${actionMeta.label}**.`
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
