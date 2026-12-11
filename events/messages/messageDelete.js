const { LogManager } = require('../../utils/logManager.js');

module.exports = {
  name: 'messageDelete',
  async execute(message) {
    if (!message || !message.guild || message.author?.bot) return;
    await LogManager.logMessageDelete(message);
  },
};
