const { PermissionsBitField, PermissionFlagsBits, MessageFlags } = require('discord.js');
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
  customId: 'perm_checklist_select',

  async execute(interaction) {
    const [, roleId, category] = interaction.customId.split('|');
    const role = interaction.guild.roles.cache.get(roleId);

    if (!role) {
      return interaction.reply({
        content: '⚠️ Role sasaran tidak ditemukan di server ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1. Validasi Keamanan Ketat Eksekutor & Hierarki
    const auth = validateExecutor(interaction, role);
    if (!auth.allowed) {
      return interaction.reply({
        embeds: [auth.errorEmbed],
        flags: MessageFlags.Ephemeral,
      });
    }

    const catData = CATEGORIZED_PERMISSIONS[category];
    if (!catData) {
      return interaction.reply({
        content: '⚠️ Kategori izin tidak valid.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const currentBits = new PermissionsBitField(role.permissions.bitfield);
    const newBits = new PermissionsBitField(role.permissions.bitfield);
    const selectedKeys = new Set(interaction.values);

    // 2. Proteksi Khusus Role @everyone
    if (role.id === interaction.guildId && selectedKeys.has('Administrator')) {
      return interaction.reply({
        content: '❌ **Aturan Discord:** Role `@everyone` tidak diperbolehkan memiliki izin Administrator!',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 3. Kumpulkan Izin Baru yang Ingin Diberikan
    const permsToAdd = [];
    for (const p of catData.permissions) {
      if (selectedKeys.has(p.key)) {
        newBits.add(p.bit);
        if (!currentBits.has(p.bit)) {
          permsToAdd.push(p.bit);
        }
      } else {
        newBits.remove(p.bit);
      }
    }

    // 4. Anti-Privilege Escalation Check:
    // Pastikan eksekutor sendiri memiliki seluruh izin yang ingin dia centang/aktifkan!
    if (permsToAdd.length > 0) {
      const escCheck = checkPrivilegeEscalation(interaction.member, permsToAdd);
      if (!escCheck.allowed) {
        return interaction.reply({
          content: `❌ **Cegah Eskalasi Hak Akses:** Anda tidak memiliki izin berikut untuk dapat mengaktifkannya pada role ini:\n${escCheck.escalatedPerms.join(', ')}`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    try {
      await interaction.deferUpdate();

      const allPermsList = Object.values(CATEGORIZED_PERMISSIONS).flatMap((c) => c.permissions);
      const diff = diffPermissions(currentBits, newBits, allPermsList);

      await role.setPermissions(
        newBits,
        `Checklist [${catData.name}] | Oleh: ${interaction.user.tag}`
      );

      // Catat ke Audit Log jika terdapat perubahan
      if (diff.hasChanges) {
        await auditLogPermissionChange(
          interaction.guild,
          interaction.user,
          role,
          diff,
          `Checklist Izin Diperbarui [${catData.name}]`
        );
      }

      const dashboard = buildPermissionDashboard(
        interaction.guildId,
        interaction.guild,
        role,
        category
      );

      return interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    } catch (err) {
      console.error('[PERM CHECKLIST SELECT ERROR]', err);
      if (interaction.deferred || interaction.replied) {
        return interaction.followUp({
          content: `❌ Gagal memperbarui izin role: ${err.message}`,
          flags: MessageFlags.Ephemeral,
        });
      }
      return interaction.reply({
        content: `❌ Gagal memperbarui izin role: ${err.message}`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
