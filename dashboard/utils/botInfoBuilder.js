const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  version: djsVersion,
} = require('discord.js');
const os = require('os');
const fs = require('fs');
const path = require('path');
const botConfig = require('../config.json');

const DATA_DIR = path.join(__dirname, '..', 'data');

function safeReadJsonCount(filename) {
  try {
    const fullPath = path.join(DATA_DIR, filename);
    if (!fs.existsSync(fullPath)) return 0;
    const raw = fs.readFileSync(fullPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.length;
    if (typeof parsed === 'object' && parsed !== null) return Object.keys(parsed).length;
    return 0;
  } catch (_) {
    return 0;
  }
}

function createProgressBar(current, max, size = 10) {
  const ratio = Math.min(Math.max(current / max, 0), 1);
  const filled = Math.round(ratio * size);
  const empty = size - filled;
  const bar = '█'.repeat(filled) + '░'.repeat(empty);
  const percent = Math.round(ratio * 100);
  return `\`[${bar}]\` **${percent}%**`;
}

/**
 * Membangun payload interaktif untuk Bot Info dengan metrik performa sistem,
 * penggunaan RAM/CPU, statistik Discord, status database, dan tombol aksi.
 */
async function buildBotInfoPayload(client, interaction) {
  // Uptime perhitungan
  const uptimeSec = Math.floor(process.uptime());
  const days = Math.floor(uptimeSec / 86400);
  const hours = Math.floor((uptimeSec % 86400) / 3600);
  const minutes = Math.floor((uptimeSec % 3600) / 60);
  const seconds = uptimeSec % 60;
  const uptimeStr = `${days > 0 ? `${days}h ` : ''}${hours > 0 ? `${hours}j ` : ''}${minutes}m ${seconds}s`;
  const startTimeSec = Math.floor((Date.now() - uptimeSec * 1000) / 1000);

  // Ping Latency
  const wsPing = client.ws.ping;
  const wsIndicator = wsPing < 100 ? '🟢 Cepat' : wsPing < 250 ? '🟡 Stabil' : '🔴 Tinggi';
  const restPing = interaction ? Math.max(Date.now() - interaction.createdTimestamp, 0) : null;

  // Memori Process Node.js
  const mem = process.memoryUsage();
  const heapUsedMb = (mem.heapUsed / 1024 / 1024).toFixed(1);
  const heapTotalMb = (mem.heapTotal / 1024 / 1024).toFixed(1);
  const rssMb = (mem.rss / 1024 / 1024).toFixed(1);

  // Memori Host System (OS)
  const totalMemBytes = os.totalmem();
  const freeMemBytes = os.freemem();
  const usedMemBytes = totalMemBytes - freeMemBytes;
  const totalMemGb = (totalMemBytes / 1024 / 1024 / 1024).toFixed(2);
  const usedMemGb = (usedMemBytes / 1024 / 1024 / 1024).toFixed(2);
  const hostRamBar = createProgressBar(usedMemBytes, totalMemBytes, 8);

  // CPU Specs
  const cpus = os.cpus() || [];
  const cpuModel = cpus[0]?.model ? cpus[0].model.replace(/\s+/g, ' ').trim() : 'Standard CPU';
  const cpuCores = cpus.length;

  // Discord Scope Metrics
  let totalMembers = 0;
  let totalChannels = 0;
  let totalEmojis = 0;
  client.guilds.cache.forEach((g) => {
    totalMembers += g.memberCount || 0;
    totalChannels += g.channels.cache.size || 0;
    totalEmojis += g.emojis.cache.size || 0;
  });

  // Database Counts
  const totalTickets = safeReadJsonCount('tickets.json');
  const totalSuggestions = safeReadJsonCount('suggestions.json');
  const totalReports = safeReadJsonCount('reports.json');
  const totalRRPanels = safeReadJsonCount('reactionRoles.json');
  const totalGiveaways = safeReadJsonCount('giveaways.json');

  // Web Dashboard & Port
  const port = process.env.PORT || 3000;
  const isDashboardEnabled = process.env.ENABLE_DASHBOARD !== 'false';

  // Owner Aplikasi
  let appOwner = null;
  try {
    if (!client.application?.owner) {
      await client.application?.fetch();
    }
    appOwner = client.application?.owner?.tag || client.application?.owner?.name || client.application?.owner?.username || 'Administrator';
  } catch (_) {
    appOwner = 'Administrator';
  }

  const embed = new EmbedBuilder()
    .setColor(botConfig.colors.primary || '#5865F2')
    .setAuthor({
      name: `${client.user.username} • Sistem Monitoring & Status`,
      iconURL: client.user.displayAvatarURL({ dynamic: true }),
    })
    .setTitle(`🤖 Statistik & Informasi Sistem: ${client.user.username}`)
    .setThumbnail(client.user.displayAvatarURL({ dynamic: true, size: 512 }))
    .setDescription(
      `Sistem bot terintegrasi generasi modern dengan arsitektur **High-Performance Multi-Core**.\n` +
      `Melayani perlindungan keamanan, moderasi tingkat lanjut, tiket, verifikasi cerdas, dan interaktivitas server 24/7.`
    )
    .addFields(
      {
        name: '🌐 Skala & Komunitas Discord',
        value:
          `• 🏰 **Server Terhubung:** ${client.guilds.cache.size.toLocaleString('id-ID')} server\n` +
          `• 👥 **Pengguna Terpantau:** ${totalMembers.toLocaleString('id-ID')} pengguna\n` +
          `• 💬 **Saluran Terindeks:** ${totalChannels.toLocaleString('id-ID')} saluran\n` +
          `• ✨ **Emoji Terindeks:** ${totalEmojis.toLocaleString('id-ID')} emoji`,
        inline: true,
      },
      {
        name: '⚡ Latensi & Waktu Aktif',
        value:
          `• ⏱️ **Uptime:** ${uptimeStr}\n` +
          `• 🚀 **Aktif Sejak:** <t:${startTimeSec}:R>\n` +
          `• 📡 **WebSocket Ping:** \`${wsPing}ms\` (${wsIndicator})\n` +
          `• 🔄 **REST Latency:** \`${restPing !== null ? `${restPing}ms` : 'Aktif'}\``,
        inline: true,
      },
      {
        name: '💾 Konsumsi Memori (RAM)',
        value:
          `• 📦 **Process Heap:** \`${heapUsedMb} MB / ${heapTotalMb} MB\`\n` +
          `• 📊 **Process RSS:** \`${rssMb} MB\`\n` +
          `• 🖥️ **Host RAM:** \`${usedMemGb} GB / ${totalMemGb} GB\`\n` +
          `• ${hostRamBar}`,
        inline: false,
      },
      {
        name: '🖥️ Mesin & Lingkungan Host',
        value:
          `• ⚙️ **Prosessor:** ${cpuModel} (${cpuCores} Cores)\n` +
          `• 💻 **Sistem Operasi:** \`${os.type()} ${os.release()} (${os.arch()})\`\n` +
          `• 🟢 **Node.js:** \`${process.version}\` • 🤖 **Discord.js:** \`v${djsVersion}\``,
        inline: false,
      },
      {
        name: '📦 Skala Modul & Fitur Internal',
        value:
          `• ⚡ **Slash Commands:** ${client.commands.size} perintah\n` +
          `• 🔘 **Tombol & Menu:** ${client.buttons.size} tombol | ${client.selectMenus.size} menu\n` +
          `• 🎭 **Panel Reaction Role:** ${totalRRPanels} panel aktif\n` +
          `• 🎫 **Tiket Bantuan:** ${totalTickets} sesi\n` +
          `• 💡 **Saran Komunitas:** ${totalSuggestions} saran\n` +
          `• 🚨 **Laporan Kasus:** ${totalReports} laporan\n` +
          `• 🎉 **Giveaways Aktif:** ${totalGiveaways} giveaway`,
        inline: true,
      },
      {
        name: '🛡️ Pengembang & Dashboard',
        value:
          `• 👑 **Pemilik / Pengembang:** \`${appOwner}\`\n` +
          `• 🌐 **Web Dashboard:** \`${isDashboardEnabled ? `Online (Port ${port})` : 'Nonaktif'}\`\n` +
          `• 📅 **Akun Dibuat:** <t:${Math.floor(client.user.createdTimestamp / 1000)}:D>\n` +
          `• 🔒 **Proteksi Thread:** Non-blocking debounced cache`,
        inline: true,
      }
    )
    .setFooter({
      text: `Silhouette Bot Enterprise • ${client.guilds.cache.size} Servers • ${totalMembers} Users`,
      iconURL: client.user.displayAvatarURL(),
    })
    .setTimestamp();

  // Tombol Interaktif
  const row = new ActionRowBuilder();

  // Tombol Refresh Realtime
  row.addComponents(
    new ButtonBuilder()
      .setCustomId('botinfo_refresh')
      .setLabel('Segarkan Metrik')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🔄')
  );

  // Tombol Unduh / Invite Bot
  const inviteUrl = `https://discord.com/oauth2/authorize?client_id=${client.user.id}&scope=bot%20applications.commands&permissions=8`;
  row.addComponents(
    new ButtonBuilder()
      .setLabel('Undang Bot')
      .setStyle(ButtonStyle.Link)
      .setURL(inviteUrl)
      .setEmoji('🤖')
  );

  // Tombol Dashboard jika aktif
  if (isDashboardEnabled) {
    row.addComponents(
      new ButtonBuilder()
        .setLabel('Web Dashboard')
        .setStyle(ButtonStyle.Link)
        .setURL(`http://localhost:${port}`)
        .setEmoji('🌐')
    );
  }

  return {
    embeds: [embed],
    components: [row],
  };
}

module.exports = {
  buildBotInfoPayload,
};
