const crypto = require('crypto');
const { MessageFlags } = require('discord.js');
const fun = require('../../utils/entertainment/funEngine.js');

module.exports = {
  customId: [
    'fun_tod',
    'fun_wyr',
    'fun_khodam_reroll',
    'fun_ship_random',
    'fun_fortune_me',
    'fun_imp_new',
    'fun_imp_join',
    'fun_imp_start',
    'fun_imp_cancel',
    'fun_imp_word',
    'fun_imp_reveal',
  ],

  async execute(interaction) {
    const [baseId, p1, p2] = interaction.customId.split('|');

    // 1. Truth or Dare
    if (baseId === 'fun_tod') {
      const payload = fun.buildTodPayload(p1 || 'random', p2 || 'seru', interaction.user);
      return interaction.reply(payload);
    }

    // 2. Would You Rather (Vote or Next)
    if (baseId === 'fun_wyr') {
      if (p1 === 'next') {
        const fresh = fun.createWyrSession();
        return interaction.reply(fun.buildWyrPayload(fresh));
      }
      const session = fun.getWyrSession(p2);
      if (!session) {
        return interaction.reply({
          content: '⏳ Pertanyaan ini sudah kedaluwarsa. Klik **Soal Baru** atau `/fun wyr`!',
          flags: MessageFlags.Ephemeral,
        });
      }
      fun.voteWyr(session, interaction.user.id, p1);
      return interaction.update(fun.buildWyrPayload(session));
    }

    // 3. Khodam Gacha Reroll
    if (baseId === 'fun_khodam_reroll') {
      const targetUser =
        (p1 && (interaction.guild?.members.cache.get(p1)?.user || (await interaction.client.users.fetch(p1).catch(() => null)))) ||
        interaction.user;
      return interaction.reply(fun.buildKhodamPayload(targetUser, true));
    }

    // 4. Random Ship in Server
    if (baseId === 'fun_ship_random') {
      const humans = [...(interaction.guild?.members.cache.values() || [])].filter((m) => !m.user.bot);
      let partner = interaction.user;
      const others = humans.filter((m) => m.id !== interaction.user.id);
      if (others.length > 0) {
        partner = others[crypto.randomInt(0, others.length)].user;
      }
      return interaction.reply(fun.buildShipPayload(interaction.user, partner));
    }

    // 5. Daily Fortune
    if (baseId === 'fun_fortune_me') {
      return interaction.reply(fun.buildFortunePayload(interaction.user));
    }

    // 6. Impostor Party
    if (baseId === 'fun_imp_new') {
      const game = fun.createImpostorLobby(interaction.guildId, interaction.user);
      return interaction.reply(fun.buildImpostorPayload(game));
    }

    const impGame = fun.getImpostorGame(p1);
    if (!impGame) {
      return interaction.reply({
        content: '⏳ Sesi Tebak Impostor ini sudah berakhir. Mulai lobi baru lewat `/fun impostor`!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (baseId === 'fun_imp_join') {
      const res = fun.joinImpostorLobby(impGame, interaction.user);
      if (!res.ok) return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
      return interaction.update(fun.buildImpostorPayload(impGame));
    }

    if (baseId === 'fun_imp_start') {
      if (interaction.user.id !== impGame.hostId) {
        return interaction.reply({ content: '❌ Hanya Host lobi yang bisa memulai ronde!', flags: MessageFlags.Ephemeral });
      }
      const res = fun.startImpostorGame(impGame);
      if (!res.ok) return interaction.reply({ content: `❌ ${res.reason}`, flags: MessageFlags.Ephemeral });
      return interaction.update(fun.buildImpostorPayload(impGame));
    }

    if (baseId === 'fun_imp_cancel') {
      if (interaction.user.id !== impGame.hostId) {
        return interaction.reply({ content: '❌ Hanya Host lobi yang bisa membatalkan.', flags: MessageFlags.Ephemeral });
      }
      return interaction.update({
        content: '❌ Lobi Tebak Impostor dibatalkan oleh Host.',
        embeds: [],
        components: [],
      });
    }

    if (baseId === 'fun_imp_word') {
      const isParticipant = impGame.players.some((p) => p.id === interaction.user.id);
      if (!isParticipant) {
        return interaction.reply({ content: '❌ Kamu bukan peserta di ronde ini.', flags: MessageFlags.Ephemeral });
      }
      const myWord = interaction.user.id === impGame.impostorId ? impGame.impostorWord : impGame.citizenWord;
      return interaction.reply({
        content:
          `🔑 **Kata Rahasiamu:** \`${myWord}\`\n` +
          '_Jangan sebut kata ini secara langsung! Berikan petunjuk halus di chat/voice dan amati apakah kata orang lain terasa beda darimu!_',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (baseId === 'fun_imp_reveal') {
      if (interaction.user.id !== impGame.hostId) {
        return interaction.reply({ content: '❌ Hanya Host yang bisa membuka hasil lebih cepat!', flags: MessageFlags.Ephemeral });
      }
      const res = fun.resolveImpostorGame(impGame);
      return interaction.update(fun.buildImpostorPayload(impGame, res));
    }
  },
};
