const { sendLeaveGreeting } = require('../../utils/greetingManager.js');
const { LogManager } = require('../../utils/logManager.js');
const { handleMemberKick } = require('../../utils/antinukeManager.js');
const analyticsService = require('../../utils/analyticsService.js');

module.exports = {
  name: 'guildMemberRemove',
  async execute(member) {
    if (!member?.guild) return;

    // Catat metrik member keluar ke analitik server
    analyticsService.recordMetric(member.guild.id, 'LEAVE').catch(() => {});

    // Jalankan Perpisahan, Audit Log, dan Proteksi Anti-Nuke secara paralel
    await Promise.allSettled([
      sendLeaveGreeting(member),
      LogManager.logMemberLeave(member),
      handleMemberKick(member),
    ]);
  },
};
