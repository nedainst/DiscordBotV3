const { LogManager } = require('../../utils/logManager.js');
const { handleRoleUpdate } = require('../../utils/antinukeManager.js');

module.exports = {
  name: 'roleUpdate',

  async execute(oldRole, newRole) {
    if (!newRole?.guild) return;
    await LogManager.logRoleUpdate(oldRole, newRole);
    await handleRoleUpdate(oldRole, newRole).catch(() => {});
  },
};
