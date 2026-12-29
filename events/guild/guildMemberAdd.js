const { sendWelcomeGreeting } = require('../../utils/greetingManager.js');
const { LogManager } = require('../../utils/logManager.js');
const analyticsService = require('../../utils/analyticsService.js');
const { handleMemberJoin: handleAntiRaidJoin } = require('../../utils/security/antiRaidGuard.js');
const { handleBotAdd } = require('../../utils/antinukeManager.js');

module.exports = {
  name: 'guildMemberAdd',
  async execute(member) {
    if (!member?.guild) return;

    // Anti-Nuke: Blokir penambahan bot ilegal sebelum lanjut ke alur lain
    if (member.user?.bot) {
      const blocked = await handleBotAdd(member).catch(() => false);
      if (blocked) return;
    }

    // Catat metrik bergabung ke analitik server
    analyticsService.recordMetric(member.guild.id, 'JOIN').catch(() => {});

    // Evaluasi Anti-Raid & Trust Score sebelum menyapa member baru
    const raidResult = await handleAntiRaidJoin(member).catch((err) => {
      console.warn('[ANTI-RAID JOIN ERROR]', err.message);
      return { kicked: false };
    });

    // Jika member langsung di-kick oleh Anti-Raid, hentikan alur sambutan
    if (raidResult?.kicked) {
      LogManager.logMemberJoin(member).catch(() => {});
      return;
    }

    // Jalankan Sambutan & Audit Log secara paralel agar tidak saling memblokir (Non-blocking)
    await Promise.allSettled([
      sendWelcomeGreeting(member),
      LogManager.logMemberJoin(member),
    ]);

    // Trigger Otomasi Server (Non-blocking)
    try {
      const { automationEngine } = require('../../utils/automationEngine.js');
      automationEngine.handleTrigger(
        'MEMBER_JOIN',
        {
          guildId: member.guild.id,
          guildName: member.guild.name,
          userId: member.id,
          userTag: member.user?.tag || member.displayName,
          isBot: member.user?.bot || false,
        },
        {
          addRole: (userId, roleId) => member.roles.add(roleId),
          removeRole: (userId, roleId) => member.roles.remove(roleId),
          sendMessage: (channelId, payload) => {
            const ch = member.guild.channels.cache.get(channelId);
            return ch ? ch.send(payload) : null;
          },
          sendDm: (userId, payload) => member.send(payload),
        }
      ).catch(() => {});
    } catch (_) {}
  },
};

