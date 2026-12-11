const fs = require('fs');
const path = require('path');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../config.json');

const DATA_DIR = path.join(__dirname, '..', 'data');
const GIVEAWAYS_FILE = path.join(DATA_DIR, 'giveaways.json');
const GIVEAWAYS_BAK = path.join(DATA_DIR, 'giveaways.json.bak');

let giveawaysCache = null;

function loadGiveaways() {
  if (giveawaysCache !== null) return giveawaysCache;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(GIVEAWAYS_FILE)) {
      fs.writeFileSync(GIVEAWAYS_FILE, JSON.stringify({}, null, 2), 'utf-8');
      giveawaysCache = {};
    } else {
      const raw = fs.readFileSync(GIVEAWAYS_FILE, 'utf-8');
      if (!raw.trim() && fs.existsSync(GIVEAWAYS_BAK)) {
        giveawaysCache = JSON.parse(fs.readFileSync(GIVEAWAYS_BAK, 'utf-8') || '{}');
      } else {
        giveawaysCache = JSON.parse(raw || '{}');
      }
    }
  } catch (err) {
    console.error('[GIVEAWAY STORAGE ERROR]', err);
    if (fs.existsSync(GIVEAWAYS_BAK)) {
      try {
        giveawaysCache = JSON.parse(fs.readFileSync(GIVEAWAYS_BAK, 'utf-8') || '{}');
      } catch (_) {
        giveawaysCache = {};
      }
    } else {
      giveawaysCache = {};
    }
  }
  return giveawaysCache;
}

let giveawaySaveTimeout = null;

function scheduleSaveGiveaways() {
  if (giveawaySaveTimeout) clearTimeout(giveawaySaveTimeout);
  giveawaySaveTimeout = setTimeout(async () => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
      }
      const dataStr = JSON.stringify(giveawaysCache || {}, null, 2);
      await fs.promises.writeFile(GIVEAWAYS_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(GIVEAWAYS_BAK, dataStr, 'utf-8').catch(() => {});
    } catch (err) {
      console.error('[ASYNC SAVE GIVEAWAYS ERROR]', err);
    }
  }, 150);
}

function saveGiveaways() {
  scheduleSaveGiveaways();
}

function flushGiveawaysSync() {
  if (giveawaySaveTimeout) {
    clearTimeout(giveawaySaveTimeout);
    giveawaySaveTimeout = null;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const dataStr = JSON.stringify(giveawaysCache || {}, null, 2);
    fs.writeFileSync(GIVEAWAYS_FILE, dataStr, 'utf-8');
    fs.writeFileSync(GIVEAWAYS_BAK, dataStr, 'utf-8');
  } catch (err) {
    console.error('[FLUSH GIVEAWAYS ERROR]', err);
  }
}

function createGiveaway(messageId, data) {
  const store = loadGiveaways();
  store[messageId] = {
    messageId,
    guildId: data.guildId,
    channelId: data.channelId,
    prize: data.prize,
    endsAt: data.endsAt,
    winnersCount: data.winnersCount || 1,
    hostId: data.hostId,
    notes: data.notes || '',
    participants: [],
    ended: false,
    winners: [],
    createdAt: Date.now(),
  };
  saveGiveaways();
  return store[messageId];
}

function getGiveaway(messageId) {
  const store = loadGiveaways();
  return store[messageId] || null;
}

function updateGiveaway(messageId, updates) {
  const store = loadGiveaways();
  if (!store[messageId]) return null;
  store[messageId] = { ...store[messageId], ...updates };
  saveGiveaways();
  return store[messageId];
}

function addParticipant(messageId, userId) {
  const g = getGiveaway(messageId);
  if (!g || g.ended) return { success: false, reason: 'ENDED' };
  if (g.participants.includes(userId)) {
    // Toggle keluar jika sudah masuk
    g.participants = g.participants.filter(id => id !== userId);
    saveGiveaways();
    return { success: true, action: 'left', count: g.participants.length };
  } else {
    g.participants.push(userId);
    saveGiveaways();
    return { success: true, action: 'joined', count: g.participants.length };
  }
}

function getAllActiveGiveaways() {
  const store = loadGiveaways();
  return Object.values(store).filter(g => !g.ended);
}

