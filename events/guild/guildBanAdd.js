const { LogManager } = require('../../utils/logManager.js');
const { handleBanAdd } = require('../../utils/antinukeManager.js');

module.exports = {
  name: 'guildBanAdd',

  async execute(ban) {
    if (!ban?.guild) return;
    await LogManager.logBanAdd(ban.guild, ban);
    await handleBanAdd(ban.guild, ban).catch(() => {});
  },
};
