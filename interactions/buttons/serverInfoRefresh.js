const { MessageFlags } = require('discord.js');
const { buildServerInfoPayload } = require('../../utils/serverInfoBuilder.js');

module.exports = {
  customId: 'serverinfo_refresh',

  async execute(interaction) {
    try {
      if (!interaction.guild) {
        return interaction.reply({
          content: '❌ Perintah ini hanya dapat dijalankan di dalam server.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const payload = await buildServerInfoPayload(interaction.guild, interaction.user);

      await interaction.update({
        embeds: payload.embeds,
        components: payload.components,
      });
    } catch (err) {
      console.error('[SERVERINFO REFRESH ERROR]', err);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: '⚠️ Gagal memperbarui data server.',
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      }
    }
  },
};
