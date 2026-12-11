const { ActivityType, REST, Routes } = require('discord.js');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { cleanupGhostVoiceChannels } = require('../../utils/tempVoiceManager.js');

const HASH_FILE = path.join(__dirname, '..', '..', 'data', '.commandHash');

module.exports = {
  name: 'clientReady',
  once: true,
  async execute(client) {
    console.log('====================================================');
    console.log(`🤖 Bot Berhasil Online!`);
    console.log(`📌 Username       : ${client.user.tag} (ID: ${client.user.id})`);
    console.log(`🌐 Server Terkait : ${client.guilds.cache.size} server`);
    console.log('====================================================');

    // 🚀 Smart-Deploy Slash Commands: Hanya panggil Discord API jika ada perubahan file command!
    if (client.commands && client.commands.size > 0) {
      try {
        const commandData = client.commands.map((cmd) => cmd.data.toJSON());
        const currentHash = crypto
          .createHash('sha256')
          .update(client.user.id + JSON.stringify(commandData) + (process.env.GUILD_ID || 'global'))
          .digest('hex');

        let lastHash = '';
        if (fs.existsSync(HASH_FILE)) {
          lastHash = fs.readFileSync(HASH_FILE, 'utf-8').trim();
        }

        if (currentHash === lastHash) {
          console.log(`⚡ [SMART-DEPLOY] ${client.commands.size} Slash commands sudah mutakhir. Melewati pendaftaran API (Startup Cepat & Anti Rate-Limit).`);
        } else {
          console.log(`⏳ [AUTO-DEPLOY] Terdeteksi perubahan command. Mendaftarkan ${client.commands.size} slash commands ke Discord API...`);
          const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
          const guildIds = (process.env.GUILD_ID || '')
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean);

          if (guildIds.length > 0) {
            for (const gId of guildIds) {
              try {
                await rest.put(
                  Routes.applicationGuildCommands(client.user.id, gId),
                  { body: commandData }
                );
                console.log(`✅ [AUTO-DEPLOY] Slash commands berhasil dipasang di Server ID: ${gId}`);
              } catch (gErr) {
                console.error(`❌ [AUTO-DEPLOY ERROR] Gagal mendaftarkan di Server ID ${gId}:`, gErr.message);
              }
            }
          } else {
            await rest.put(
              Routes.applicationCommands(client.user.id),
              { body: commandData }
            );
            console.log('✅ [AUTO-DEPLOY] Slash commands berhasil didaftarkan secara Global (Semua Server)!');
          }

          // Simpan hash terbaru
          fs.writeFileSync(HASH_FILE, currentHash, 'utf-8');
        }
      } catch (deployError) {
        console.error('❌ [AUTO-DEPLOY ERROR] Gagal mendaftarkan slash commands:', deployError);
      }
    }

    // Atur Status & Aktivitas Bot (Mendukung Kustomisasi & Auto-Rotasi)
    try {
      const { initPresence } = require('../../utils/activityManager.js');
      initPresence(client);
    } catch (presenceErr) {
      console.error('❌ [INIT PRESENCE ERROR] Gagal mengatur status presence bot:', presenceErr);
    }

    // Bersihkan voice chat sementara yang kosong dari sesi sebelumnya
    try {
      await cleanupGhostVoiceChannels(client);
    } catch (cleanupErr) {
      console.error('[CLEANUP GHOST VC ERROR]', cleanupErr);
    }

    // Inisialisasi scheduler giveaway otomatis (tahan crash / auto-recovery saat restart)
    try {
      const { initGiveawayScheduler } = require('../../utils/giveawayManager.js');
      initGiveawayScheduler(client);
    } catch (giveawayErr) {
      console.error('[INIT GIVEAWAY SCHEDULER ERROR]', giveawayErr);
    }

    // Inisialisasi Scheduler Pengingat & Pesan Terjadwal Otomatis
    try {
      const { initReminderScheduler } = require('../../utils/reminderManager.js');
      initReminderScheduler(client);
    } catch (remErr) {
      console.error('[INIT REMINDER SCHEDULER ERROR]', remErr);
    }

    // Inisialisasi Pemantau Tiket Tidak Aktif (Auto-Reminder & Auto-Close)
    try {
      const { initTicketInactivityWatcher } = require('../../utils/ticketManager.js');
      initTicketInactivityWatcher(client);
    } catch (ticketErr) {
      console.error('[INIT TICKET WATCHER ERROR]', ticketErr);
    }
  },
};
