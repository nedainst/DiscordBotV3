const { MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildChatDropDashboard } = require('../../utils/chatDropDashboard.js');

module.exports = {
  customId: 'chatdrop_modal_timing',

  async execute(interaction) {
    const rawInterval = parseInt(interaction.fields.getTextInputValue('cd_interval').trim(), 10);
    const rawCooldownMin = parseInt(interaction.fields.getTextInputValue('cd_cooldown_min').trim(), 10);
    const rawDuration = parseInt(interaction.fields.getTextInputValue('cd_duration_sec').trim(), 10);
    const rawMinUsers = parseInt(interaction.fields.getTextInputValue('cd_min_users').trim(), 10);

    if (Number.isNaN(rawInterval) || rawInterval < 10 || rawInterval > 500) {
      return interaction.reply({
        content: 'Interval pesan harus berupa angka antara **10 sampai 500**.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (Number.isNaN(rawCooldownMin) || rawCooldownMin < 1 || rawCooldownMin > 120) {
      return interaction.reply({
        content: 'Cooldown harus berupa angka antara **1 sampai 120 menit**.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const durationSec = Number.isNaN(rawDuration) ? 60 : Math.max(15, Math.min(300, rawDuration));
    const minUsers = Number.isNaN(rawMinUsers) ? 2 : Math.max(1, Math.min(10, rawMinUsers));

    updateServerConfig(interaction.guildId, {
      chatDropInterval: rawInterval,
      chatDropCooldownSec: rawCooldownMin * 60,
      chatDropDurationSec: durationSec,
      chatDropMinUsers: minUsers,
    });

    const dash = buildChatDropDashboard(
      interaction.guildId,
      interaction.guild,
      `Timing diperbarui: ${rawInterval} pesan, cooldown ${rawCooldownMin}m, durasi ${durationSec}d, min ${minUsers} speaker.`
    );

    return interaction.update({ embeds: [dash.embed], components: dash.components }).catch(async () => {
      await interaction.reply({
        embeds: [dash.embed],
        components: dash.components,
        flags: MessageFlags.Ephemeral,
      });
    });
  },
};
