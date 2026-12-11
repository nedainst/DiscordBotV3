const {
  ContextMenuCommandBuilder,
  ApplicationCommandType,
  MessageFlags,
} = require('discord.js');
const { buildUserInfoPayload } = require('../../utils/userInfoBuilder.js');

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName('Lihat Info Member')
    .setType(ApplicationCommandType.User),

  async execute(interaction) {
    // Balas secara privat (ephemeral) agar tidak mengganggu obrolan umum saat klik kanan
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      const targetUser = interaction.targetUser;
      const payload = await buildUserInfoPayload(interaction.guild, targetUser, interaction.user);

      await interaction.editReply(payload);
    } catch (error) {
      console.error('[USER INFO CONTEXT MENU ERROR]', error);
      await interaction.editReply({
        content: '❌ Terjadi kesalahan saat mengambil informasi profil member.',
      });
    }
  },
};
