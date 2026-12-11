const { LogManager } = require('../../utils/logManager.js');
const { handleChannelDelete } = require('../../utils/antinukeManager.js');

module.exports = {
  name: 'channelDelete',

  async execute(channel) {
    if (!channel?.guild || channel.isThread?.()) return;
    await LogManager.logChannelDelete(channel);
    await handleChannelDelete(channel).catch(() => {});
  },
};
