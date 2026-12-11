const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { buildServerInfoPayload } = require('../../utils/serverInfoBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('Menampilkan informasi lengkap mengenai server, statistik anggota, saluran, dan keamanan')
    .addBooleanOption((opt) =>
      opt
        .setName('rahasia')
        .setDescription('Kirimkan ringkasan hanya kepada Anda (Ephemeral)')
        .setRequired(false)
    ),

  async execute(interaction) {
    if (!interaction.guild) {
      return interaction.reply({
        content: '❌ Perintah ini hanya dapat dijalankan di dalam server.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const isEphemeral = interaction.options.getBoolean('rahasia') || false;
    await interaction.deferReply({
      flags: isEphemeral ? MessageFlags.Ephemeral : undefined,
    });

    try {
      const payload = await buildServerInfoPayload(interaction.guild, interaction.user);
      await interaction.editReply(payload);
    } catch (error) {
      console.error('[SERVERINFO ERROR]', error);
      await interaction.editReply({
        content: '❌ Terjadi kesalahan saat memuat data server. Silakan coba sesaat lagi.',
      });
    }
  },
};
