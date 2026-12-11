const { MessageFlags } = require('discord.js');
const {
  getTriviaSession,
  answerTrivia,
  buildTriviaEmbed,
  buildTriviaComponents,
  createTriviaSession,
} = require('../../utils/games/triviaGame.js');

module.exports = {
  customId: ['trivia_ans', 'trivia_again'],

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const action = parts[0];

    // Soal Berikutnya
    if (action === 'trivia_again') {
      const newSession = createTriviaSession(interaction.guildId, interaction.user.id);
      return interaction.update({
        embeds: [buildTriviaEmbed(newSession)],
        components: buildTriviaComponents(newSession),
      });
    }

    const gameId = parts[1];
    const choiceIndex = parseInt(parts[2], 10);

    const session = getTriviaSession(gameId);
    if (!session) {
      return interaction.reply({
        content: '⚠️ Sesi kuis ini telah kedaluwarsa atau sudah dijawab.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (interaction.user.id !== session.userId) {
      return interaction.reply({
        content: '⛔ Ini adalah kuis untuk pemain yang memulainya!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (session.status !== 'waiting') {
      return interaction.reply({
        content: '⚠️ Pertanyaan ini sudah Anda jawab sebelumnya.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const result = answerTrivia(session, choiceIndex);
    const embed = buildTriviaEmbed(session, result);
    const components = buildTriviaComponents(session, result);

    return interaction.update({
      embeds: [embed],
      components,
    });
  },
};
