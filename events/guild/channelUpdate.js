const { LogManager } = require('../../utils/logManager.js');

module.exports = {
  name: 'channelUpdate',

  async execute(oldChannel, newChannel) {
    if (!newChannel?.guild || newChannel.isThread?.()) return;
    await LogManager.logChannelUpdate(oldChannel, newChannel);
  },
};
