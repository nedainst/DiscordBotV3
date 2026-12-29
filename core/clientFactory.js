const { Client, GatewayIntentBits, Partials, Collection, Options } = require('discord.js');
const healthMonitor = require('../utils/healthMonitor.js');

function createDiscordClient() {
  // Cap caches to keep RAM low on small container hosts.
  const client = new Client({
    makeCache: Options.cacheWithLimits({
      MessageManager: 10,
      PresenceManager: 0,
      ReactionManager: 0,
      ReactionUserManager: 0,
      GuildMemberManager: 100,
      VoiceStateManager: 50,
      StageInstanceManager: 0,
      ThreadManager: 5,
      ThreadMemberManager: 0,
      AutoModerationRuleManager: 0,
      GuildScheduledEventManager: 0,
      GuildBanManager: 0,
      GuildInviteManager: 0,
    }),
    sweepers: {
      ...Options.DefaultSweeperSettings,
      messages: { interval: 180, lifetime: 300 },
      users: {
        interval: 900,
        filter: () => (user) =>
          user.id !== client.user?.id &&
          !client.guilds.cache.some((g) => g.members.cache.has(user.id)),
      },
      guildMembers: {
        interval: 900,
        filter: () => (member) =>
          member.id !== client.user?.id && !member.voice?.channelId,
      },
      threads: { interval: 1800, lifetime: 900 },
    },
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.GuildMessageReactions,
      GatewayIntentBits.GuildExpressions,
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildWebhooks,
    ],
    partials: [
      Partials.Message,
      Partials.Channel,
      Partials.GuildMember,
      Partials.Reaction,
      Partials.User,
    ],
  });

  client.commands = new Collection();
  client.buttons = new Collection();
  client.modals = new Collection();
  client.selectMenus = new Collection();

  client.on('error', (err) => {
    console.error('[DISCORD CLIENT ERROR]', err);
    healthMonitor.recordError('clientError', err);
  });

  client.on('shardError', (err, shardId) => {
    console.error(`[SHARD #${shardId} ERROR]`, err);
    healthMonitor.recordError('shardError', err, { shardId });
  });

  client.on('shardReconnecting', (shardId) => {
    console.warn(`[SHARD #${shardId}] Reconnecting to Discord Gateway...`);
  });

  client.on('shardResume', (shardId, replayedEvents) => {
    console.log(`[SHARD #${shardId}] Resumed (${replayedEvents} events replayed).`);
  });

  return client;
}

module.exports = { createDiscordClient };
