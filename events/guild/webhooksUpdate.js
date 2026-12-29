const { handleWebhookUpdate } = require('../../utils/antinukeManager.js');

module.exports = {
  name: 'webhooksUpdate',

  async execute(channel) {
    if (!channel?.guild) return;
    await handleWebhookUpdate(channel).catch(() => {});
  },
};
