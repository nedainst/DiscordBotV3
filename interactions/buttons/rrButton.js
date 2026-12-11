const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { getPanel, assignOrRemoveRole } = require('../../utils/reactionRoleManager.js');
const { LogManager } = require('../../utils/logManager.js');

// User mutex/lock untuk mencegah race condition & spam click rate-limit
const activeUserLocks = new Set();

module.exports = {
  customId: ['rr_btn', 'rr_reset', 'rolepanel_btn', 'rolepanel_reset', 'rolepanel'],
  async execute(interaction, client) {
    // Dukungan format legacy (pipe: action|panelId|roleId) dan modern (colon: rolepanel:action:panelId:roleId)
    let action = 'btn';
    let panelId = null;
    let roleId = null;

    if (interaction.customId.startsWith('rolepanel:')) {
      const parts = interaction.customId.split(':');
      // format: rolepanel:btn:panelId:roleId ATAU rolepanel:reset:panelId
      action = parts[1];
      panelId = parts[2];
      roleId = parts[3];
    } else if (interaction.customId.includes('|')) {
      const parts = interaction.customId.split('|');
      const prefix = parts[0];
      panelId = parts[1];
      roleId = parts[2];
      action = prefix.includes('reset') ? 'reset' : 'btn';
    } else {
      action = 'btn';
      panelId = interaction.customId;
    }

    if (!panelId) {
      return interaction.reply({
        content: '⚠️ Data tombol panel peran tidak valid.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const lockKey = `${interaction.user.id}:${panelId}`;
    if (activeUserLocks.has(lockKey)) {
      return interaction.reply({
        content: '⏳ Permintaan peran Anda sebelumnya sedang diproses, harap tunggu sebentar...',
        flags: MessageFlags.Ephemeral,
      });
    }

    const panel = getPanel(panelId);
    if (!panel) {
      return interaction.reply({
        content: '⚠️ Panel Role ini sudah tidak aktif atau telah dihapus oleh pengelola.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 🛡️ SECURITY: Validasi isolasi server (Cross-Guild Protection)
    if (panel.guildId && interaction.guildId && panel.guildId !== interaction.guildId) {
      return interaction.reply({
        content: '🚫 Akses ditolak: Panel ini tidak terdaftar untuk server ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // ==========================================
    // 1. ACTION: LEPAS SEMUA PERAN (RESET)
    // ==========================================
    if (action === 'reset' || action === 'rr_reset') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      activeUserLocks.add(lockKey);
      try {
        const member = interaction.member;
        const guild = interaction.guild;
        const botMember = guild.members.me;

        if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
          return interaction.editReply({
            content: '❌ Bot tidak memiliki izin **Manage Roles** di server ini.',
          });
        }

        const panelRoleIds = (panel.roles || []).map((r) => r.roleId);
        const rolesToRemove = panelRoleIds.filter((id) => member.roles.cache.has(id));

        if (rolesToRemove.length === 0) {
          return interaction.editReply({
            content: 'ℹ️ Anda tidak memiliki peran dari kategori panel ini untuk dilepas.',
          });
        }

        const removedObjs = [];
        for (const rId of rolesToRemove) {
          const role = guild.roles.cache.get(rId);
          if (role && role.position < botMember.roles.highest.position && !role.managed && role.id !== guild.id) {
            removedObjs.push(role);
          }
        }

        if (removedObjs.length > 0) {
          await member.roles.remove(removedObjs.map((r) => r.id));
          for (const r of removedObjs) {
            LogManager.logReactionRole(guild, member, r, 'removed', panel, 'Tombol Reset').catch(() => {});
          }
        }

        const roleNames = removedObjs.map((r) => `@${r.name}`).join(', ');
        return interaction.editReply({
          content: `🔄 **Seluruh Peran Berhasil Dilepas!**\nBerhasil melepaskan **${removedObjs.length} peran** Anda dari panel ini: ${roleNames}.\n📌 **Peran Aktif Anda di Panel Ini:** *(Tidak ada)*`,
        });
      } finally {
        activeUserLocks.delete(lockKey);
      }
    }

    // ==========================================
    // 2. ACTION: AMBIL / LEPAS ROLE (TOGGLE / BEHAVIOR)
    // ==========================================
    if (!roleId) {
      return interaction.reply({
        content: '⚠️ Data role tidak valid.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Tanggapi secara instan dan non-blocking (menghindari timeout Discord 3 detik)
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    activeUserLocks.add(lockKey);
    try {
      const result = await assignOrRemoveRole(
        interaction.member,
        roleId,
        panel,
        interaction,
        client,
        'Tombol Interaktif'
      );
      return interaction.editReply({
        content: result.message,
      });
    } finally {
      activeUserLocks.delete(lockKey);
    }
  },
};
