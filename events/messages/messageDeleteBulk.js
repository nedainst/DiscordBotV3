const { LogManager } = require('../../utils/logManager.js');

module.exports = {
  name: 'messageDeleteBulk',
  async execute(messages, channel) {
    if (!channel?.guild || !messages || messages.size === 0) return;
    await LogManager.logMessageBulkDelete(messages, channel);
  },
};
