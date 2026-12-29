const { PermissionFlagsBits } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildAntiNukeDashboard } = require('../../utils/antinukeManager.js');
const { requireGuildPermission } = require('../../utils/shared/interactionGuards.js');

module.exports = {
  customId: ['antinuke_select_whitelist_users', 'antinuke_select_whitelist_roles'],

  async execute(interaction) {
    if (!(await requireGuildPermission(interaction, PermissionFlagsBits.Administrator, 'Administrator'))) return;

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
