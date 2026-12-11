const { MessageFlags } = require('discord.js');
const {
  claimAllQuests,
  getUserQuestData,
} = require('../../utils/questManager.js');
const {
  buildQuestsPanel,
  buildBadgesPanel,
  buildProfilePanel,
} = require('../../utils/questDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: [
    'quest_claim_all',
    'quest_refresh',
    'quest_view_badges',
    'quest_view_profile',
  ],

  async execute(interaction) {
    const [action, targetUserId] = interaction.customId.split('|');

    // Pastikan hanya pemilik atau pengklik yang memproses datanya sendiri
    const user = interaction.user;
    const member = interaction.member;
    const guild = interaction.guild;

    // 1. Klaim Semua Hadiah Quest
    if (action === 'quest_claim_all') {
      const result = claimAllQuests(guild.id, user.id);

      if (!result.success) {
        if (result.allAlreadyClaimed) {
          return interaction.reply({
            content: '🎁 Seluruh hadiah misi harian Anda sudah diklaim untuk hari ini! Silakan kembali besok.',
            flags: MessageFlags.Ephemeral,
          });
        }
        return interaction.reply({
          content: '⏳ Belum ada misi harian yang selesai atau siap untuk diklaim. Selesaikan misi terlebih dahulu!',
          flags: MessageFlags.Ephemeral,
        });
      }

      // Bangun pesan sukses klaim
      let claimMsg = `🎉 **Selamat! Anda berhasil mengklaim ${result.claimedCount} misi harian:**\n`;
      for (const q of result.claimedList) {
        claimMsg += `• ${q.emoji} **${q.title}** (+${q.rewardCoins} Koin, +${q.rewardXp} XP)\n`;
      }

      if (result.bonusGiven) {
        claimMsg += `\n🏆 **BONUS PETI HARIAN (ALL-CLEAR CHEST) DIBUKA!**\n`;
        claimMsg += `• +${result.bonusCoins} Koin Tambahan\n`;
        claimMsg += `• +${result.bonusXp} XP Tambahan\n`;
        claimMsg += `• Daily Streak Anda bertambah +1 Hari! 🔥\n`;
      }

      claimMsg += `\n💰 **Total Diperoleh:** \`+${result.totalCoins.toLocaleString()} Koin\` • \`+${result.totalXp.toLocaleString()} XP\``;
      claimMsg += `\n💳 **Saldo Dompet Sekarang:** \`${result.newBalance.toLocaleString()} Koin\``;

      if (result.newBadges && result.newBadges.length > 0) {
        claimMsg += `\n\n🏅 **LENCANA BARU DIBUKA:**\n`;
        for (const b of result.newBadges) {
          claimMsg += `• ${b.emoji} **${b.name}** (\`${b.rarity}\`) — *${b.desc}*\n`;
        }
      }

      // Update tampilan panel quest
      const updatedPanel = buildQuestsPanel(guild, user, member);

      await interaction.update({
        embeds: [updatedPanel.embed],
        components: updatedPanel.components,
      });

      // Kirim notifikasi perolehan ke pengguna
      return interaction.followUp({
        content: claimMsg,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Segarkan Status Panel
    if (action === 'quest_refresh') {
      const panel = buildQuestsPanel(guild, user, member);
      return interaction.update({
        embeds: [panel.embed],
        components: panel.components,
      });
    }

    // 3. Buka Galeri Badges
    if (action === 'quest_view_badges') {
      const panel = buildBadgesPanel(guild, user, member, user.id);
      return interaction.update({
        embeds: [panel.embed],
        components: panel.components,
      });
    }

    // 4. Buka Profil Lengkap
    if (action === 'quest_view_profile') {
      const panel = buildProfilePanel(guild, user, member);
      return interaction.update({
        embeds: [panel.embed],
        components: panel.components,
      });
    }
  },
};
