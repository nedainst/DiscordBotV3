const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const { buildPermissionDashboard } = require('../../utils/permissionDashboard.js');
const { validateExecutor } = require('../../utils/permissionGuard.js');
const { autoFixEveryoneRole } = require('../../utils/permissionScanner.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-permissions')
    .setDescription('Panel Kontrol & Audit Keamanan Izin Discord (Permissions Matrix, Audit & Anti-Nuke Snapshot)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addRoleOption((opt) =>
      opt
        .setName('role')
        .setDescription('Role yang ingin langsung dikonfigurasi izinnya (opsional)')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('tindakan')
        .setDescription('Pilih menu atau aksi cepat yang ingin dibuka')
        .setRequired(false)
        .addChoices(
          { name: '📋 Buka Panel Izin Role (Default)', value: 'panel' },
          { name: '🛡️ Audit Keamanan & Scan Celah Server', value: 'audit' },
          { name: '💾 Cadangan & Snapshot Izin (Anti-Nuke)', value: 'snapshot' },
          { name: '⚡ Amankan & Karantina Celah @everyone', value: 'autofix' }
        )
    ),

  async execute(interaction) {
    // 1. Validasi Keamanan Eksekutor
    const auth = validateExecutor(interaction, null);
    if (!auth.allowed) {
      return interaction.reply({
        embeds: [auth.errorEmbed],
        flags: MessageFlags.Ephemeral,
      });
    }

    const role = interaction.options.getRole('role');
    const tindakan = interaction.options.getString('tindakan') || 'panel';

    // Aksi Cepat: Karantina @everyone
    if (tindakan === 'autofix') {
      const fixResult = await autoFixEveryoneRole(interaction.guild, interaction.user);
      const dashboard = buildPermissionDashboard(interaction.guildId, interaction.guild, null, 'audit');

      return interaction.reply({
        content: `✅ **Berhasil Mengamankan Server:** Seluruh celah izin berbahaya pada role **@everyone** telah dicabut (-${fixResult.removedCount} izin berbahaya dilepas).`,
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // Tab Pilihan Langsung
    let targetTab = 'overview';
    if (tindakan === 'audit') {
      targetTab = 'audit';
    } else if (tindakan === 'snapshot') {
      targetTab = 'snapshot';
    }

    const dashboard = buildPermissionDashboard(
      interaction.guildId,
      interaction.guild,
      role,
      targetTab
    );

    return interaction.reply({
      embeds: [dashboard.embed],
      components: dashboard.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
