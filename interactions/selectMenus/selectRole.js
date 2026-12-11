const { MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildVerifyDashboard } = require('../../utils/verifyDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'verify_cfg_select_role',

  async execute(interaction) {
    const selectedRoleId = interaction.values[0];
    const role = interaction.guild.roles.cache.get(selectedRoleId);
    const botMember = interaction.guild.members.me;

    // Cek hierarki role
    if (role && role.position >= botMember.roles.highest.position) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Hierarki Role Tidak Cukup',
            `Role ${role} posisinya sama atau lebih tinggi dari role bot (${botMember.roles.highest}).\nGeser posisi role bot ke atas role ${role} di Server Settings -> Roles!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Simpan role verifikasi ke database
    updateServerConfig(interaction.guildId, { verifyRole: selectedRoleId });

    const dashboard = buildVerifyDashboard(interaction.guildId, interaction.guild);

    await interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
