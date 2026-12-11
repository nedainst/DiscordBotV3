const { MessageFlags, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { getPanel } = require('../../utils/reactionRoleManager.js');
const { LogManager } = require('../../utils/logManager.js');

// User lock untuk mencegah race condition pada select menu
const activeMenuLocks = new Set();

module.exports = {
  customId: ['rr_menu', 'rolepanel_menu', 'rolepanel_select', 'rolepanel'],
  async execute(interaction, client) {
    // Custom ID format: rr_menu|panelId ATAU rolepanel:menu:panelId
    let panelId = null;
    if (interaction.customId.startsWith('rolepanel:')) {
      panelId = interaction.customId.split(':')[2];
    } else if (interaction.customId.includes('|')) {
      panelId = interaction.customId.split('|')[1];
    } else {
      panelId = interaction.customId;
    }

    if (!panelId) {
      return interaction.reply({
        content: '⚠️ Data menu pilihan tidak valid.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const lockKey = `${interaction.user.id}:${panelId}`;
    if (activeMenuLocks.has(lockKey)) {
      return interaction.reply({
        content: '⏳ Pemilihan peran Anda sebelumnya sedang diproses, harap tunggu sebentar...',
        flags: MessageFlags.Ephemeral,
      });
    }

    const panel = getPanel(panelId);
    if (!panel) {
      return interaction.reply({
        content: '⚠️ Panel Role ini sudah tidak aktif atau telah dihapus.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 🛡️ SECURITY: Cross-Guild Protection
    if (panel.guildId && interaction.guildId && panel.guildId !== interaction.guildId) {
      return interaction.reply({
        content: '🚫 Akses ditolak: Menu ini tidak terdaftar untuk server ini.',
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    activeMenuLocks.add(lockKey);
    try {
      const member = interaction.member;
      const guild = interaction.guild;
      const botMember = guild.members.me;

      // Cek izin bot
      if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
        return interaction.editReply({
          content: '❌ Bot tidak memiliki izin **Manage Roles** di server ini.',
        });
      }

      // 1. Cek Blacklisted Roles
      if (panel.blacklistedRoles && panel.blacklistedRoles.length > 0) {
        const hasBlacklisted = panel.blacklistedRoles.find((bId) => member.roles.cache.has(bId));
        if (hasBlacklisted) {
          const bRole = guild.roles.cache.get(hasBlacklisted);
          return interaction.editReply({
            content: `🚫 **Akses Dibatasi:** Anda tidak dapat mengambil peran dari menu ini karena memiliki peran **@${bRole?.name || 'terlarang'}**.`,
          });
        }
      }

      // 2. Cek Required Roles
      if (panel.requiredRoles && panel.requiredRoles.length > 0) {
        const hasRequired = panel.requiredRoles.some((rId) => member.roles.cache.has(rId));
        if (!hasRequired) {
          const reqNames = panel.requiredRoles
            .map((rId) => (guild.roles.cache.get(rId)?.name ? `@${guild.roles.cache.get(rId).name}` : `<@&${rId}>`))
            .join(' atau ');
          return interaction.editReply({
            content: `🛡️ **Syarat Belum Terpenuhi:** Anda harus memiliki minimal salah satu peran berikut terlebih dahulu: **${reqNames}**.`,
          });
        }
      }

      const selectedRoleIds = interaction.values || [];
      const panelRoleIds = (panel.roles || []).map((r) => r.roleId);

      // 3. Cek Max Select Limit
      if ((panel.type === 'toggle' || panel.type === 'multi') && panel.maxSelect && panel.maxSelect > 0) {
        if (selectedRoleIds.length > panel.maxSelect) {
          return interaction.editReply({
            content: `⚠️ **Batas Maksimal Terlampaui:** Panel ini membatasi pemilihan maksimal **${panel.maxSelect}** peran sekaligus. Silakan pilih paling banyak ${panel.maxSelect} peran.`,
          });
        }
      }

      // 4. Cek Min Select Limit
      if (panel.minSelect && panel.minSelect > 0 && selectedRoleIds.length < panel.minSelect) {
        return interaction.editReply({
          content: `⚠️ **Syarat Minimal Belum Terpenuhi:** Panel ini mengharuskan Anda memilih minimal **${panel.minSelect}** peran.`,
        });
      }

      const rolesToAdd = [];
      const rolesToRemove = [];
      const skippedRoles = [];

      // Logika pemilihan peran
      if (panel.type === 'verify' || panel.type === 'give_only') {
        for (const roleId of selectedRoleIds) {
          const role = guild.roles.cache.get(roleId);
          if (!role) continue;
          if (role.position >= botMember.roles.highest.position || role.managed || role.id === guild.id) {
            skippedRoles.push(role.name);
            continue;
          }
          if (!member.roles.cache.has(roleId)) {
            rolesToAdd.push(role);
          }
        }
      } else if (panel.type === 'remove_only') {
        for (const roleId of selectedRoleIds) {
          const role = guild.roles.cache.get(roleId);
          if (!role) continue;
          if (role.position >= botMember.roles.highest.position || role.managed || role.id === guild.id) {
            skippedRoles.push(role.name);
            continue;
          }
          if (member.roles.cache.has(roleId)) {
            rolesToRemove.push(role);
          }
        }
      } else if (panel.type === 'unique') {
        // Single exclusive
        const targetId = selectedRoleIds[0];
        if (targetId) {
          const targetRole = guild.roles.cache.get(targetId);
          if (targetRole && targetRole.position < botMember.roles.highest.position && !targetRole.managed && targetRole.id !== guild.id) {
            if (!member.roles.cache.has(targetId)) {
              rolesToAdd.push(targetRole);
            }
          } else if (targetRole) {
            skippedRoles.push(targetRole.name);
          }
        }

        // Hapus peran lain dari panel ini
        for (const roleId of panelRoleIds) {
          if (roleId !== targetId && member.roles.cache.has(roleId)) {
            const role = guild.roles.cache.get(roleId);
            if (role && role.position < botMember.roles.highest.position && !role.managed && role.id !== guild.id) {
              rolesToRemove.push(role);
            }
          }
        }
      } else {
        // Standard Multi/Toggle with Exclusive Groups support
        for (const roleId of selectedRoleIds) {
          const role = guild.roles.cache.get(roleId);
          if (!role) continue;

          if (role.position >= botMember.roles.highest.position || role.managed || role.id === guild.id) {
            skippedRoles.push(role.name);
            continue;
          }

          if (!member.roles.cache.has(roleId)) {
            rolesToAdd.push(role);
          }
        }

        for (const roleId of panelRoleIds) {
          if (!selectedRoleIds.includes(roleId)) {
            const role = guild.roles.cache.get(roleId);
            if (role && member.roles.cache.has(roleId)) {
              if (role.position < botMember.roles.highest.position && !role.managed && role.id !== guild.id) {
                rolesToRemove.push(role);
              }
            }
          }
        }
      }

      if (rolesToAdd.length > 0) {
        await member.roles.add(rolesToAdd.map((r) => r.id));
        for (const r of rolesToAdd) {
          LogManager.logReactionRole(guild, member, r, 'added', panel, 'Menu Dropdown').catch(() => {});
        }
      }

      if (rolesToRemove.length > 0) {
        await member.roles.remove(rolesToRemove.map((r) => r.id));
        for (const r of rolesToRemove) {
          LogManager.logReactionRole(guild, member, r, 'removed', panel, 'Menu Dropdown').catch(() => {});
        }
      }

      // Notifikasi DM jika diaktifkan
      if (panel.dmNotify && member.user && (rolesToAdd.length > 0 || rolesToRemove.length > 0)) {
        try {
          const dmEmbed = new EmbedBuilder()
            .setColor('#5865F2')
            .setTitle(`🎭 Pembaruan Peran • ${guild.name}`)
            .setDescription(`Pilihan peran Anda dari menu dropdown di **${guild.name}** telah diperbarui.`)
            .addFields(
              {
                name: '✅ Peran Diberikan',
                value: rolesToAdd.length > 0 ? rolesToAdd.map((r) => `@${r.name}`).join(', ') : '*(Tidak ada)*',
                inline: true,
              },
              {
                name: '❌ Peran Dilepas',
                value: rolesToRemove.length > 0 ? rolesToRemove.map((r) => `@${r.name}`).join(', ') : '*(Tidak ada)*',
                inline: true,
              }
            )
            .setFooter({ text: `${guild.name} • Pusat Notifikasi Peran Otomatis`, iconURL: guild.iconURL?.({ dynamic: true }) || undefined })
            .setTimestamp();
          await member.user.send({ embeds: [dmEmbed] }).catch(() => {});
        } catch (_) {}
      }

      const messages = [];
      if (rolesToAdd.length > 0) {
        messages.push(`✅ **Diberikan:** ${rolesToAdd.map((r) => `@${r.name}`).join(', ')}`);
      }
      if (rolesToRemove.length > 0) {
        messages.push(`❌ **Dilepas:** ${rolesToRemove.map((r) => `@${r.name}`).join(', ')}`);
      }
      if (skippedRoles.length > 0) {
        messages.push(`⚠️ **Dilewati (Hierarki / Izin Bot):** ${skippedRoles.join(', ')}`);
      }

      if (messages.length === 0) {
        return interaction.editReply({
          content: 'ℹ️ Tidak ada perubahan peran (peran Anda sudah sesuai dengan pilihan Anda).',
        });
      }

      const activeRoleNames = (panel.roles || [])
        .filter((r) => member.roles.cache.has(r.roleId))
        .map((r) => `@${r.roleName || guild.roles.cache.get(r.roleId)?.name || 'Role'}`);
      const activeStr = activeRoleNames.length > 0 ? activeRoleNames.join(', ') : '*(Tidak ada)*';

      return interaction.editReply({
        content: `🎭 **Pembaruan Role Anda:**\n${messages.join('\n')}\n\n📌 **Peran Aktif Anda di Panel Ini:** ${activeStr}`,
      });
    } catch (err) {
      console.error('[SELECT MENU ROLE UPDATE ERROR]', err);
      return interaction.editReply({
        content: '❌ Terjadi kendala saat memperbarui role Anda. Pastikan bot memiliki izin yang memadai.',
      });
    } finally {
      activeMenuLocks.delete(lockKey);
    }
  },
};
