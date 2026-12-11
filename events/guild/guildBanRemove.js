const { LogManager } = require('../../utils/logManager.js');

module.exports = {
  name: 'guildBanRemove',

  async execute(ban) {
    if (!ban?.guild) return;
    await LogManager.logBanRemove(ban.guild, ban);
  },
};
