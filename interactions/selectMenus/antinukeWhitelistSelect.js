const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildAntiNukeDashboard } = require('../../utils/antinukeManager.js');

module.exports = {
  customId: ['antinuke_select_whitelist_users', 'antinuke_select_whitelist_roles'],

  async execute(interaction) {
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);

    if (!isOwner && !isAdmin) {
      return interaction.reply({
        content: 'Hanya Administrator atau Server Owner yang dapat mengubah Whitelist Anti-Nuke.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const values = Array.isArray(interaction.values) ? interaction.values : [];

    if (interaction.customId === 'antinuke_select_whitelist_users') {
      updateServerConfig(interaction.guildId, { antiNukeWhitelist: values });
      const dash = buildAntiNukeDashboard(
        interaction.guildId,
        interaction.guild,
        `Whitelist akun diperbarui (${values.length} akun tepercaya).`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (interaction.customId === 'antinuke_select_whitelist_roles') {
      updateServerConfig(interaction.guildId, { antiNukeWhitelistRoles: values });
      const dash = buildAntiNukeDashboard(
        interaction.guildId,
        interaction.guild,
        `Whitelist role diperbarui (${values.length} role tepercaya).`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }
  },
};
