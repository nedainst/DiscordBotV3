require('dotenv').config();

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'file:./dev.db';
}

const { createDiscordClient } = require('./core/clientFactory.js');
const { loadAllHandlers } = require('./core/loader.js');
const {
  validateRuntime,
  registerProcessGuards,
  attachCoreServices,
  initCoreServices,
  startWebDashboard,
  registerGracefulShutdown,
} = require('./core/lifecycle.js');

validateRuntime();
registerProcessGuards();

const client = createDiscordClient();
attachCoreServices(client);
loadAllHandlers(client, __dirname);

const dashboardServer = startWebDashboard(client);
initCoreServices(client);
registerGracefulShutdown(client, dashboardServer);

if (!process.env.DISCORD_TOKEN) {
  console.error('[ERROR] DISCORD_TOKEN is missing in .env.');
} else {
  client.login(process.env.DISCORD_TOKEN);
}
