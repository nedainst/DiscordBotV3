const { MessageFlags, EmbedBuilder } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  customId: 'sec_btn_send_trap_warning',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    if (!serverConfig.trapChannel) {
      return interaction.reply({
        embeds: [BotEmbed.warning('Channel Belum Dipilih', 'Silakan pilih channel jebakan terlebih dahulu!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const channel = interaction.guild.channels.cache.get(serverConfig.trapChannel);
    if (!channel) {
      return interaction.reply({
        embeds: [BotEmbed.error('Channel Tidak Ditemukan', 'Channel yang dipilih sudah tidak ada atau bot tidak punya akses.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    try {
      const warningEmbed = new EmbedBuilder()
        .setColor(config.colors.danger)
        .setTitle('⚠️ PERINGATAN RESMI: DILARANG MENGIRIM PESAN / LINK!')
        .setDescription(
          `Saluran ini berada di bawah pengawasan sistem keamanan otomatis server secara ketat.\n\n` +
          `⛔ **PERATURAN SALURAN:**\n` +
          `Dilarang mengirimkan teks, link Discord lain, promosi, atau media apapun di dalam channel ini.\n\n` +
          `🚨 **SANKSI PELANGGARAN:**\n` +
          `Setiap akun member biasa yang mengirim pesan di channel ini akan **LANGSUNG DI-KICK OTOMATIS** dari server seketika!`
        )
        .setThumbnail(interaction.guild.iconURL({ dynamic: true }))
        .setFooter({ text: `${interaction.guild.name} • Sistem Keamanan Terpadu` })
        .setTimestamp();

      const sentMsg = await channel.send({ embeds: [warningEmbed] });
      await sentMsg.pin().catch(() => {}); // Coba pin pesan jika bot punya izin

      return interaction.reply({
        embeds: [
          BotEmbed.success(
            'Pesan Peringatan Terkirim!',
            `Pengumuman peringatan larangan chat berhasil dikirimkan (dan dipin) ke channel ${channel}.`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    } catch (error) {
      console.error('[SEND TRAP WARNING ERROR]', error);
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Gagal Mengirim Pesan',
            `Bot tidak dapat mengirim pesan ke channel ${channel}. Pastikan bot memiliki izin **Send Messages** dan **Embed Links**!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
