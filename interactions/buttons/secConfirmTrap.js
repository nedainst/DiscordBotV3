const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildTrapChannelDashboard } = require('../../utils/securityDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'sec_btn_confirm_trap',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    if (!serverConfig.trapChannel) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Channel Belum Dipilih', 'Silakan pilih channel jebakan terlebih dahulu pada dropdown!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const botMember = interaction.guild.members.me;
    if (!botMember.permissions.has(PermissionFlagsBits.KickMembers) || !botMember.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Izin Bot Tidak Cukup',
            'Bot membutuhkan izin **Kick Members** (Keluarkan Anggota) dan **Manage Messages** (Kelola Pesan) untuk menjalankan fitur trap kick ini!'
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
          'Trap Auto-Kick Berhasil Diaktifkan!',
          `Fitur honeypot trap kini telah **AKTIF** di channel <#${serverConfig.trapChannel}>.\n\n` +
            `🚨 **Perhatian:** Setiap member biasa yang mengirim pesan atau link apapun di channel tersebut akan **langsung di-kick otomatis** dari server!`
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });
  },
};
