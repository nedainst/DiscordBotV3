const { LogManager } = require('../../utils/logManager.js');

module.exports = {
  name: 'roleUpdate',

  async execute(oldRole, newRole) {
    if (!newRole?.guild) return;
    await LogManager.logRoleUpdate(oldRole, newRole);
  },
};
