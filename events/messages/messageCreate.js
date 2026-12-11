const { PermissionFlagsBits } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getAfk, removeAfk, recordAfkMention } = require('../../utils/afkManager.js');
const { handleMessageXp } = require('../../utils/levelManager.js');
const { recordProgress: recordQuestProgress } = require('../../utils/questManager.js');
const config = require('../../config.json');
const analyticsService = require('../../utils/analyticsService.js');
const healthMonitor = require('../../utils/healthMonitor.js');
const {
  detectPhishingLink,
  detectDuplicateSpam,
  detectBadword,
  analyzeMentions,
  recordAutoModStrike,
} = require('../../utils/security/autoModEngine.js');

// Memory tracker untuk deteksi spam per user: userId -> Array of timestamps
const userMessageMap = new Map();

// Pembersihan berkala userMessageMap setiap 10 menit untuk mencegah kebocoran memori (Memory Leak)
setInterval(() => {
  const now = Date.now();
  const cutoff = now - 10000;
  for (const [userId, timestamps] of userMessageMap.entries()) {
    if (!timestamps || timestamps.length === 0 || timestamps[timestamps.length - 1] < cutoff) {
      userMessageMap.delete(userId);
    }
  }
}, 600000).unref();

// Regex deteksi link invite discord
const DISCORD_INVITE_REGEX = /(https?:\/\/)?(www\.)?(discord\.(gg|io|me|li)|discordapp\.com\/invite|discord\.com\/invite)\/[a-zA-Z0-9]+/i;

