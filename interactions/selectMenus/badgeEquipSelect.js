const { MessageFlags } = require('discord.js');
const {
  equipBadge,
  getUserQuestData,
  BADGES_CATALOG,
} = require('../../utils/questManager.js');
const { buildBadgesPanel } = require('../../utils/questDashboard.js');

module.exports = {
  customId: 'badge_equip_select',

  async execute(interaction) {
    const [action, targetUserId] = interaction.customId.split('|');
    const user = interaction.user;

    // Hanya pemilik akun yang dapat mengatur lencana profilnya sendiri
    if (targetUserId && targetUserId !== user.id) {
      return interaction.reply({
        content: '❌ Anda hanya dapat mengatur lencana untuk profil Anda sendiri.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const selectedBadges = interaction.values || [];
    const questData = getUserQuestData(interaction.guildId, user.id);

    // Filter hanya badge yang memang dimiliki user
    const validBadges = selectedBadges.filter(
      (id) => questData.badges && questData.badges.includes(id)
    );

    // Pasang maksimal 3 lencana
    questData.equippedBadges = validBadges.slice(0, 3);

    // Ambil info nama badge yang dipasang
    const equippedNames = questData.equippedBadges
      .map((id) => {
        const b = BADGES_CATALOG[id];
        return b ? `${b.emoji} **${b.name}**` : null;
      })
      .filter(Boolean)
      .join(', ');

    // Render ulang panel badges dengan status terbaru
    const updatedPanel = buildBadgesPanel(
      interaction.guild,
      user,
      interaction.member,
      user.id
    );

    await interaction.update({
      embeds: [updatedPanel.embed],
      components: updatedPanel.components,
    });

    return interaction.followUp({
      content: `✅ **Lencana Profil Diperbarui!**\nLencana terpasang Anda saat ini: ${equippedNames || '*(Tidak ada)*'}. Lencana ini akan tampil di kartu \`/profile\` Anda!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
