const { MessageFlags } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const { sendTestGreeting } = require('../../utils/greetingManager.js');

module.exports = {
  customId: 'leave_btn_test',
  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    const channelId = serverConfig.leaveChannel || serverConfig.welcomeChannel;
    if (!channelId) {
      return interaction.reply({
        content: '⚠️ Saluran perpisahan (Leave) belum ditentukan! Silakan tentukan saluran di menu dropdown terlebih dahulu.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const channel = interaction.guild.channels.cache.get(channelId);
    if (!channel) {
      return interaction.reply({
        content: '❌ Saluran yang dipilih tidak ditemukan atau bot tidak memiliki akses mengirim pesan di sana.',
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      await sendTestGreeting({
        type: 'leave',
        interaction,
        channel,
      });

      await interaction.editReply({
        content: `✅ Pesan uji coba perpisahan (Embed & Media) berhasil dikirimkan ke <#${channel.id}>!`,
      });
    } catch (err) {
      console.error('[LEAVE TEST ERROR]', err);
      await interaction.editReply({
        content: '❌ Terjadi kesalahan saat membuat atau mengirim pesan perpisahan: ' + err.message,
      });
    }
  },
};
