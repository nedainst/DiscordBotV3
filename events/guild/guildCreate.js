const { EmbedBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');

module.exports = {
  name: 'guildCreate',
  async execute(guild, client) {
    console.log(`🎉 [GUILD JOIN] Silhouette Bot bergabung ke server baru: ${guild.name} (${guild.id}) • ${guild.memberCount} member`);

    try {
      const botMember = guild.members.me;
      if (!botMember) return;

      const canSend = (ch) =>
        ch &&
        ch.type === ChannelType.GuildText &&
        ch.permissionsFor(botMember)?.has([
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.EmbedLinks,
        ]);

      const targetChannel = canSend(guild.systemChannel)
        ? guild.systemChannel
        : guild.channels.cache.find((ch) => canSend(ch));

      if (!targetChannel) return;

      const embed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle('✨ Terima Kasih Telah Mengundang Silhouette Bot!')
        .setDescription(
          `Halo **${guild.name}**! **Silhouette Bot** siap membantu mengelola keamanan, komunitas, utilitas, dan hiburan server Anda.\n\n` +
          '**🚀 Mulai Cepat dalam 1 Menit:**\n' +
          '• **`/setup quick`** — Wizard 1-Klik untuk langsung mengatur seluruh fitur server secara otomatis.\n' +
          '• **`/setup dashboard`** — Pusat kontrol semua modul (Tiket, Verifikasi, Menfess 3.0, Chat Drop, Temp Voice, Activity Log, dll).\n' +
          '• **`/help`** — Lihat panduan lengkap semua perintah yang tersedia.'
        )
        .setThumbnail(client.user?.displayAvatarURL({ dynamic: true }) || null)
        .setFooter({ text: 'Silhouette Bot • All-in-One Community & Security Suite' })
        .setTimestamp();

      await targetChannel.send({ embeds: [embed] }).catch(() => {});
    } catch (err) {
      console.warn('[GUILD CREATE WARN]', err.message);
    }
  },
};
