const { SlashCommandBuilder } = require('discord.js');
const { buildTenorPanel } = require('../../utils/tenorManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tenor-panel')
    .setDescription('Membuka Tenor GIF Hub & Explorer Dashboard interaktif di channel ini'),

  async execute(interaction) {
    const panel = buildTenorPanel();
    return interaction.reply(panel);
  },
};
