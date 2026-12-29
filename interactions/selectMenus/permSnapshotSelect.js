const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { restoreSnapshot } = require('../../utils/permissionSnapshotManager.js');
const { buildPermissionDashboard } = require('../../utils/permissionDashboard.js');
const { validateExecutor } = require('../../utils/permissionGuard.js');

module.exports = {
  customId: 'perm_snapshot_select',

  async execute(interaction) {
    // 1. Validasi Keamanan: Pemulihan snapshot massal membutuhkan Administrator atau Server Owner
    const isOwner = interaction.guild.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);

    if (!isOwner && !isAdmin) {
      return interaction.reply({
        content: '❌ Pemulihan (Restore) snapshot izin mencakup seluruh role server. Anda harus memiliki izin Administrator atau sebagai Server Owner.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const auth = validateExecutor(interaction, null);
    if (!auth.allowed) {
      return interaction.reply({
        embeds: [auth.errorEmbed],
        flags: MessageFlags.Ephemeral,
      });
    }

    const snapshotId = interaction.values[0];

    try {
      await interaction.deferUpdate();

      const result = await restoreSnapshot(interaction.guild, snapshotId, interaction.user);

      if (!result.success) {
        return interaction.followUp({
          content: `❌ Gagal memulihkan snapshot: ${result.reason}`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const dashboard = buildPermissionDashboard(
        interaction.guildId,
        interaction.guild,
        null,
        'snapshot'
      );

      let msg = `✅ **Pemulihan Snapshot Berhasil Diterapkan!**\n` +
        `• **ID Snapshot:** \`${snapshotId}\`\n` +
        `• **Role Berhasil Dipulihkan:** **${result.restoredCount} role**\n` +
        `• **Role Dilewati (Managed / Hierarki Bot):** ${result.skippedCount} role`;

      if (result.errors && result.errors.length > 0) {
        msg += `\n⚠️ *Terdapat catatan:* ${result.errors.slice(0, 3).join(', ')}`;
      }

      await interaction.followUp({
        content: msg,
        flags: MessageFlags.Ephemeral,
      });

      return interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    } catch (err) {
      console.error('[PERM SNAPSHOT RESTORE ERROR]', err);
      if (interaction.deferred || interaction.replied) {
        return interaction.followUp({
          content: `❌ Terjadi kesalahan saat memulihkan snapshot: ${err.message}`,
          flags: MessageFlags.Ephemeral,
        });
      }
      return interaction.reply({
        content: `❌ Terjadi kesalahan saat memulihkan snapshot: ${err.message}`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
