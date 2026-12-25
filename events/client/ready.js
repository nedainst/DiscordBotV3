const { ActivityType, REST, Routes } = require('discord.js');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { cleanupGhostVoiceChannels } = require('../../utils/tempVoiceManager.js');

const HASH_FILE = path.join(__dirname, '..', '..', 'data', '.commandHash');
const DEPLOY_VERSION = 'v6-report-v2';

async function syncSlashCommands(client) {
  if (!client.commands?.size) return;

  const commandData = client.commands.map((cmd) => cmd.data.toJSON());
  const guildScope = process.env.GUILD_ID || 'global';
  const currentHash = crypto
    .createHash('sha256')
    .update(`${DEPLOY_VERSION}:${client.user.id}:${JSON.stringify(commandData)}:${guildScope}`)
    .digest('hex');

  const lastHash = fs.existsSync(HASH_FILE) ? fs.readFileSync(HASH_FILE, 'utf-8').trim() : '';
  if (currentHash === lastHash) {
    console.log(`[SMART-DEPLOY] ${client.commands.size} commands up to date; skipping API sync.`);
    return;
  }

  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  const guildIds = (process.env.GUILD_ID || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

  if (guildIds.length > 0) {
    // Clear global scope so old global commands do not appear alongside guild commands.
    await rest.put(Routes.applicationCommands(client.user.id), { body: [] }).catch(() => {});

    for (const guildId of guildIds) {
      try {
        await rest.put(Routes.applicationGuildCommands(client.user.id, guildId), { body: commandData });
        console.log(`[AUTO-DEPLOY] Synced ${commandData.length} commands to guild ${guildId}.`);
      } catch (err) {
        console.error(`[AUTO-DEPLOY ERROR] Guild ${guildId}:`, err.message);
      }
    }
  } else {
    // Clear guild scope across joined servers so stale guild commands do not linger.
    for (const guild of client.guilds.cache.values()) {
      await rest.put(Routes.applicationGuildCommands(client.user.id, guild.id), { body: [] }).catch(() => {});
    }
    await rest.put(Routes.applicationCommands(client.user.id), { body: commandData });
    console.log(`[AUTO-DEPLOY] Synced ${commandData.length} commands globally.`);
  }

  fs.writeFileSync(HASH_FILE, currentHash, 'utf-8');
}

function startRotatingPresence(client) {
  let index = 0;

  const update = () => {
    if (!client.user) return;
    const guilds = client.guilds.cache.size;
    const members = client.guilds.cache.reduce((sum, g) => sum + (g.memberCount || 0), 0);
    const presets = [
      { name: `/help • ${guilds} Server`, type: ActivityType.Listening },
      { name: `Silhouette Bot • ${members.toLocaleString('id-ID')} Member`, type: ActivityType.Watching },
      { name: '💌 Menfess & 🎁 Chat Drop | /setup', type: ActivityType.Playing },
      { name: '🎙️ Temp Voice & Arcade | /game', type: ActivityType.Playing },
    ];
    client.user.setPresence({ status: 'online', activities: [presets[index++ % presets.length]] });
  };

  update();
  const timer = setInterval(update, 5 * 60 * 1000);
  if (typeof timer.unref === 'function') timer.unref();
}

function initBackgroundSchedulers(client) {
  const schedulers = [
    ['giveaway', '../../utils/giveawayManager.js', 'initGiveawayScheduler'],
    ['reminder', '../../utils/reminderManager.js', 'initReminderScheduler'],
    ['ticket watcher', '../../utils/ticketManager.js', 'initTicketInactivityWatcher'],
  ];

  for (const [name, modulePath, fnName] of schedulers) {
    try {
      require(modulePath)[fnName](client);
    } catch (err) {
      console.error(`[SCHEDULER ERROR] Failed to start ${name}:`, err.message);
    }
  }
}

module.exports = {
  name: 'clientReady',
  once: true,

  async execute(client) {
    console.log(`[READY] ${client.user.tag} (${client.user.id}) online in ${client.guilds.cache.size} server(s).`);

    await syncSlashCommands(client).catch((err) => {
      console.error('[AUTO-DEPLOY ERROR]', err);
    });

    await cleanupGhostVoiceChannels(client).catch((err) => {
      console.error('[CLEANUP GHOST VC ERROR]', err);
    });

    initBackgroundSchedulers(client);
    startRotatingPresence(client);
  },
};
