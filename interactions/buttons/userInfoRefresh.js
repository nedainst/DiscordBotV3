const { MessageFlags } = require('discord.js');
const { buildUserInfoPayload } = require('../../utils/userInfoBuilder.js');

module.exports = {
  customId: 'userinfo_refresh',

  async execute(interaction, client) {
    try {
      const parts = interaction.customId.split('|');
      const targetUserId = parts[1] || interaction.user.id;

      const targetUser = await client.users.fetch(targetUserId).catch(() => null);
      if (!targetUser) {
        return interaction.reply({
          content: '❌ Pengguna tidak ditemukan atau sudah tidak valid.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const payload = await buildUserInfoPayload(interaction.guild, targetUser, interaction.user);

      await interaction.update({
        embeds: payload.embeds,
        components: payload.components,
      });
    } catch (err) {
      console.error('[USERINFO REFRESH ERROR]', err);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: '⚠️ Gagal memperbarui data pengguna.',
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      }
    }
  },
};
