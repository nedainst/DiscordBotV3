const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { flushStorageSync } = require('../../config/database.js');
const { flushTempVoiceSync } = require('../../utils/tempVoiceManager.js');
const { stopAutoRotation } = require('../../utils/activityManager.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('restart')
    .setDescription('Simpan data dan restart proses bot secara aman (Khusus Administrator)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

  async execute(interaction, client) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        embeds: [BotEmbed.error('Akses Ditolak', 'Hanya Administrator yang dapat merestart bot!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.reply({
      embeds: [
        BotEmbed.warning(
          'Merestart Bot...',
          '💾 Menyimpan semua cache konfigurasi ke disk dan memulai ulang proses bot...\n\n' +
          '⚡ *Jika bot dijalankan menggunakan PM2, Docker, atau Pterodactyl, bot akan otomatis menyala kembali dalam 3–5 detik.*'
        ),
      ],
      flags: MessageFlags.Ephemeral,
    });

    console.log(`\n[RESTART COMMAND] Perintah restart dipicu oleh @${interaction.user.tag} di server ${interaction.guild.name}.`);

    // Simpan semua cache secara sinkron
    try {
      flushStorageSync();
      flushTempVoiceSync();
      stopAutoRotation();
      console.log('✅ [RESTART] Semua cache berhasil disimpan.');
    } catch (err) {
      console.error('❌ [RESTART SAVE ERROR]', err);
    }

    // Beri jeda 1 detik agar balasan Discord terkirim sempurna sebelum mematikan proses
    setTimeout(() => {
      try {
        client.destroy();
      } catch {}
      process.exit(0);
    }, 1000);
  },
};
