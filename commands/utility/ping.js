const { SlashCommandBuilder } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Cek latensi dan respon bot Discord'),

  async execute(interaction, client) {
    await interaction.reply({
      embeds: [BotEmbed.info('🏓 Pong!', 'Mengukur latensi bot...')],
    });
    const sent = await interaction.fetchReply();

    const roundtripLatency = sent.createdTimestamp - interaction.createdTimestamp;
    const websocketLatency = client.ws.ping;

    await interaction.editReply({
      embeds: [
        BotEmbed.info(
          '🏓 Pong! Status Latensi',
          `📡 **WebSocket Latency:** \`${websocketLatency}ms\`\n⚡ **Roundtrip Latency:** \`${roundtripLatency}ms\``
        ),
      ],
    });
  },
};
