const { LogManager } = require('../../utils/logManager.js');
const { handleRoleCreate } = require('../../utils/antinukeManager.js');

module.exports = {
  name: 'roleCreate',

  async execute(role) {
    if (!role?.guild) return;
    await LogManager.logRoleCreate(role);
    await handleRoleCreate(role).catch(() => {});
  },
};
