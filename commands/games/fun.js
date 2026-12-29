const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const fun = require('../../utils/entertainment/funEngine.js');
const world = require('../../utils/entertainment/worldEngine.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('fun')
    .setDescription('Pusat Hiburan, Pet, Mancing, World Boss & Party Games anti-bosan!')
    .addSubcommand((sub) =>
      sub.setName('hub').setDescription('Buka Menu Pusat Hiburan & Party Games')
    )
    .addSubcommand((sub) =>
      sub
        .setName('tod')
        .setDescription('Main Truth or Dare interaktif (3 Level)')
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('Pilih Truth, Dare, atau Acak')
            .addChoices(
              { name: '🎲 Truth (Jujur)', value: 'truth' },
              { name: '🔥 Dare (Tantangan)', value: 'dare' },
              { name: '🎯 Acak', value: 'random' }
            )
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('level')
            .setDescription('Pilih tingkat intensitas')
            .addChoices(
              { name: '🟢 Santai', value: 'santai' },
              { name: '🟡 Seru', value: 'seru' },
              { name: '🔥 Deep / Spicy', value: 'spicy' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('wyr').setDescription('Main Pilih Mana? (Would You Rather) dengan Live Voting')
    )
    .addSubcommand((sub) =>
      sub
        .setName('khodam')
        .setDescription('Cek Khodam pendamping & Power Level dengan Kartu Koleksi PNG')
        .addUserOption((opt) =>
          opt.setName('user').setDescription('Member yang ingin dicek khodamnya (kosongkan untuk diri sendiri)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('ship')
        .setDescription('Hitung kecocokan 2 member dengan Kartu Visual Ship Meter')
        .addUserOption((opt) =>
          opt.setName('user1').setDescription('Member pertama').setRequired(true)
        )
        .addUserOption((opt) =>
          opt.setName('user2').setDescription('Member kedua (kosongkan untuk dipasangkan denganmu)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('ramalan').setDescription('Cek Ramalan Hoki Harian (Angka, Warna & Mood) dengan Kartu PNG')
    )
    .addSubcommand((sub) =>
      sub
        .setName('8ball')
        .setDescription('Tanya apa saja kepada Bola Ajaib 8-Ball')
        .addStringOption((opt) =>
          opt.setName('pertanyaan').setDescription('Pertanyaan yang ingin ditanyakan').setRequired(true).setMaxLength(200)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('impostor').setDescription('Buat lobi game party Tebak Siapa Impostor? (3-8 Pemain)')
    )
    .addSubcommand((sub) =>
      sub.setName('pet').setDescription('Adopsi & rawat Virtual Companion Pet (Petualangan, Evolusi & Bonus Boss Raid!)')
    )
    .addSubcommand((sub) =>
      sub.setName('mancing').setDescription('Main Mancing Mania, koleksi ikan Mythic, jual koin & upgrade joran!')
    )
    .addSubcommand((sub) =>
      sub.setName('boss').setDescription('Spawn Server Co-Op World Boss Raid untuk diserang bareng seluruh channel!')
    )
    .addSubcommand((sub) =>
      sub.setName('quests').setDescription('Buka Papan Misi Harian & Daily Streak berhadiah koin + XP')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand(false) || 'hub';

    if (sub === 'hub') {
      return interaction.reply(fun.buildFunHubPayload(interaction.user));
    }

    if (sub === 'tod') {
      const mode = interaction.options.getString('mode') || 'random';
      const level = interaction.options.getString('level') || 'seru';
      return interaction.reply(fun.buildTodPayload(mode, level, interaction.user));
    }

    if (sub === 'wyr') {
      const session = fun.createWyrSession();
      return interaction.reply(fun.buildWyrPayload(session));
    }

    if (sub === 'khodam') {
      const target = interaction.options.getUser('user') || interaction.user;
      return interaction.reply(fun.buildKhodamPayload(target, false));
    }

    if (sub === 'ship') {
      const u1 = interaction.options.getUser('user1');
      const u2 = interaction.options.getUser('user2') || interaction.user;
      return interaction.reply(fun.buildShipPayload(u1, u2));
    }

    if (sub === 'ramalan') {
      return interaction.reply(fun.buildFortunePayload(interaction.user));
    }

    if (sub === '8ball') {
      const q = interaction.options.getString('pertanyaan');
      return interaction.reply(fun.buildEightBallPayload(q, interaction.user));
    }

    if (sub === 'impostor') {
      const game = fun.createImpostorLobby(interaction.guildId, interaction.user);
      return interaction.reply(fun.buildImpostorPayload(game));
    }

    if (sub === 'pet') {
      return interaction.reply(world.buildPetPayload(interaction.guildId, interaction.user));
    }

    if (sub === 'mancing') {
      const res = world.castFishingRod(interaction.guildId, interaction.user);
      if (!res.ok) return interaction.reply({ content: res.error, flags: MessageFlags.Ephemeral });
      return interaction.reply(res.payload);
    }

    if (sub === 'boss') {
      const boss = world.spawnBoss(interaction.guildId);
      return interaction.reply(world.buildBossPayload(boss));
    }

    if (sub === 'quests') {
      const { buildQuestsPanel } = require('../../utils/questDashboard.js');
      const panel = buildQuestsPanel(interaction.guild, interaction.user, interaction.member);
      return interaction.reply({
        embeds: [panel.embed],
        components: panel.components,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
