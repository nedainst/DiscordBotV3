const { MessageFlags } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'v_starter_roles_select',

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const selectedRoleIds = interaction.values || [];
    const member = interaction.member;
    const guild = interaction.guild;
    const botMember = guild.members.me;

    const addedRoles = [];
    const failedRoles = [];

    for (const roleId of selectedRoleIds) {
      const role = guild.roles.cache.get(roleId);
      if (role && role.position < botMember.roles.highest.position) {
        try {
          if (!member.roles.cache.has(roleId)) {
            await member.roles.add(role);
            addedRoles.push(role.name);
          }
        } catch (_) {
          failedRoles.push(role.name);
        }
      }
    }

    const description = addedRoles.length > 0
      ? `Role awal Anda berhasil dipasang: **${addedRoles.join(', ')}** 🎉`
      : 'Tidak ada perubahan role baru yang diterapkan.';

    return interaction.editReply({
      embeds: [
        BotEmbed.success('Role Berhasil Diperbarui', description, guild),
      ],
    });
  },
};
