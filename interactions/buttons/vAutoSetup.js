const { ChannelType, MessageFlags } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');

module.exports = {
  customId: 'v_cfg_auto_setup',

  async execute(interaction) {
    await interaction.deferUpdate();
    const guild = interaction.guild;
    const cfg = getServerConfig(interaction.guildId);

    try {
      // Gunakan ulang kategori jika sudah ada agar tidak menduplikasi
      let category = cfg.tempVoiceCategory
        ? guild.channels.cache.get(cfg.tempVoiceCategory)
        : guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && /voice pribadi/i.test(c.name));

      if (!category) {
        category = await guild.channels.create({
          name: 'Voice Pribadi',
          type: ChannelType.GuildCategory,
          reason: 'Auto-Setup Temp Voice 1-Klik',
        });
      }

      // Gunakan ulang hub jika sudah ada di bawah kategori tersebut
      let hub = cfg.tempVoiceMasterChannel
        ? guild.channels.cache.get(cfg.tempVoiceMasterChannel)
        : guild.channels.cache.find(
            (c) => c.type === ChannelType.GuildVoice && c.parentId === category.id && /buat voice/i.test(c.name)
          );

      if (!hub) {
        hub = await guild.channels.create({
          name: '+ Buat Voice',
          type: ChannelType.GuildVoice,
          parent: category.id,
          reason: 'Auto-Setup Temp Voice 1-Klik',
        });
      }

      updateServerConfig(interaction.guildId, {
        tempVoiceMasterChannel: hub.id,
        tempVoiceCategory: category.id,
        tempVoiceEnabled: true,
      });

      const dashboard = buildVoiceDashboard(
        interaction.guildId,
        guild,
        `Auto-Setup selesai: Hub ${hub} di kategori "${category.name}" siap digunakan.`
      );

      return interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    } catch (err) {
      return interaction.followUp({
        content: `Gagal Auto-Setup Temp Voice. Pastikan bot memiliki izin **Manage Channels**.\nDetail: \`${err.message}\``,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
