const { LogManager } = require('../../utils/logManager.js');

module.exports = {
  name: 'guildMemberUpdate',
  async execute(oldMember, newMember) {
    if (!newMember?.guild) return;
    await LogManager.logMemberUpdate(oldMember, newMember);
  },
};
