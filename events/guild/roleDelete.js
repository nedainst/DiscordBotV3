const { LogManager } = require('../../utils/logManager.js');
const { handleRoleDelete } = require('../../utils/reactionRoleManager.js');
const { handleRoleDelete: handleAntiNukeRoleDelete } = require('../../utils/antinukeManager.js');

module.exports = {
  name: 'roleDelete',

  async execute(role) {
    if (!role?.guild) return;
    await LogManager.logRoleDelete(role);
    await handleRoleDelete(role, role.client).catch(() => {});
    await handleAntiNukeRoleDelete(role).catch(() => {});
  },
};
