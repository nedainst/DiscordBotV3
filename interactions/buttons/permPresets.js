const { PermissionFlagsBits, PermissionsBitField, MessageFlags } = require('discord.js');
const {
  buildPermissionDashboard,
  CATEGORIZED_PERMISSIONS,
  PERMISSION_PRESETS,
} = require('../../utils/permissionDashboard.js');
const { buildMainSetupDashboard } = require('../../utils/mainSetupDashboard.js');
const {
  validateExecutor,
  checkPrivilegeEscalation,
  diffPermissions,
  auditLogPermissionChange,
} = require('../../utils/permissionGuard.js');
const { autoFixEveryoneRole } = require('../../utils/permissionScanner.js');
const { createSnapshot } = require('../../utils/permissionSnapshotManager.js');

module.exports = {
  customId: [
    'btn_perm_tab',
    'btn_perm_check_all',
    'btn_perm_uncheck_all',
    'btn_perm_invert',
    'btn_perm_preset_admin',
    'btn_perm_preset_mod',
    'btn_perm_preset_member',
    'btn_perm_preset_muted',
    'btn_perm_clear',
    'btn_perm_open_copy',
    'btn_perm_back_main',
    'btn_perm_audit_rescan',
    'btn_perm_audit_autofix',
    'btn_perm_snapshot_create',
  ],

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const action = parts[0];
    const roleId = parts[1];
    const param = parts[2]; // nama tab / category

    // 1. Validasi Keamanan Dasar Eksekutor (Minimal ManageRoles atau Admin)
    const baseAuth = validateExecutor(interaction, null);
    if (!baseAuth.allowed) {
      return interaction.reply({
        embeds: [baseAuth.errorEmbed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Tombol Navigasi Kembali ke Main Setup
    if (action === 'btn_perm_back_main') {
      const mainDashboard = buildMainSetupDashboard(
        interaction.guildId,
        interaction.guild,
        interaction.client
      );
      return interaction.update({
        embeds: [mainDashboard.embed],
        components: mainDashboard.components,
      });
    }

    // 3. Tombol Audit: Pindai Ulang
    if (action === 'btn_perm_audit_rescan') {
      const dashboard = buildPermissionDashboard(
        interaction.guildId,
        interaction.guild,
        null,
        'audit'
      );
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 4. Tombol Audit: Auto-Fix Karantina @everyone
    if (action === 'btn_perm_audit_autofix') {
      // Pastikan eksekutor memiliki izin Administrator atau Server Owner untuk auto-fix
      if (
        !interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) &&
        interaction.guild.ownerId !== interaction.user.id
      ) {
        return interaction.reply({
          content: '❌ Anda harus memiliki izin Administrator atau sebagai Server Owner untuk menjalankan Auto-Fix Karantina.',
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferUpdate();
      const fixResult = await autoFixEveryoneRole(interaction.guild, interaction.user);

      const dashboard = buildPermissionDashboard(
        interaction.guildId,
        interaction.guild,
        null,
        'audit'
      );

      await interaction.followUp({
        content: `✅ **Berhasil Mengamankan Server:** Seluruh celah bahaya pada role **@everyone** telah dicabut (-${fixResult.removedCount} izin berbahaya dilepas).`,
        flags: MessageFlags.Ephemeral,
      });

      return interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 5. Tombol Snapshot: Buat Cadangan Baru
    if (action === 'btn_perm_snapshot_create') {
      await interaction.deferUpdate();
      const snapshot = createSnapshot(
        interaction.guild,
        interaction.user,
        `Snapshot Cadangan Manual oleh ${interaction.user.tag}`
      );

      const dashboard = buildPermissionDashboard(
        interaction.guildId,
        interaction.guild,
        null,
        'snapshot'
      );

      await interaction.followUp({
        content: `💾 **Snapshot Berhasil Dibuat!** ID: \`${snapshot.id}\` (${snapshot.totalRoles} role berhasil dicadangkan).`,
        flags: MessageFlags.Ephemeral,
      });

      return interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 6. Tombol Navigasi Tab Kategori
    if (action === 'btn_perm_tab') {
      const targetTab = param || 'overview';
      const role = roleId && roleId !== 'none' ? interaction.guild.roles.cache.get(roleId) : null;

      const dashboard = buildPermissionDashboard(
        interaction.guildId,
        interaction.guild,
        role,
        targetTab,
        false
      );
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // Untuk tindakan di bawah ini, roleId WAJIB ada dan valid
    const role = interaction.guild.roles.cache.get(roleId);
    if (!role) {
      return interaction.reply({
        content: '⚠️ Role sasaran tidak ditemukan di server ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 7. Tombol Buka Mode Kloning / Salin Izin
    if (action === 'btn_perm_open_copy') {
      const copyAuth = validateExecutor(interaction, role);
      if (!copyAuth.allowed) {
        return interaction.reply({ embeds: [copyAuth.errorEmbed], flags: MessageFlags.Ephemeral });
      }

      const dashboard = buildPermissionDashboard(
        interaction.guildId,
        interaction.guild,
        role,
        'overview',
        true
      );
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // Validasi Keamanan Ketat Terhadap Target Role (Hierarki, Managed, dsb.)
    const targetAuth = validateExecutor(interaction, role);
    if (!targetAuth.allowed) {
      return interaction.reply({
        embeds: [targetAuth.errorEmbed],
        flags: MessageFlags.Ephemeral,
      });
    }

    const currentBits = new PermissionsBitField(role.permissions.bitfield);
    const category = param || 'admin';
    const catData = CATEGORIZED_PERMISSIONS[category];

    // 8. Aksi Massal Checklist: Centang Semua Izin Kategori
    if (action === 'btn_perm_check_all') {
      if (!catData) return;

      // Proteksi Eskalasi: Eksekutor tidak boleh memberikan izin yang tidak mereka punya
      const permsToAdd = catData.permissions.map((p) => p.bit);
      const escCheck = checkPrivilegeEscalation(interaction.member, permsToAdd);
      if (!escCheck.allowed) {
        return interaction.reply({
          content: `❌ **Cegah Eskalasi Hak Akses:** Anda tidak memiliki izin berikut untuk dapat memberikannya kepada role ini:\n${escCheck.escalatedPerms.join(', ')}`,
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferUpdate();
      const newBits = new PermissionsBitField(currentBits);
      for (const p of catData.permissions) {
        newBits.add(p.bit);
      }

      const allPermsList = Object.values(CATEGORIZED_PERMISSIONS).flatMap((c) => c.permissions);
      const diff = diffPermissions(currentBits, newBits, allPermsList);

      await role.setPermissions(
        newBits,
        `Centang Semua [${catData.name}] | Oleh: ${interaction.user.tag}`
      );

      await auditLogPermissionChange(
        interaction.guild,
        interaction.user,
        role,
        diff,
        `Aksi Massal: Centang Semua [${catData.name}]`
      );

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
    }

    // 9. Aksi Massal Checklist: Lepas Semua Izin Kategori
    if (action === 'btn_perm_uncheck_all') {
      if (!catData) return;

      await interaction.deferUpdate();
      const newBits = new PermissionsBitField(currentBits);
      for (const p of catData.permissions) {
        newBits.remove(p.bit);
      }

      const allPermsList = Object.values(CATEGORIZED_PERMISSIONS).flatMap((c) => c.permissions);
      const diff = diffPermissions(currentBits, newBits, allPermsList);

      await role.setPermissions(
        newBits,
        `Lepas Semua [${catData.name}] | Oleh: ${interaction.user.tag}`
      );

      await auditLogPermissionChange(
        interaction.guild,
        interaction.user,
        role,
        diff,
        `Aksi Massal: Lepas Semua [${catData.name}]`
      );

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
    }

    // 10. Aksi Massal Checklist: Balikkan Centang (Invert Selection)
    if (action === 'btn_perm_invert') {
      if (!catData) return;

      const newBits = new PermissionsBitField(currentBits);
      const willAddBits = [];

      for (const p of catData.permissions) {
        if (role.permissions.has(p.bit)) {
          newBits.remove(p.bit);
        } else {
          newBits.add(p.bit);
          willAddBits.push(p.bit);
        }
      }

      // Validasi eskalasi pada izin yang akan ditambahkan
      const escCheck = checkPrivilegeEscalation(interaction.member, willAddBits);
      if (!escCheck.allowed) {
        return interaction.reply({
          content: `❌ **Cegah Eskalasi Hak Akses:** Anda tidak memiliki izin berikut untuk dapat mengaktifkannya:\n${escCheck.escalatedPerms.join(', ')}`,
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferUpdate();
      const allPermsList = Object.values(CATEGORIZED_PERMISSIONS).flatMap((c) => c.permissions);
      const diff = diffPermissions(currentBits, newBits, allPermsList);

      await role.setPermissions(
        newBits,
        `Balikkan Centang [${catData.name}] | Oleh: ${interaction.user.tag}`
      );

      await auditLogPermissionChange(
        interaction.guild,
        interaction.user,
        role,
        diff,
        `Aksi Massal: Balikkan Centang [${catData.name}]`
      );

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
    }

    // 11. Penerapan Preset 1-Klik
    let targetPermissions = [];
    let presetName = '';

    if (action === 'btn_perm_preset_admin') {
      if (role.id === interaction.guild.id) {
        return interaction.reply({
          content: '❌ Discord secara tegas melarang pemberian izin Administrator pada role @everyone!',
          flags: MessageFlags.Ephemeral,
        });
      }

      const escCheck = checkPrivilegeEscalation(interaction.member, PERMISSION_PRESETS.admin);
      if (!escCheck.allowed) {
        return interaction.reply({
          content: '❌ Anda harus memiliki izin Administrator atau Server Owner untuk menerapkan Preset Administrator!',
          flags: MessageFlags.Ephemeral,
        });
      }
      targetPermissions = PERMISSION_PRESETS.admin;
      presetName = 'Preset Administrator (Akses Penuh)';
    } else if (action === 'btn_perm_preset_mod') {
      const escCheck = checkPrivilegeEscalation(interaction.member, PERMISSION_PRESETS.moderator);
      if (!escCheck.allowed) {
        return interaction.reply({
          content: `❌ **Cegah Eskalasi Hak Akses:** Anda kekurangan izin berikut untuk menerapkan Preset Mod:\n${escCheck.escalatedPerms.join(', ')}`,
          flags: MessageFlags.Ephemeral,
        });
      }
      targetPermissions = PERMISSION_PRESETS.moderator;
      presetName = 'Preset Moderator';
    } else if (action === 'btn_perm_preset_member') {
      targetPermissions = PERMISSION_PRESETS.member;
      presetName = 'Preset Member Standar';
    } else if (action === 'btn_perm_preset_muted') {
      targetPermissions = PERMISSION_PRESETS.muted;
      presetName = 'Preset Muted (Hanya Baca)';
    } else if (action === 'btn_perm_clear') {
      targetPermissions = [];
      presetName = 'Reset Seluruh Izin (0 Perms)';
    }

    try {
      await interaction.deferUpdate();
      const newBits = new PermissionsBitField(targetPermissions);
      const allPermsList = Object.values(CATEGORIZED_PERMISSIONS).flatMap((c) => c.permissions);
      const diff = diffPermissions(currentBits, newBits, allPermsList);

      await role.setPermissions(
        targetPermissions,
        `Terapkan ${presetName} | Oleh: ${interaction.user.tag}`
      );

      await auditLogPermissionChange(
        interaction.guild,
        interaction.user,
        role,
        diff,
        `Penerapan ${presetName}`
      );

      const dashboard = buildPermissionDashboard(
        interaction.guildId,
        interaction.guild,
        role,
        'overview'
      );

      return interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    } catch (err) {
      console.error('[PERM PRESET ERROR]', err);
      if (interaction.deferred || interaction.replied) {
        return interaction.followUp({
          content: `❌ Gagal menerapkan preset izin: ${err.message}`,
          flags: MessageFlags.Ephemeral,
        });
      }
      return interaction.reply({
        content: `❌ Gagal menerapkan preset izin: ${err.message}`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
