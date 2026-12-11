const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const {
  getUserQuestData,
  BADGES_CATALOG,
} = require('../../utils/questManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('quest-admin')
    .setDescription('Kelola sistem misi harian, daily streak, dan lencana kehormatan member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('give-badge')
        .setDescription('Berikan lencana kehormatan / badge prestasi khusus kepada member')
        .addUserOption((opt) =>
          opt.setName('member').setDescription('Pilih member target').setRequired(true)
        )
        .addStringOption((opt) => {
          opt.setName('badge').setDescription('Pilih jenis lencana').setRequired(true);
          for (const [id, badge] of Object.entries(BADGES_CATALOG).slice(0, 25)) {
            opt.addChoices({ name: `${badge.emoji} ${badge.name}`, value: id });
          }
          return opt;
        })
    )
    .addSubcommand((sub) =>
      sub
        .setName('reset-daily')
        .setDescription('Reset misi harian member agar mendapat misi baru hari ini')
        .addUserOption((opt) =>
          opt.setName('member').setDescription('Pilih member target').setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('set-streak')
        .setDescription('Atur jumlah hari daily streak member')
        .addUserOption((opt) =>
          opt.setName('member').setDescription('Pilih member target').setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('jumlah')
            .setDescription('Jumlah hari streak yang baru')
            .setMinValue(0)
            .setMaxValue(999)
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const targetUser = interaction.options.getUser('member');

    if (targetUser.bot) {
      return interaction.reply({
        content: '❌ Bot Discord tidak dapat menerima pengelolaan quest atau streak.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const questData = getUserQuestData(interaction.guildId, targetUser.id);

    // 1. Berikan Badge
    if (sub === 'give-badge') {
      const badgeId = interaction.options.getString('badge');
      const badge = BADGES_CATALOG[badgeId];

      if (!badge) {
        return interaction.reply({
          content: '❌ Lencana tidak valid.',
          flags: MessageFlags.Ephemeral,
        });
      }

      if (!Array.isArray(questData.badges)) questData.badges = [];

      if (questData.badges.includes(badgeId)) {
        return interaction.reply({
          content: `⚠️ Member ${targetUser} sudah memiliki lencana ${badge.emoji} **${badge.name}**.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      questData.badges.push(badgeId);
      if (!Array.isArray(questData.equippedBadges)) questData.equippedBadges = [];
      if (questData.equippedBadges.length < 3) {
        questData.equippedBadges.push(badgeId);
      }

      const embed = BotEmbed.success(
        'Lencana Berhasil Diberikan!',
        `Admin ${interaction.user} telah menganugerahkan lencana ${badge.emoji} **${badge.name}** kepada ${targetUser}!\n` +
        `*Deskripsi: ${badge.desc}*`,
        interaction.guild
      );

      return interaction.reply({ embeds: [embed] });
    }

    // 2. Reset Daily Quests
    if (sub === 'reset-daily') {
      questData.daily = {
        date: null,
        quests: [],
        bonusClaimed: false,
      };
      // Regenerate immediately
      getUserQuestData(interaction.guildId, targetUser.id);

      const embed = BotEmbed.success(
        'Misi Harian Berhasil Direset!',
        `Misi harian untuk ${targetUser} telah direset. Member kini dapat melihat 3 misi baru dengan perintah \`/quests\`.`,
        interaction.guild
      );

      return interaction.reply({ embeds: [embed] });
    }

    // 3. Set Streak
    if (sub === 'set-streak') {
      const amount = interaction.options.getInteger('jumlah');
      questData.streak = amount;
      if (amount > (questData.highestStreak || 0)) {
        questData.highestStreak = amount;
      }

      const embed = BotEmbed.success(
        'Daily Streak Diperbarui!',
        `Streak harian untuk ${targetUser} kini diatur menjadi **${amount} Hari Beruntun**.`,
        interaction.guild
      );

      return interaction.reply({ embeds: [embed] });
    }
  },
};
