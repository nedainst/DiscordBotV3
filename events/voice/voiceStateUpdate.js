const { handleVoiceState } = require('../../utils/tempVoiceManager.js');
const { LogManager } = require('../../utils/logManager.js');
const { handleVoiceXp } = require('../../utils/levelManager.js');
const { automationEngine } = require('../../utils/automationEngine.js');

module.exports = {
  name: 'voiceStateUpdate',

  async execute(oldState, newState) {
    const guild = newState.guild || oldState.guild;
    if (!guild) return;

    const member = newState.member || oldState.member;
    const isBot = member?.user?.bot || false;

    const voicePromises = [
      handleVoiceState(oldState, newState),
      LogManager.logVoiceState(oldState, newState),
      handleVoiceXp(oldState, newState),
    ];

    if (!isBot && member) {
      if (!oldState.channelId && newState.channelId) {
        // Member bergabung ke voice channel
        voicePromises.push(
          automationEngine.handleTrigger('VOICE_JOIN', {
            guildId: guild.id,
            userId: member.id,
            userTag: member.user?.tag || member.displayName,
            channelId: newState.channelId,
            channelName: newState.channel?.name || 'Voice Room',
            guildName: guild.name,
            isBot: false,
          }, {
            sendMessage: (cid, p) => guild.channels?.cache.get(cid)?.send(p),
            sendDm: async (uid, p) => {
              const u = await guild.client?.users.fetch(uid).catch(() => null);
              return u?.send(p);
            },
          }).catch(() => {})
        );
      } else if (oldState.channelId && !newState.channelId) {
        // Member keluar dari voice channel
        voicePromises.push(
          automationEngine.handleTrigger('VOICE_LEAVE', {
            guildId: guild.id,
            userId: member.id,
            userTag: member.user?.tag || member.displayName,
            channelId: oldState.channelId,
            channelName: oldState.channel?.name || 'Voice Room',
            guildName: guild.name,
            isBot: false,
          }, {
            sendMessage: (cid, p) => guild.channels?.cache.get(cid)?.send(p),
            sendDm: async (uid, p) => {
              const u = await guild.client?.users.fetch(uid).catch(() => null);
              return u?.send(p);
            },
          }).catch(() => {})
        );
      }
    }

    // Jalankan seluruh handler voice state secara non-blocking paralel
    await Promise.allSettled(voicePromises);
  },
};
