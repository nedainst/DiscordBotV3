const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const {
  getUserData,
  getRankTier,
  addXp,
  setXp,
  setLevel,
  resetUser,
} = require('../../utils/levelManager.js');
const { buildLevelNavigation } = require('../../utils/featureNavigation.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('level-admin')
    .setDescription('Pusat Pengelolaan Leveling, Pengaturan XP & Reset Server (Khusus Staff/Admin)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    // 0. MENU
    .addSubcommand((sub) =>
      sub
        .setName('menu')
        .setDescription('Buka Dashboard Manajemen Leveling Server')
    )
    // 1. TAMBAH-XP
    .addSubcommand((sub) =>
      sub
        .setName('tambah-xp')
        .setDescription('Tambahkan sejumlah XP ke akun member')
        .addUserOption((opt) => opt.setName('member').setDescription('Pilih target member').setRequired(true))
        .addIntegerOption((opt) => opt.setName('jumlah').setDescription('Jumlah XP yang ingin ditambahkan').setMinValue(1).setRequired(true))
    )
    // 2. KURANGI-XP
    .addSubcommand((sub) =>
      sub
        .setName('kurangi-xp')
        .setDescription('Kurangi sejumlah XP dari akun member')
        .addUserOption((opt) => opt.setName('member').setDescription('Pilih target member').setRequired(true))
        .addIntegerOption((opt) => opt.setName('jumlah').setDescription('Jumlah XP yang ingin dikurangi').setMinValue(1).setRequired(true))
    )
    // 3. SET-LEVEL
    .addSubcommand((sub) =>
      sub
        .setName('set-level')
        .setDescription('Atur level member ke angka tertentu secara instan')
        .addUserOption((opt) => opt.setName('member').setDescription('Pilih target member').setRequired(true))
        .addIntegerOption((opt) => opt.setName('level').setDescription('Level baru (0 - 250)').setMinValue(0).setMaxValue(250).setRequired(true))
    )
    // 4. RESET-MEMBER
    .addSubcommand((sub) =>
      sub
        .setName('reset-member')
        .setDescription('Reset seluruh XP & Level seorang member kembali ke 0')
        .addUserOption((opt) => opt.setName('member').setDescription('Pilih target member').setRequired(true))
    )
    // 5. RESET-SERVER
    .addSubcommand((sub) =>
      sub
        .setName('reset-server')
        .setDescription('Hapus dan reset seluruh papan peringkat XP server')
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();

    // 0. MENU
    if (subcommand === 'menu') {
      const nav = buildLevelNavigation(interaction.guild, interaction.member, 'admin');
      return interaction.reply({
        embeds: [nav.embed],
        components: nav.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // 1. Tambah XP
    if (subcommand === 'tambah-xp') {
      const targetUser = interaction.options.getUser('member');
      const amount = interaction.options.getInteger('jumlah');

      if (targetUser.bot) {
        return interaction.editReply({ content: '❌ Bot Discord tidak dapat diberikan XP.' });
      }

      const res = addXp(interaction.guildId, targetUser.id, amount);
      const tier = getRankTier(res.newLevel);

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'XP Berhasil Ditambahkan',
            `Berhasil menambahkan **+${amount.toLocaleString('id-ID')} XP** ke akun ${targetUser}!\n\n` +
            `• **Level Saat Ini:** ${tier.emoji} Level ${res.newLevel}\n` +
            `• **Total XP Baru:** \`${res.totalXp.toLocaleString('id-ID')} XP\`${res.leveledUp ? '\n🎉 *Member ini mengalami kenaikan level!*' : ''}`
          ),
        ],
      });
    }

    // 2. Kurangi XP
    if (subcommand === 'kurangi-xp') {
      const targetUser = interaction.options.getUser('member');
      const amount = interaction.options.getInteger('jumlah');

      if (targetUser.bot) {
        return interaction.editReply({ content: '❌ Bot Discord tidak memiliki data XP.' });
      }

      const currentData = getUserData(interaction.guildId, targetUser.id);
      const newTotal = Math.max(0, (currentData.xp || 0) - amount);
      const res = setXp(interaction.guildId, targetUser.id, newTotal);
      const tier = getRankTier(res.newLevel);

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'XP Berhasil Dikurangi',
            `Berhasil mengurangi **-${amount.toLocaleString('id-ID')} XP** dari akun ${targetUser}.\n\n` +
            `• **Level Baru:** ${tier.emoji} Level ${res.newLevel}\n` +
            `• **Sisa Total XP:** \`${res.totalXp.toLocaleString('id-ID')} XP\``
          ),
        ],
      });
    }

    // 3. Set Level
    if (subcommand === 'set-level') {
      const targetUser = interaction.options.getUser('member');
      const targetLvl = interaction.options.getInteger('level');

      if (targetUser.bot) {
        return interaction.editReply({ content: '❌ Bot Discord tidak dapat diatur levelnya.' });
      }

      const res = setLevel(interaction.guildId, targetUser.id, targetLvl);
      const tier = getRankTier(res.newLevel);

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Level Berhasil Disetel',
            `Berhasil mengatur level akun ${targetUser} menjadi **Level ${res.newLevel}** (${tier.emoji} ${tier.name})!\n\n` +
            `• **Total XP Disesuaikan:** \`${res.totalXp.toLocaleString('id-ID')} XP\``
          ),
        ],
      });
    }

    // 4. Reset Member
    if (subcommand === 'reset-member') {
      const targetUser = interaction.options.getUser('member');
      resetUser(interaction.guildId, targetUser.id);

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Data Member Direset',
            `Seluruh riwayat XP, level, dan statistik pesan/suara milik ${targetUser} telah berhasil direset ke 0.`
          ),
        ],
      });
    }

    // 5. Reset Server
    if (subcommand === 'reset-server') {
      const confirmRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('btn_level_reset_confirm')
          .setLabel('Ya, Hapus Seluruh Data XP Server')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('🗑️'),
        new ButtonBuilder()
          .setCustomId('btn_level_reset_cancel')
          .setLabel('Batalkan')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('❌')
      );

      return interaction.editReply({
        embeds: [
          BotEmbed.warning(
            'Konfirmasi Reset Seluruh Data Leveling Server',
            `⚠️ **PERINGATAN KERAS:** Tindakan ini akan **MENGHAPUS PERMANEN** seluruh progres XP, level, dan riwayat peringkat seluruh member di server **${interaction.guild.name}**!\n\n` +
            `Tindakan ini **tidak dapat dibatalkan**. Apakah Anda yakin ingin melanjutkan?`
          ),
        ],
        components: [confirmRow],
      });
    }
  },
};
