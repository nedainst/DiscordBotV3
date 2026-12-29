const { MessageFlags } = require('discord.js');
const fun = require('../../utils/entertainment/funEngine.js');

module.exports = {
  customId: 'fun_imp_vote',

  async execute(interaction) {
    const gameId = interaction.customId.split('|')[1];
    const game = fun.getImpostorGame(gameId);
    if (!game) {
      return interaction.reply({
        content: '⏳ Sesi Tebak Impostor ini sudah berakhir.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const suspectId = interaction.values?.[0];
    const res = fun.voteImpostor(game, interaction.user.id, suspectId);
    if (!res.ok) {
      return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
    }

    if (res.allVoted) {
      const resolved = fun.resolveImpostorGame(game);
      return interaction.update(fun.buildImpostorPayload(game, resolved));
    }

    await interaction.update(fun.buildImpostorPayload(game));
    return interaction
      .followUp({
        content: `🗳️ Suaramu untuk mencurigai <@${suspectId}> telah dicatat secara rahasia!`,
        flags: MessageFlags.Ephemeral,
      })
      .catch(() => {});
  },
};
