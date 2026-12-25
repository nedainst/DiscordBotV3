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

    // 🚀 Smart-Deploy Slash Commands: Sinkronkan & bersihkan command hantu (Global vs Guild) secara otomatis!
    if (client.commands && client.commands.size > 0) {
      try {
        const commandData = client.commands.map((cmd) => cmd.data.toJSON());
        const currentHash = crypto
          .createHash('sha256')
          .update('v4-strict-perms:' + client.user.id + JSON.stringify(commandData) + (process.env.GUILD_ID || 'global'))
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
            // 1. Bersihkan Global commands lama agar tidak dobel/muncul command hantu
            await rest.put(
              Routes.applicationCommands(client.user.id),
              { body: [] }
            ).catch((e) => console.warn('[AUTO-DEPLOY WARN] Gagal bersihkan global commands lama:', e.message));

            // 2. Pasang daftar command bersih ke server target
            for (const gId of guildIds) {
              try {
                await rest.put(
                  Routes.applicationGuildCommands(client.user.id, gId),
                  { body: commandData }
                );
                console.log(`✅ [AUTO-DEPLOY] ${commandData.length} Slash commands bersih berhasil dipasang di Server ID: ${gId}`);
              } catch (gErr) {
                console.error(`❌ [AUTO-DEPLOY ERROR] Gagal mendaftarkan di Server ID ${gId}:`, gErr.message);
              }
            }
          } else {
            // 1. Bersihkan Guild commands lama di semua server agar tidak dobel/muncul command hantu
            for (const g of client.guilds.cache.values()) {
              await rest.put(
                Routes.applicationGuildCommands(client.user.id, g.id),
                { body: [] }
              ).catch(() => {});
            }

            // 2. Pasang daftar command bersih secara Global
            await rest.put(
              Routes.applicationCommands(client.user.id),
              { body: commandData }
            );
            console.log(`✅ [AUTO-DEPLOY] ${commandData.length} Slash commands bersih berhasil didaftarkan secara Global!`);
          }

          // Simpan hash terbaru
          fs.writeFileSync(HASH_FILE, currentHash, 'utf-8');
        }
      } catch (deployError) {
        console.error('❌ [AUTO-DEPLOY ERROR] Gagal mendaftarkan slash commands:', deployError);
      }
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

    // Status Presence Dinamis Silhouette Bot (rotasi otomatis tiap 5 menit, super ringan)
    try {
      let presenceIndex = 0;
      const updatePresence = () => {
        if (!client.user) return;
        const guildCount = client.guilds.cache.size;
        const totalMembers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
        const statuses = [
          { name: `/help • ${guildCount} Server`, type: ActivityType.Listening },
          { name: `Silhouette Bot • ${totalMembers.toLocaleString('id-ID')} Member`, type: ActivityType.Watching },
          { name: '💌 Menfess & 🎁 Chat Drop | /setup', type: ActivityType.Playing },
          { name: '🎙️ Temp Voice & Arcade | /game', type: ActivityType.Playing },
        ];
        const current = statuses[presenceIndex % statuses.length];
        presenceIndex++;
        client.user.setPresence({
          status: 'online',
          activities: [current],
        });
      };

      updatePresence();
      const presenceTimer = setInterval(updatePresence, 5 * 60 * 1000);
      if (typeof presenceTimer.unref === 'function') presenceTimer.unref();
    } catch (presErr) {
      console.warn('[PRESENCE WARN]', presErr.message);
    }
  },
};
