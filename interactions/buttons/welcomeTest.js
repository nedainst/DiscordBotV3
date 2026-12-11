const { MessageFlags } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const { sendTestGreeting } = require('../../utils/greetingManager.js');

module.exports = {
  customId: 'welcome_btn_test',
  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    if (!serverConfig.welcomeChannel) {
      return interaction.reply({
        content: '⚠️ Saluran sambutan (Welcome) belum ditentukan! Silakan pilih saluran di menu dropdown terlebih dahulu.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const channel = interaction.guild.channels.cache.get(serverConfig.welcomeChannel);
    if (!channel) {
      return interaction.reply({
        content: '❌ Saluran yang dipilih tidak ditemukan atau bot tidak memiliki akses mengirim pesan di sana.',
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    try {
      await sendTestGreeting({
        type: 'welcome',
        interaction,
        channel,
      });

      await interaction.editReply({
        content: `✅ Pesan uji coba sambutan (Embed & Media) berhasil dikirimkan ke <#${channel.id}>!`,
      });
    } catch (err) {
      console.error('[WELCOME TEST ERROR]', err);
      await interaction.editReply({
        content: '❌ Terjadi kesalahan saat membuat atau mengirim pesan sambutan: ' + err.message,
      });
    }
  },
};
