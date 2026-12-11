require('dotenv').config();

if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'file:./dev.db';
}

const { REST, Routes } = require('discord.js');
const fs = require('fs');
const path = require('path');

const commands = [];
const commandsPath = path.join(__dirname, 'commands');

function getFilesRecursively(dir) {
  if (!fs.existsSync(dir)) return [];
  let results = [];
  const list = fs.readdirSync(dir, { withFileTypes: true });
  for (const item of list) {
    const lowerName = item.name.toLowerCase();
    if (lowerName === 'music' || lowerName.includes('music')) {
      continue;
    }
    const fullPath = path.join(dir, item.name);
    if (item.isDirectory()) {
      results = results.concat(getFilesRecursively(fullPath));
    } else if (item.name.endsWith('.js')) {
      results.push(fullPath);
    }
  }
  return results;
}

const commandFiles = getFilesRecursively(commandsPath);
for (const file of commandFiles) {
  const command = require(file);
  if ('data' in command && 'execute' in command) {
    commands.push(command.data.toJSON());
    console.log(`[DEPLOY LOADER] Perintah dimuat: /${command.data.name}`);
  }
}

if (!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) {
  console.error('[GAGAL] DISCORD_TOKEN atau CLIENT_ID belum diisi di file .env!');
  process.exit(1);
}

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log(`\n⏳ Mendaftarkan ${commands.length} slash commands ke Discord API...`);

    const guildIds = (process.env.GUILD_ID || '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);

    if (guildIds.length > 0) {
      for (const gId of guildIds) {
        try {
          await rest.put(
            Routes.applicationGuildCommands(process.env.CLIENT_ID, gId),
            { body: commands }
          );
          console.log(`✅ Berhasil mendaftarkan slash command di Server ID: ${gId}`);
        } catch (err) {
          console.error(`❌ Gagal mendaftarkan di Server ID ${gId}:`, err.message);
        }
      }
    } else {
      await rest.put(
        Routes.applicationCommands(process.env.CLIENT_ID),
        { body: commands }
      );
      console.log('✅ Berhasil mendaftarkan slash command secara Global (Semua Server)!');
    }
  } catch (error) {
    console.error('❌ Gagal mendaftarkan slash command:', error);
  }
})();

