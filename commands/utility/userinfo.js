const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { buildUserInfoPayload } = require('../../utils/userInfoBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Menampilkan informasi profil, lencana, peran, dan riwayat pengguna')
    .addUserOption((opt) =>
      opt
        .setName('target')
        .setDescription('Pilih pengguna yang ingin diperiksa informasinya (opsional)')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('rahasia')
        .setDescription('Kirimkan pesan hanya kepada Anda (Ephemeral)')
        .setRequired(false)
    ),

  async execute(interaction) {
    const isEphemeral = interaction.options.getBoolean('rahasia') || false;

    // Defer reply untuk menjamin waktu fetch banner & flags akun pengguna tanpa timeout
    await interaction.deferReply({
      flags: isEphemeral ? MessageFlags.Ephemeral : undefined,
    });

    try {
      const targetUser = interaction.options.getUser('target') || interaction.user;
      const payload = await buildUserInfoPayload(interaction.guild, targetUser, interaction.user);

      await interaction.editReply(payload);
    } catch (error) {
      console.error('[USERINFO ERROR]', error);
      await interaction.editReply({
        content: '❌ Terjadi kesalahan saat mengumpulkan data profil pengguna. Silakan coba sesaat lagi.',
      });
    }
  },
};
