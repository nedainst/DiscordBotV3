const { LogManager } = require('../../utils/logManager.js');

module.exports = {
  name: 'messageUpdate',
  async execute(oldMessage, newMessage) {
    if (!newMessage || !newMessage.guild || newMessage.author?.bot) return;
    if (oldMessage && oldMessage.content === newMessage.content) return;
    await LogManager.logMessageUpdate(oldMessage, newMessage);
  },
};
