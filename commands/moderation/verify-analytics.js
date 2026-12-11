const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const VerifyIntelligence = require('../../utils/verifyIntelligence.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('verify-analytics')
    .setDescription('Tampilkan Dashboard Analitik, Rasio Kelulusan, & Deteksi Alt Akun Verifikasi')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  async execute(interaction) {
    const embed = VerifyIntelligence.buildAnalyticsDashboard(interaction.guildId, interaction.guild);

    return interaction.reply({
      embeds: [embed],
      flags: MessageFlags.Ephemeral,
    });
  },
};
