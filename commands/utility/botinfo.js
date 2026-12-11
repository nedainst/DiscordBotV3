const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { buildBotInfoPayload } = require('../../utils/botInfoBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('botinfo')
    .setDescription('Menampilkan statistik performa, spesifikasi host, latensi, dan status modul bot')
    .addBooleanOption((opt) =>
      opt
        .setName('rahasia')
        .setDescription('Kirimkan statistik hanya kepada Anda (Ephemeral)')
        .setRequired(false)
    ),

  async execute(interaction, client) {
    const isEphemeral = interaction.options.getBoolean('rahasia') || false;
    await interaction.deferReply({
      flags: isEphemeral ? MessageFlags.Ephemeral : undefined,
    });

    try {
      const payload = await buildBotInfoPayload(client, interaction);
      await interaction.editReply(payload);
    } catch (error) {
      console.error('[BOTINFO ERROR]', error);
      await interaction.editReply({
        content: '❌ Terjadi kesalahan saat memuat metrik bot. Silakan coba sesaat lagi.',
      });
    }
  },
};