function pickRandomWinners(participants, count) {
  if (!participants || participants.length === 0) return [];
  const shuffled = [...participants].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, Math.min(count, participants.length));
}

function getGiveawaysByGuild(guildId) {
  const store = loadGiveaways();
  return Object.values(store).filter(g => g.guildId === guildId).reverse();
}

/**
 * Mengundi dan menyelesaikan giveaway secara andal
 * @param {import('discord.js').Client} client
 * @param {string} messageId
 */
async function endGiveaway(client, messageId) {
  const currentG = getGiveaway(messageId);
  if (!currentG || currentG.ended) return null;

  const winners = pickRandomWinners(currentG.participants, currentG.winnersCount);
  updateGiveaway(messageId, { ended: true, winners });

  try {
    const channel = await client.channels.fetch(currentG.channelId).catch(() => null);
    if (!channel) return winners;

    const msg = await channel.messages.fetch(messageId).catch(() => null);
    if (!msg) return winners;

    const endEmbed = new EmbedBuilder()
      .setColor(winners.length > 0 ? config.colors.success : config.colors.warning)
      .setTitle(`🎉 GIVEAWAY BERAKHIR: ${currentG.prize}`)
      .setDescription(
        `• **Diselenggarakan oleh:** <@${currentG.hostId}>\n` +
        `• **Total Peserta:** ${currentG.participants.length} pengguna\n` +
        `• **Pemenang:** ${winners.length > 0 ? winners.map((w) => `<@${w}>`).join(', ') : '*(Tidak ada peserta yang memenuhi syarat)*'}\n\n` +
        (winners.length > 0
          ? `Selamat kepada ${winners.map((w) => `<@${w}>`).join(', ')}! Silakan hubungi <@${currentG.hostId}> untuk klaim hadiah Anda.`
          : 'Sayang sekali, giveaway ini berakhir tanpa adanya peserta.')
      )
      .setFooter({ text: 'Giveaway telah berakhir.' })
      .setTimestamp();

    const disabledRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`btn_giveaway_enter|${msg.id}`)
        .setLabel('Giveaway Berakhir')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🔒')
        .setDisabled(true),
      new ButtonBuilder()
        .setCustomId(`btn_giveaway_list|${msg.id}`)
        .setLabel(`Peserta (${currentG.participants.length})`)
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('👥')
    );

    await msg.edit({ embeds: [endEmbed], components: [disabledRow] }).catch(() => {});

    if (winners.length > 0) {
      await msg.reply({
        content: `🎊 **SELAMAT!** ${winners.map((w) => `<@${w}>`).join(', ')} telah memenangkan **${currentG.prize}**! 🎁`,
      }).catch(() => {});
    }
  } catch (err) {
    console.error(`[END GIVEAWAY ERROR] ${messageId}:`, err);
  }

  return winners;
}

let giveawaySchedulerInterval = null;

/**
 * Inisialisasi scheduler giveaway berkala saat bot siap (Crash/Restart-Proof)
 * @param {import('discord.js').Client} client
 */
function initGiveawayScheduler(client) {
  if (giveawaySchedulerInterval) clearInterval(giveawaySchedulerInterval);

  async function checkPendingGiveaways() {
    const active = getAllActiveGiveaways();
    const now = Date.now();
    for (const g of active) {
      if (g.endsAt <= now) {
        await endGiveaway(client, g.messageId);
      }
    }
  }

  // Pengecekan instan saat bot online
  checkPendingGiveaways().catch((err) => console.error('[GIVEAWAY INIT CHECK ERROR]', err));

  // Pengecekan otomatis setiap 15 detik
  giveawaySchedulerInterval = setInterval(() => {
    checkPendingGiveaways().catch((err) => console.error('[GIVEAWAY SCHEDULER ERROR]', err));
  }, 15000);
}

module.exports = {
  createGiveaway,
  getGiveaway,
  updateGiveaway,
  addParticipant,
  getAllActiveGiveaways,
  pickRandomWinners,
  getGiveawaysByGuild,
  endGiveaway,
  initGiveawayScheduler,
  flushGiveawaysSync,
};