module.exports = {
  name: 'messageCreate',
  async execute(message) {
    // Abaikan bot, webhook, atau pesan di direct message (DM)
    if (message.author.bot || !message.guild || message.webhookId) return;

    // Catat agregat aktivitas pesan (Privacy-friendly, tanpa menyimpan isi chat)
    analyticsService.recordMetric(message.guild.id, 'MESSAGE').catch(() => {});

    // Dapatkan konfigurasi server instan dari memory cache
    const serverConfig = getServerConfig(message.guild.id);

    // SISTEM AFK (Away From Keyboard)
    // 1. Cek jika pengirim pesan sebelumnya berstatus AFK
    const authorAfk = removeAfk(message.author.id);
    if (authorAfk) {
      const elapsedSec = Math.floor((Date.now() - authorAfk.timestamp) / 1000);
      const minutes = Math.floor(elapsedSec / 60);
      const seconds = elapsedSec % 60;
      const durationText = minutes > 0 ? `${minutes} menit ${seconds} detik` : `${seconds} detik`;

      const missedMentions = Array.isArray(authorAfk.mentions) ? authorAfk.mentions : [];
      let mentionSummary = '';
      if (missedMentions.length > 0) {
        const recentList = missedMentions
          .slice(-5)
          .map((m) => {
            const linkText = m.messageUrl ? `[Lihat Pesan](${m.messageUrl})` : '';
            const preview = m.snippet ? ` — _"${m.snippet}"_` : '';
            return `• **${m.authorTag}** (<t:${Math.floor(m.timestamp / 1000)}:R>) ${linkText}${preview}`;
          })
          .join('\n');
        mentionSummary = `\n\n📬 **Kamu di-mention ${missedMentions.length}x selama AFK:**\n${recentList}`;
      }

      const welcomeMsg = await message.reply({
        content: `👋 Selamat datang kembali, ${message.author}! Status AFK Anda telah dihapus (Sebelumnya AFK selama **${durationText}**).${mentionSummary}`,
        allowedMentions: { parse: [] },
      }).catch(() => {});
      if (welcomeMsg) {
        setTimeout(() => welcomeMsg.delete().catch(() => {}), missedMentions.length > 0 ? 15000 : 7000);
      }
    }

    // 2. Cek jika ada pengguna yang di-mention sedang berstatus AFK
    if (message.mentions.users.size > 0) {
      let repliedAfk = false;
      for (const [id, user] of message.mentions.users.entries()) {
        if (id === message.author.id || user.bot) continue;
        const targetAfk = getAfk(id);
        if (targetAfk) {
          // Catat mention agar dirangkum saat user kembali dari AFK
          recordAfkMention(id, {
            authorId: message.author.id,
            authorTag: message.author.displayName || message.author.username,
            channelId: message.channel.id,
            messageUrl: message.url,
            snippet: message.content,
            timestamp: Date.now(),
          });

          if (!repliedAfk) {
            repliedAfk = true;
            const afkTime = Math.floor(targetAfk.timestamp / 1000);
            const afkAlert = await message.reply({
              content: `💤 **${user.displayName || user.username}** sedang AFK: "*${targetAfk.reason}*" (<t:${afkTime}:R>)`,
            }).catch(() => {});
            if (afkAlert) {
              setTimeout(() => afkAlert.delete().catch(() => {}), 8000);
            }
          }
        }
      }
    }

    // SISTEM LEVELING & PEROLEHAN XP CHAT (Non-blocking)
    if (serverConfig.levelingEnabled) {
      handleMessageXp(message, serverConfig).catch((err) =>
        console.warn('[LEVELING MESSAGE ERROR]', err.message)
      );
      try {
        const { levelAchievementManager } = require('../../utils/levelAchievementManager.js');
        levelAchievementManager.awardXp({
          guildId: message.guild.id,
          userId: message.author.id,
          amount: 15,
          source: 'message',
        }).then(async (res) => {
          if (res?.roleRewardAssigned && message.member) {
            const role = message.guild.roles.cache.get(res.roleRewardAssigned.roleId);
            if (role && !message.member.roles.cache.has(role.id)) {
              await message.member.roles.add(role).catch(() => {});
            }
          }
        }).catch(() => {});
      } catch (_) {}
    }

    // AUTO-RESPONSE ENGINE (Non-blocking)
    try {
      const { communityManager } = require('../../utils/communityManager.js');
      communityManager.matchMessage(message.guild.id, message.content).then(async (match) => {
        if (match) {
          const payload = { content: match.responseText };
          if (match.responseEmbed) payload.embeds = [match.responseEmbed];
          await message.channel.send(payload).catch(() => {});
        }
      }).catch(() => {});
    } catch (_) {}

    // SISTEM QUEST HARIAN & STREAK AKTIVITAS (Non-blocking)
    try {
      recordQuestProgress(message.guild.id, message.author.id, 'chat', 1);
      const { rpgCraftingManager } = require('../../utils/rpgCraftingManager.js');
      rpgCraftingManager.recordQuestActivity(message.guild.id, message.author.id, 'CHAT', 1).catch(() => {});

      // Cek apakah ada sesi permainan Tebak Kata aktif di channel ini
      if (rpgCraftingManager.getWordGuessSession(message.channel.id)) {
        rpgCraftingManager.submitGuess(message.channel.id, message.author.id, message.content).then(async (guessRes) => {
          if (guessRes?.correct) {
            await message.reply({
              content: `🎉 **SELAMAT!** Tebakan Anda benar! Kata yang dimaksud adalah **${guessRes.word}**.\n` +
                `💰 Hadiah: **+${guessRes.rewardCoins} Koin** • ⚡ **+${guessRes.rewardXp} XP**`,
            }).catch(() => {});
          }
        }).catch(() => {});
      }

      // Cek apakah ada sesi Sambung Kata aktif di channel ini
      const wordChainManager = require('../../utils/games/wordChainManager.js');
      if (wordChainManager.getSession(message.channel.id)) {
        wordChainManager.processMessage(message).catch((err) =>
          console.warn('[WORDCHAIN MESSAGE ERROR]', err.message)
        );
      }

      // Random Chat Drop (Peti Harta Karun Acak di channel aktif)
      if (serverConfig.chatDropEnabled) {
        const { trackMessageForDrop } = require('../../utils/chatDropManager.js');
        trackMessageForDrop(message, serverConfig).catch((err) =>
          console.warn('[CHATDROP ERROR]', err.message)
        );
      }

      // Sticky Message (Otomatis menjaga pesan tempel tetap di paling bawah channel)
      const { handleChannelActivity: handleStickyActivity } = require('../../utils/stickyMessageManager.js');
      handleStickyActivity(message);

      // Perbarui aktivitas terakhir jika pesan berada di dalam channel tiket aktif
      const { touchTicketActivity } = require('../../utils/ticketManager.js');
      touchTicketActivity(message.channel.id);
    } catch (_) {}

    // SISTEM PEMBERSIH & PANDUAN OTOMATIS CHANNEL SARAN
    if (serverConfig.suggestionCleanChannel && serverConfig.suggestionFormChannel && message.channel.id === serverConfig.suggestionFormChannel) {
      const isStaffOrAdmin =
        message.member?.permissions?.has(PermissionFlagsBits.ManageGuild) ||
        message.member?.permissions?.has(PermissionFlagsBits.Administrator) ||
        (serverConfig.suggestionStaffRole && message.member?.roles?.cache?.has(serverConfig.suggestionStaffRole));

      if (!isStaffOrAdmin) {
        try {
          await message.delete().catch(() => {});
          const tip = await message.channel.send({
            content: `💡 Halo ${message.author}! Gunakan tombol **Buat Usulan** pada panel di atas atau perintah \`/suggest buat\` untuk mengirimkan saran.`,
          }).catch(() => {});
          if (tip) {
            setTimeout(() => tip.delete().catch(() => {}), 6000);
          }
          return;
        } catch (_) {}
      }
    }

    // FITUR SOCIAL MEDIA EMBEDDER (Deteksi Tautan Otomatis)
    try {
      const { socialEmbedManager } = require('../../utils/socialEmbed/socialEmbedManager.js');
      socialEmbedManager.handleMessage(message).catch((err) => {
        console.warn('[SOCIAL EMBEDDER MESSAGE ERROR]', err.message);
      });
    } catch (_) {}

    // Fast-Exit: Jika tidak ada fitur keamanan pesan yang aktif di server ini, lewati langsung (Hemat CPU 80%!)
    const hasActiveSecurity =
      (serverConfig.trapChannel && serverConfig.trapChannelEnabled) ||
      serverConfig.antiPhishing ||
      serverConfig.antiInvite ||
      serverConfig.antiBadwords ||
      serverConfig.antiSpam ||
      serverConfig.antiDuplicateSpam ||
      serverConfig.antiMassMention;

    if (!hasActiveSecurity) return;

    // Periksa apakah member adalah Administrator atau Moderator
    const member = message.member || message.guild.members.cache.get(message.author.id) || (await message.guild.members.fetch(message.author.id).catch(() => null));
    if (!member) return;

    const isAdminOrMod =
      member.permissions.has(PermissionFlagsBits.Administrator) ||
      member.permissions.has(PermissionFlagsBits.ManageGuild) ||
      member.permissions.has(PermissionFlagsBits.ManageMessages);

    // 0. SISTEM TRAP / HONEYPOT CHANNEL KHUSUS (AUTO-KICK APAPUN PESANNYA)
    if (serverConfig.trapChannel && serverConfig.trapChannelEnabled && message.channel.id === serverConfig.trapChannel) {
      if (!isAdminOrMod) {
        try {
          await message.delete().catch(() => {});

          if (member.kickable) {
            await member.send({
              embeds: [
                BotEmbed.error(
                  'Dikeluarkan dari Server (Auto-Kick)',
                  `Anda telah dikeluarkan (**di-kick**) dari server **${message.guild.name}** karena mengirim pesan di saluran terlarang / trap channel (<#${message.channel.id}>).\n` +
                  `Saluran tersebut diawasi ketat dan dilarang mengirimkan pesan atau link apapun.`
                ),
              ],
            }).catch(() => {});

            await member.kick('Mengirim pesan di Channel Terlarang / Trap Anti-Link');

            const kickAlert = await message.channel.send({
              content: `🚨 **${message.author.tag}** telah otomatis **DI-KICK** dari server karena mengirim pesan di channel terlarang ini!`,
            });
            setTimeout(() => kickAlert.delete().catch(() => {}), 5000);

            if (serverConfig.logChannel) {
              const logChan = message.guild.channels.cache.get(serverConfig.logChannel);
              if (logChan) {
                const logEmbed = BotEmbed.securityLog(
                  'Eksekusi Trap Channel (Instant Kick)',
                  message.author,
                  message.channel,
                  `**Pesan Pelanggar:**\n\`\`\`${message.content.substring(0, 500) || '_Tanpa teks (file/media)_'}\`\`\`\n**Tindakan:** Member langsung di-kick otomatis dari server.`,
                  message.guild
                );
                logChan.send({ embeds: [logEmbed] }).catch(() => {});
              }
            }
          } else {
            const failAlert = await message.channel.send({
              content: `⚠️ ${message.author}, dilarang mengirim pesan di channel ini! (Gagal kick: Posisi role bot tidak cukup tinggi).`,
            });
            setTimeout(() => failAlert.delete().catch(() => {}), 5000);
          }
        } catch (trapErr) {
          console.error('[TRAP CHANNEL ERROR]', trapErr);
        }
        return;
      }
    }

    // 1. SISTEM PROTEKSI ANTI-PHISHING & SCAM LINK (Prioritas Tertinggi)
    if (serverConfig.antiPhishing && !isAdminOrMod && message.content) {
      const phish = detectPhishingLink(message.content);
      if (phish.matched) {
        try {
          await message.delete().catch(() => {});

          const warnMsg = await message.channel.send({
            content: `🚨 ${message.author}, tautan mencurigakan/phishing terdeteksi dan otomatis dihapus untuk keamanan server!`,
          }).catch(() => {});
          if (warnMsg) setTimeout(() => warnMsg.delete().catch(() => {}), 6000);

          await recordAutoModStrike(message, member, serverConfig, {
            ruleType: 'Anti-Phishing / Scam Link',
            reason: phish.reason || 'Mengirim tautan phishing/scam',
            details: `**Alasan:** ${phish.reason}\n**Pesan yang Dihapus:**\n\`\`\`${message.content.substring(0, 400)}\`\`\``,
          });
          return;
        } catch (err) {
          console.error('[ANTI-PHISHING ERROR]', err);
        }
      }
    }

    // 2. SISTEM PROTEKSI ANTI-LINK INVITE
    if (serverConfig.antiInvite && !isAdminOrMod) {
      if (DISCORD_INVITE_REGEX.test(message.content)) {
        const whitelist = Array.isArray(serverConfig.antiInviteWhitelist) ? serverConfig.antiInviteWhitelist : [];
        const isWhitelisted = whitelist.some((code) => code && message.content.toLowerCase().includes(String(code).toLowerCase()));
        if (!isWhitelisted) {
          try {
            await message.delete().catch(() => {});

            // Kirim peringatan singkat ke channel (dihapus setelah 5 detik)
            const warnMsg = await message.channel.send({
              content: `⚠️ ${message.author}, dilarang membagikan link invite Discord lain di server ini!`,
            });
            setTimeout(() => warnMsg.delete().catch(() => {}), 5000);

            await recordAutoModStrike(message, member, serverConfig, {
              ruleType: 'Anti-Invite',
              reason: 'Membagikan link invite Discord tanpa izin',
              details: `**Pesan yang Dihapus:**\n\`\`\`${message.content.substring(0, 500)}\`\`\``,
            });
            return;
          } catch (err) {
            console.error('[ANTI-INVITE ERROR]', err);
          }
        }
      }
    }

    // 3. SISTEM FILTER KATA TERLARANG / TOXICITY (ANTI-BADWORDS)
    if (serverConfig.antiBadwords && !isAdminOrMod && message.content) {
      const badCheck = detectBadword(message.content, serverConfig.badwordsList);
      if (badCheck.matched) {
        try {
          await message.delete().catch(() => {});

          const warnMsg = await message.channel.send({
            content: `🚫 ${message.author}, mohon jaga kesopanan! Pesan Anda dihapus karena mengandung kata terlarang.`,
          }).catch(() => {});
          if (warnMsg) setTimeout(() => warnMsg.delete().catch(() => {}), 5000);

          await recordAutoModStrike(message, member, serverConfig, {
            ruleType: 'Anti-Badwords',
            reason: 'Menggunakan bahasa/kata terlarang',
            details: `**Kata Terdeteksi:** ||${badCheck.word}||\n**Pesan:**\n\`\`\`${message.content.substring(0, 300)}\`\`\``,
          });
          return;
        } catch (err) {
          console.error('[ANTI-BADWORDS ERROR]', err);
        }
      }
    }

    // 4. SISTEM PROTEKSI ANTI-DUPLICATE / COPY-PASTE SPAM
    if (serverConfig.antiDuplicateSpam && !isAdminOrMod && message.content) {
      const dupCheck = detectDuplicateSpam(message.guild.id, message.author.id, message.content);
      if (dupCheck.isDuplicate) {
        try {
          await message.delete().catch(() => {});

          const dupWarn = await message.channel.send({
            content: `🚫 ${message.author}, jangan mengirim pesan yang sama berulang-ulang (copy-paste spam)!`,
          }).catch(() => {});
          if (dupWarn) setTimeout(() => dupWarn.delete().catch(() => {}), 5000);

          await recordAutoModStrike(message, member, serverConfig, {
            ruleType: 'Anti-Duplicate Spam',
            reason: `Mengirim teks identik ${dupCheck.count}x dalam 30 detik`,
            details: `**Pesan Berulang (${dupCheck.count}x):**\n\`\`\`${message.content.substring(0, 300)}\`\`\``,
          });
          return;
        } catch (dupErr) {
          console.error('[ANTI-DUPLICATE ERROR]', dupErr);
        }
      }
    }

    // 5. SISTEM PROTEKSI ANTI-SPAM CEPAT
    if (serverConfig.antiSpam && !isAdminOrMod) {
      const now = Date.now();
      const userId = message.author.id;
      const windowMs = config.securityDefaults.spamTimeWindowMs || 4000;
      const limit = config.securityDefaults.spamMessageLimit || 5;

      if (!userMessageMap.has(userId)) {
        userMessageMap.set(userId, []);
      }

      const timestamps = userMessageMap.get(userId);
      // Hapus timestamp yang di luar jendela waktu
      const recentTimestamps = timestamps.filter((time) => now - time < windowMs);
      recentTimestamps.push(now);
      userMessageMap.set(userId, recentTimestamps);

      // Jika melebihi batas pesan dalam jendela waktu -> SPAM TERDETEKSI!
      if (recentTimestamps.length > limit) {
        userMessageMap.delete(userId); // Reset tracker

        try {
          // Hapus pesan spam
          await message.delete().catch(() => {});

          // Terapkan Timeout otomatis selama 1 menit jika member bisa di-moderate
          if (member.moderatable) {
            await member.timeout(config.securityDefaults.spamTimeoutDurationMs || 60000, 'Proteksi Anti-Spam Otomatis');
          }

          // Kirim peringatan sementara di channel
          const spamWarn = await message.channel.send({
            content: `🚫 ${message.author} telah di-timeout selama 1 menit karena melakukan spam pesan berlebihan!`,
          });
          setTimeout(() => spamWarn.delete().catch(() => {}), 6000);

          await recordAutoModStrike(message, member, serverConfig, {
            ruleType: 'Anti-Spam Cepat',
            reason: `Mengirim >${limit} pesan dalam ${windowMs / 1000} detik`,
            details: `Mengirim lebih dari **${limit} pesan dalam ${windowMs / 1000} detik**.\n**Tindakan:** Timeout 1 menit & pesan dihapus.`,
          });
          return;
        } catch (spamErr) {
          console.error('[ANTI-SPAM ERROR]', spamErr);
        }
      }
    }

    // 6. SISTEM PROTEKSI ANTI-MASS MENTION (User + Role + Everyone)
    if (serverConfig.antiMassMention && !isAdminOrMod) {
      const mentionInfo = analyzeMentions(message);
      if (mentionInfo.total > 5) {
        try {
          await message.delete().catch(() => {});

          const warnMsg = await message.channel.send({
            content: `🚫 ${message.author}, dilarang melakukan spam mention ke banyak pengguna/role sekaligus!`,
          });
          setTimeout(() => warnMsg.delete().catch(() => {}), 5000);

          await recordAutoModStrike(message, member, serverConfig, {
            ruleType: 'Anti-Mass Mention',
            reason: `Melakukan mass mention (${mentionInfo.userCount} user, ${mentionInfo.roleCount} role)`,
            details: `Menyebut **${mentionInfo.userCount} pengguna** dan **${mentionInfo.roleCount} role** dalam satu pesan.\n**Tindakan:** Pesan otomatis dihapus.`,
          });
        } catch (mentionErr) {
          console.error('[ANTI-MENTION ERROR]', mentionErr);
        }
      }
    }
  },
};
