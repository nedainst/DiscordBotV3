const { SlashCommandBuilder } = require('discord.js');
const {
  createTriviaSession,
  buildTriviaEmbed,
  buildTriviaComponents,
} = require('../../utils/games/triviaGame.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('trivia')
    .setDescription('Ikuti Kuis Trivia Asah Otak berhadiah koin')
    .addStringOption((opt) =>
      opt
        .setName('kategori')
        .setDescription('Filter kategori kuis')
        .setRequired(false)
        .addChoices(
          { name: '🎮 Game & Esports', value: 'Game' },
          { name: '🔬 Sains & Teknologi', value: 'Sains' },
          { name: '🎬 Anime & Pop Culture', value: 'Anime' },
          { name: '🌍 Pengetahuan Umum', value: 'Umum' }
        )
    ),

  async execute(interaction) {
    const category = interaction.options.getString('kategori');
    const session = createTriviaSession(interaction.guildId, interaction.user.id, category);
    const embed = buildTriviaEmbed(session);
    const components = buildTriviaComponents(session);

    return interaction.reply({
      embeds: [embed],
      components,
    });
  },
};
