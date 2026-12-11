const { ChannelType, MessageFlags } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildVoiceDashboard } = require('../../utils/voiceDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'v_cfg_auto_setup',

  async execute(interaction) {
    try {
      // 1. Buat Kategori baru
      const newCategory = await interaction.guild.channels.create({
        name: '🔊 VOICE PRIBADI',
        type: ChannelType.GuildCategory,
      });

      // 2. Buat Channel Hub di dalam kategori tersebut
      const newHub = await interaction.guild.channels.create({
        name: '➕ Buat Voice Pribadi',
        type: ChannelType.GuildVoice,
        parent: newCategory.id,
      });

      // 3. Simpan ke database
      updateServerConfig(interaction.guildId, {
        tempVoiceMasterChannel: newHub.id,
        tempVoiceCategory: newCategory.id,
        tempVoiceEnabled: true,
      });

      const dashboard = buildVoiceDashboard(interaction.guildId, interaction.guild);

      await interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });

      await interaction.followUp({
        embeds: [
          BotEmbed.success(
            'Setup Otomatis Berhasil!',
            `Sistem Voice Chat Pribadi telah berhasil dipasang:\n\n` +
              `• **Kategori:** ${newCategory.name}\n` +
              `• **Channel Hub:** ${newHub}\n\n` +
              `Member sekarang cukup mengklik channel **"${newHub.name}"** untuk otomatis dibuatkan voice room pribadi!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    } catch (err) {
      console.error('[AUTO SETUP ERROR]', err);
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Gagal Membuat Channel',
            'Pastikan bot memiliki izin **Manage Channels** (Kelola Saluran) di server ini!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
