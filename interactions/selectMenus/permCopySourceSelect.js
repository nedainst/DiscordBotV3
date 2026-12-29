const { PermissionsBitField, MessageFlags } = require('discord.js');
const {
  buildPermissionDashboard,
  CATEGORIZED_PERMISSIONS,
} = require('../../utils/permissionDashboard.js');
const {
  validateExecutor,
  checkPrivilegeEscalation,
  diffPermissions,
  auditLogPermissionChange,
} = require('../../utils/permissionGuard.js');

module.exports = {
  customId: 'perm_copy_source',

  async execute(interaction) {
    const targetRoleId = interaction.customId.split('|')[1];
    const sourceRoleId = interaction.values[0];

    const targetRole = interaction.guild.roles.cache.get(targetRoleId);
    const sourceRole = interaction.guild.roles.cache.get(sourceRoleId);

    if (!targetRole || !sourceRole) {
      return interaction.reply({
        content: '⚠️ Role target atau role sumber tidak ditemukan di server ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (targetRole.id === sourceRole.id) {
      return interaction.reply({
        content: '⚠️ Anda memilih role yang sama. Tidak ada perubahan yang dilakukan.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1. Validasi Keamanan Ketat Eksekutor & Target Role
    const targetAuth = validateExecutor(interaction, targetRole);
    if (!targetAuth.allowed) {
      return interaction.reply({
        embeds: [targetAuth.errorEmbed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Proteksi Khusus Role @everyone
    if (targetRole.id === interaction.guildId && sourceRole.permissions.has(PermissionsBitField.Flags.Administrator)) {
      return interaction.reply({
        content: '❌ Role sumber memiliki izin Administrator, sedangkan role @everyone dilarang memiliki Administrator.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 3. Anti-Privilege Escalation Check:
    // Pastikan eksekutor sendiri memiliki seluruh izin yang ada pada role sumber!
    const escCheck = checkPrivilegeEscalation(interaction.member, sourceRole.permissions);
    if (!escCheck.allowed) {
      return interaction.reply({
        content: `❌ **Cegah Eskalasi Hak Akses:** Role sumber memiliki izin tingkat tinggi yang tidak Anda miliki:\n${escCheck.escalatedPerms.join(', ')}\n\nAnda tidak diperbolehkan menyalin izin yang melampaui wewenang akun Anda sendiri.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const currentBits = new PermissionsBitField(targetRole.permissions.bitfield);
    const newBits = new PermissionsBitField(sourceRole.permissions.bitfield);

    try {
      await interaction.deferUpdate();

      const allPermsList = Object.values(CATEGORIZED_PERMISSIONS).flatMap((c) => c.permissions);
      const diff = diffPermissions(currentBits, newBits, allPermsList);

      await targetRole.setPermissions(
        sourceRole.permissions,
        `Salin Izin dari @${sourceRole.name} | Eksekutor: ${interaction.user.tag}`
      );

      // Catat ke Audit Log jika ada perbedaan
      if (diff.hasChanges) {
        await auditLogPermissionChange(
          interaction.guild,
          interaction.user,
          targetRole,
          diff,
          `Salin Izin dari @${sourceRole.name}`
        );
      }

      const dashboard = buildPermissionDashboard(
        interaction.guildId,
        interaction.guild,
        targetRole,
        'overview'
      );

      return interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    } catch (err) {
      console.error('[PERM COPY SOURCE ERROR]', err);
      if (interaction.deferred || interaction.replied) {
        return interaction.followUp({
          content: `❌ Gagal menyalin izin: ${err.message}`,
          flags: MessageFlags.Ephemeral,
        });
      }
      return interaction.reply({
        content: `❌ Gagal menyalin izin: ${err.message}`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
