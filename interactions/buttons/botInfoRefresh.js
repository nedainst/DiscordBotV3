const { MessageFlags } = require('discord.js');
const { buildBotInfoPayload } = require('../../utils/botInfoBuilder.js');

module.exports = {
  customId: 'botinfo_refresh',

  async execute(interaction, client) {
    try {
      const payload = await buildBotInfoPayload(client, interaction);

      await interaction.update({
        embeds: payload.embeds,
        components: payload.components,
      });
    } catch (err) {
      console.error('[BOTINFO REFRESH ERROR]', err);
      if (!interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: '⚠️ Gagal memperbarui statistik bot.',
          flags: MessageFlags.Ephemeral,
        }).catch(() => {});
      }
    }
  },
};
