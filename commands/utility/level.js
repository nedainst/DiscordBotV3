const {
  SlashCommandBuilder,
  MessageFlags,
} = require('discord.js');
const {
  buildMemberLevelHub,
  buildLeaderboardPayload,
} = require('../../utils/levelManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('level')
    .setDescription('Sistem Leveling Terpadu — Profil XP, Sumber Ekosistem, Achievement, Leaderboard & Hadiah Role')
    .addSubcommand((sub) =>
      sub
        .setName('menu')
        .setDescription('Buka Pusat Navigasi Sistem Leveling & XP Server')
        .addStringOption((opt) =>
          opt
            .setName('tampilan')
            .setDescription('Mode tampilan panel (otomatis menyesuaikan izin Anda)')
            .setRequired(false)
            .addChoices(
              { name: 'Mode Member', value: 'member' },
              { name: 'Mode Admin', value: 'admin' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('rank')
        .setDescription('Lihat profil level, progres XP, saldo ekosistem, achievement & hadiah role')
        .addUserOption((opt) =>
          opt
            .setName('user')
            .setDescription('Member yang ingin dilihat (default: diri sendiri)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('leaderboard')
        .setDescription('Tampilkan papan peringkat server (Top XP, Chat, Voice, & Streak)')
        .addIntegerOption((opt) =>
          opt
            .setName('halaman')
            .setDescription('Nomor halaman (default: 1)')
            .setMinValue(1)
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('filter')
            .setDescription('Urutkan peringkat berdasarkan kategori')
            .addChoices(
              { name: 'Top Level & XP', value: 'xp' },
              { name: 'Top Chat Teraktif', value: 'messages' },
              { name: 'Top Voice Terlama', value: 'voice' },
              { name: 'Top Streak Harian', value: 'streak' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('rewards')
        .setDescription('Lihat daftar hadiah role (Role Rewards) & progres membukanya')
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    if (subcommand === 'menu') {
      const tampilan = interaction.options.getString('tampilan') || 'auto';
      const { buildLevelNavigation } = require('../../utils/featureNavigation.js');
      const nav = buildLevelNavigation(interaction.guild, interaction.member, tampilan);
      return interaction.reply({
        embeds: [nav.embed],
        components: nav.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (subcommand === 'rank') {
      const targetUser = interaction.options.getUser('user') || interaction.user;
      if (targetUser.bot) {
        return interaction.reply({
          content: 'Akun bot tidak memiliki data level atau XP.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const targetMember =
        interaction.guild.members.cache.get(targetUser.id) ||
        (await interaction.guild.members.fetch(targetUser.id).catch(() => null));

      const payload = buildMemberLevelHub(interaction.guild, targetUser, targetMember, 'profile');
      return interaction.reply(payload);
    }

    if (subcommand === 'leaderboard') {
      const targetPage = interaction.options.getInteger('halaman') || 1;
      const filterMode = interaction.options.getString('filter') || 'xp';
      const payload = buildLeaderboardPayload(interaction.guild, targetPage, interaction.user.id, filterMode);
      return interaction.reply(payload);
    }

    if (subcommand === 'rewards') {
      const payload = buildMemberLevelHub(interaction.guild, interaction.user, interaction.member, 'rewards');
      return interaction.reply({ ...payload, flags: MessageFlags.Ephemeral });
    }
  },
};
