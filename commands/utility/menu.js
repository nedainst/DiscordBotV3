const {
  SlashCommandBuilder,
  MessageFlags,
} = require('discord.js');
const {
  buildVerifyNavigation,
  buildModNavigation,
  buildSecurityNavigation,
  buildSetupNavigation,
  buildInfoNavigation,
  buildEcoNavigation,
  buildLevelNavigation,
  buildGameNavigation,
  buildProtectNavigation,
} = require('../../utils/featureNavigation.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('menu')
    .setDescription('Pusat Layanan, Status Akun & Navigasi Terpadu Server')
    .addStringOption((opt) =>
      opt
        .setName('sistem')
        .setDescription('Pilih sistem server yang ingin Anda buka')
        .setRequired(true)
        .addChoices(
          { name: '🛡️ Sistem Verifikasi (Status & Akun)', value: 'verify' },
          { name: '⚖️ Moderasi (Catatan Sanksi & Banding)', value: 'mod' },
          { name: '🚨 Keamanan & Transparansi Server', value: 'security' },
          { name: '⚙️ Direktori Layanan & Saluran Server', value: 'setup' },
          { name: '👤 Informasi Member & Profil Personal', value: 'info' },
          { name: '💰 Ekonomi, Dompet Saldo & Toko', value: 'eco' },
          { name: '⭐ Leveling, Kartu Peringkat & XP', value: 'level' },
          { name: '🎮 Arcade Mini Games & Hiburan', value: 'game' },
          { name: '🔒 Hak Akses, Proteksi & Izin Akun', value: 'protect' }
        )
    ),

  async execute(interaction) {
    const sistem = interaction.options.getString('sistem');
    let nav;

    if (sistem === 'verify') {
      nav = buildVerifyNavigation(interaction.guild, interaction.member, 'member');
    } else if (sistem === 'mod') {
      nav = buildModNavigation(interaction.guild, interaction.member, 'member');
    } else if (sistem === 'security') {
      nav = buildSecurityNavigation(interaction.guild, interaction.member, 'member');
    } else if (sistem === 'setup') {
      nav = buildSetupNavigation(interaction.guild, interaction.member, 'member');
    } else if (sistem === 'info') {
      nav = buildInfoNavigation(interaction.guild, interaction.member, 'member');
    } else if (sistem === 'eco') {
      nav = buildEcoNavigation(interaction.guild, interaction.member, 'member');
    } else if (sistem === 'level') {
      nav = buildLevelNavigation(interaction.guild, interaction.member, 'member');
    } else if (sistem === 'game') {
      nav = buildGameNavigation(interaction.guild, interaction.member, 'member');
    } else if (sistem === 'protect') {
      nav = buildProtectNavigation(interaction.guild, interaction.member, 'member');
    }

    if (!nav) {
      return interaction.reply({
        content: '⚠️ Menu navigasi sistem tidak ditemukan.',
        flags: MessageFlags.Ephemeral,
      });
    }

    return interaction.reply({
      embeds: [nav.embed],
      components: nav.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
