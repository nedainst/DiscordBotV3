const crypto = require('crypto');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { recordGame, formatCoins } = require('../gameManager.js');

const GRID_SIZE = 16; // 4x4 grid fits in 4 ActionRows, leaving row 5 for Cashout.
const MINE_COUNT = 3;
const MULTIPLIERS = [1.0, 1.25, 1.55, 1.95, 2.5, 3.25, 4.3, 5.8, 7.8, 10.5, 14.0, 19.0, 26.0, 35.0];

const activeMines = new Map();

setInterval(() => {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, game] of activeMines.entries()) {
    if (game.createdAt < cutoff) activeMines.delete(id);
  }
}, 5 * 60 * 1000).unref();

function createMinesGame(guildId, userId, bet = 50) {
  const id = crypto.randomBytes(4).toString('hex');
  const mines = new Set();
  while (mines.size < MINE_COUNT) {
    mines.add(crypto.randomInt(0, GRID_SIZE));
  }

  const game = {
    id,
    guildId,
    userId,
    bet,
    mines,
    revealed: new Set(),
    status: 'playing', // 'playing' | 'won' | 'lost'
    explodedAt: null,
    payout: 0,
    createdAt: Date.now(),
  };

  activeMines.set(id, game);
  return game;
}

function getMinesGame(id) {
  return activeMines.get(id) || null;
}

function getCurrentMultiplier(game) {
  return MULTIPLIERS[Math.min(game.revealed.size, MULTIPLIERS.length - 1)];
}

function revealMinesCell(game, index) {
  if (game.status !== 'playing' || game.revealed.has(index)) return game;

  if (game.mines.has(index)) {
    game.status = 'lost';
    game.explodedAt = index;
    game.payout = 0;
    recordGame(game.guildId, game.userId, 'mines', 'loss', -game.bet);
    activeMines.delete(game.id);
    return game;
  }

  game.revealed.add(index);
  const safeCells = GRID_SIZE - MINE_COUNT;
  if (game.revealed.size >= safeCells) {
    return cashoutMinesGame(game);
  }
  return game;
}

function cashoutMinesGame(game) {
  if (game.status !== 'playing' || game.revealed.size === 0) return game;
  const mult = getCurrentMultiplier(game);
  const gross = Math.round(game.bet * mult);
  const netProfit = gross - game.bet;
  game.status = 'won';
  game.payout = gross;
  recordGame(game.guildId, game.userId, 'mines', 'win', netProfit);
  activeMines.delete(game.id);
  return game;
}

function buildMinesEmbed(game) {
  const mult = getCurrentMultiplier(game);
  const nextMult = MULTIPLIERS[Math.min(game.revealed.size + 1, MULTIPLIERS.length - 1)];
  const potential = Math.round(game.bet * mult);

  let color = '#06B6D4';
  let statusLine = `Pilih kotak aman untuk membuka **💎 Berlian**. Hati-hati **${MINE_COUNT} 💣 Ranjau** tersembunyi!`;

  if (game.status === 'won') {
    color = '#10B981';
    statusLine = `🎉 **CASHOUT BERHASIL!** Kamu membawa pulang **${formatCoins(game.payout)}** (\`${mult}x\`)!`;
  } else if (game.status === 'lost') {
    color = '#EF4444';
    statusLine = `💥 **BOOM!** Kamu menginjak ranjau dan kehilangan taruhan **${formatCoins(game.bet)}**.`;
  }

  return new EmbedBuilder()
    .setColor(color)
    .setTitle('💣 Ranjau Berlian — Minesweeper Cashout')
    .setDescription(
      `Pemain: <@${game.userId}>\n` +
      `${statusLine}\n\n` +
      `• 💰 **Taruhan:** ${formatCoins(game.bet)}\n` +
      `• 💎 **Berlian Terbuka:** \`${game.revealed.size} / ${GRID_SIZE - MINE_COUNT}\`\n` +
      `• 📈 **Multiplier:** \`${mult}x\` ${game.status === 'playing' ? `*(Berikutnya: \`${nextMult}x\`)*` : ''}\n` +
      `• 🏆 **Hadiah Saat Ini:** ${formatCoins(game.status === 'playing' ? potential : game.payout)}`
    )
    .setFooter({ text: 'Klik Cashout kapan saja untuk mengamankan hadiahmu!' })
    .setTimestamp();
}

function buildMinesComponents(game) {
  const rows = [];
  const ended = game.status !== 'playing';

  for (let r = 0; r < 4; r++) {
    const row = new ActionRowBuilder();
    for (let c = 0; c < 4; c++) {
      const idx = r * 4 + c;
      const isMine = game.mines.has(idx);
      const isOpen = game.revealed.has(idx);

      let emoji = '🟦';
      let style = ButtonStyle.Secondary;

      if (isOpen) {
        emoji = '💎';
        style = ButtonStyle.Success;
      } else if (ended && isMine) {
        emoji = idx === game.explodedAt ? '💥' : '💣';
        style = ButtonStyle.Danger;
      }

      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`mines_cell|${game.id}|${idx}`)
          .setEmoji(emoji)
          .setStyle(style)
          .setDisabled(ended || isOpen)
      );
    }
    rows.push(row);
  }

  if (ended) {
    rows.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`mines_replay|${game.bet}`)
          .setLabel(`Main Lagi (${game.bet} Koin)`)
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🔄'),
        new ButtonBuilder()
          .setCustomId('game_hub_back')
          .setLabel('Kembali ke Arcade')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('🏠')
      )
    );
  } else {
    const cashoutVal = Math.round(game.bet * getCurrentMultiplier(game));
    rows.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`mines_cashout|${game.id}`)
          .setLabel(game.revealed.size > 0 ? `Cashout (${cashoutVal} Koin)` : 'Buka min. 1 kotak')
          .setStyle(ButtonStyle.Success)
          .setEmoji('💰')
          .setDisabled(game.revealed.size === 0),
        new ButtonBuilder()
          .setCustomId('game_hub_back')
          .setLabel('Arcade')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('🏠')
      )
    );
  }

  return rows;
}

module.exports = {
  createMinesGame,
  getMinesGame,
  revealMinesCell,
  cashoutMinesGame,
  buildMinesEmbed,
  buildMinesComponents,
};
