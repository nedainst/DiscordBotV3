const fs = require('fs');
const path = require('path');

// Whitelist prevents stale untracked command files on container storage from registering.
const ACTIVE_COMMAND_FILES = new Set([
  'eco.js', 'fun.js', 'game.js', 'wordchain.js',
  'giveaway.js', 'mod.js', 'setup.js', 'timeoutUserMenu.js', 'warnUserMenu.js',
  'afk.js', 'bookmarkMessageMenu.js', 'confess.js', 'editEmbedMenu.js',
  'getAvatarMenu.js', 'help.js', 'info.js', 'level.js', 'menu.js', 'poll.js',
  'quoteMessageMenu.js', 'remind.js', 'report.js', 'reportMessageMenu.js', 'reportUserMenu.js',
  'suggestMessageMenu.js', 'ticket.js', 'userInfoMenu.js', 'voice.js',
]);

const SKIPPED_SEGMENTS = ['music', 'lavalink'];

function listJsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];

  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const lower = item.name.toLowerCase();
    if (SKIPPED_SEGMENTS.some((s) => lower.includes(s))) continue;

    const fullPath = path.join(dir, item.name);
    if (item.isDirectory()) {
      results.push(...listJsFiles(fullPath));
    } else if (item.name.endsWith('.js')) {
      results.push(fullPath);
    }
  }
  return results;
}

function loadCommands(client, baseDir) {
  const files = listJsFiles(path.join(baseDir, 'commands'));
  for (const file of files) {
    if (!ACTIVE_COMMAND_FILES.has(path.basename(file))) continue;
    try {
      const command = require(file);
      if (command?.data && command?.execute) {
        client.commands.set(command.data.name, command);
      }
    } catch (err) {
      console.error(`[COMMAND ERROR] Failed to load ${file}:`, err);
    }
  }
  console.log(`[LOADER] Loaded ${client.commands.size} commands.`);
}

function loadComponentHandlers(collection, dir, label) {
  for (const file of listJsFiles(dir)) {
    if (path.basename(file).toLowerCase() === 'reactionrolemanager.js') continue;
    try {
      const handler = require(file);
      if (!handler?.customId || !handler?.execute) continue;
      const ids = Array.isArray(handler.customId) ? handler.customId : [handler.customId];
      for (const id of ids) collection.set(id, handler);
    } catch (err) {
      console.error(`[${label} ERROR] Failed to load ${file}:`, err);
    }
  }
  console.log(`[LOADER] Loaded ${collection.size} ${label.toLowerCase()} handlers.`);
}

function loadEvents(client, baseDir) {
  const files = listJsFiles(path.join(baseDir, 'events'));
  let count = 0;

  for (const file of files) {
    try {
      const event = require(file);
      if (!event?.name || !event?.execute) continue;
      const runner = (...args) => event.execute(...args, client);
      if (event.once) client.once(event.name, runner);
      else client.on(event.name, runner);
      count++;
    } catch (err) {
      console.error(`[EVENT ERROR] Failed to load ${file}:`, err);
    }
  }
  console.log(`[LOADER] Loaded ${count} event listeners.`);
}

function loadAllHandlers(client, baseDir) {
  loadCommands(client, baseDir);
  loadComponentHandlers(client.buttons, path.join(baseDir, 'interactions', 'buttons'), 'BUTTON');
  loadComponentHandlers(client.modals, path.join(baseDir, 'interactions', 'modals'), 'MODAL');
  loadComponentHandlers(client.selectMenus, path.join(baseDir, 'interactions', 'selectMenus'), 'SELECT MENU');
  loadEvents(client, baseDir);
}

module.exports = {
  ACTIVE_COMMAND_FILES,
  listJsFiles,
  loadAllHandlers,
};
