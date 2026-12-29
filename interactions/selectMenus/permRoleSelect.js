const { MessageFlags } = require('discord.js');
const { buildPermissionDashboard } = require('../../utils/permissionDashboard.js');
const { validateExecutor } = require('../../utils/permissionGuard.js');

module.exports = {
  customId: 'perm_role_select',

  async execute(interaction) {
    // 1. Validasi Keamanan: Pastikan eksekutor memiliki izin ManageRoles atau Administrator
    const auth = validateExecutor(interaction, null);
    if (!auth.allowed) {
      return interaction.reply({
        embeds: [auth.errorEmbed],
        flags: MessageFlags.Ephemeral,
      });
    }

    const roleId = interaction.values[0];
    const role = interaction.guild.roles.cache.get(roleId);

    if (!role) {
      return interaction.reply({
        content: '⚠️ Role yang dipilih tidak ditemukan di server ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const dashboard = buildPermissionDashboard(interaction.guildId, interaction.guild, role, 'overview');

    return interaction.update({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
