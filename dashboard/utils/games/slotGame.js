const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { formatCoins, recordGame, getUserStats } = require('../gameManager.js');

const SYMBOLS = [
  { emoji: '💎', name: 'Berlian', multiplier: 50, weight: 2 },
  { emoji: '7️⃣', name: 'Lucky Seven', multiplier: 25, weight: 4 },
  { emoji: '🔔', name: 'Lonceng Emas', multiplier: 15, weight: 6 },
  { emoji: '🍇', name: 'Anggur', multiplier: 10, weight: 10 },
  { emoji: '🍉', name: 'Semangka', multiplier: 8, weight: 12 },
  { emoji: '🍒', name: 'Ceri', multiplier: 5, weight: 15 },
  { emoji: '🍋', name: 'Lemon', multiplier: 3, weight: 18 },
];

function getRandomSymbol() {
  const totalWeight = SYMBOLS.reduce((acc, s) => acc + s.weight, 0);
  let random = Math.floor(Math.random() * totalWeight);

  for (const s of SYMBOLS) {
    if (random < s.weight) return s;
    random -= s.weight;
  }
  return SYMBOLS[SYMBOLS.length - 1];
}

function playSlot(guildId, userId, bet = 50) {
  const reel1 = getRandomSymbol();
  const reel2 = getRandomSymbol();
  const reel3 = getRandomSymbol();

  let multiplier = 0;
  let outcome = 'loss';
  let winDesc = 'Sayang sekali, reel tidak cocok! Coba putaran berikutnya.';

  // 1. Tiga Simbol Sama (Jackpot)
  if (reel1.emoji === reel2.emoji && reel2.emoji === reel3.emoji) {
    multiplier = reel1.multiplier;
    outcome = 'win';
    winDesc = `💥 **JACKPOT! 3x ${reel1.emoji} ${reel1.name}!** Menang kelipatan **${multiplier}x**!`;
  }
  // 2. Dua Simbol Sama
  else if (reel1.emoji === reel2.emoji || reel2.emoji === reel3.emoji || reel1.emoji === reel3.emoji) {
    multiplier = 1.5;
    outcome = 'win';
    winDesc = '✨ **DUO MATCH!** 2 Simbol kembar! Menang kelipatan **1.5x**!';
  }

  const profit = outcome === 'win' ? Math.floor(bet * multiplier) - bet : -bet;
  const totalPayout = outcome === 'win' ? Math.floor(bet * multiplier) : 0;

  recordGame(guildId, userId, 'slot', outcome, profit);
  const user = getUserStats(guildId, userId);

  return {
    reels: [reel1, reel2, reel3],
    outcome,
    multiplier,
    profit,
    totalPayout,
    winDesc,
    currentCoins: user.coins,
  };
}

function buildSlotEmbed(result, bet, user) {
  const [r1, r2, r3] = result.reels;
  const isWin = result.outcome === 'win';

  const embed = new EmbedBuilder()
    .setColor(isWin ? '#10B981' : '#EF4444')
    .setTitle('🎰 Las Vegas — Mesin Slot Klasik')
    .setDescription(
      `Pemain: <@${user.id}>\n` +
      `Taruhan: ${formatCoins(bet)}\n\n` +
      `╔═══════════════════════╗\n` +
      `║   ${r1.emoji}  │  ${r2.emoji}  │  ${r3.emoji}   ║\n` +
      `╚═══════════════════════╝\n\n` +
      `> ${result.winDesc}\n\n` +
      `💰 **Hadiah:** ${isWin ? `+${formatCoins(result.totalPayout)} (Profit: +${formatCoins(result.profit)})` : `-${formatCoins(bet)}`}\n` +
      `💳 **Sisa Saldo Koin:** ${formatCoins(result.currentCoins)}`
    )
    .setFooter({ text: 'Putar lagi untuk mengadu keberuntungan Anda!' })
    .setTimestamp();

  return embed;
}

function buildSlotComponents(bet) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`slot_spin|${bet}`)
      .setLabel(`Putar Lagi (${bet} Koin)`)
      .setStyle(ButtonStyle.Success)
      .setEmoji('🎰'),
    new ButtonBuilder()
      .setCustomId(`slot_spin|${bet * 2}`)
      .setLabel(`Gandakan (${bet * 2} Koin)`)
      .setStyle(ButtonStyle.Primary)
      .setEmoji('⚡')
  );

  return [row];
}

/**
 * Render hasil slot machine via Universal Message Engine dengan fallback
 */
async function renderSlotResult(guildId, result, bet, user) {
  const defaultEmbed = buildSlotEmbed(result, bet, user);
  try {
    const { messageRenderer } = require('../messages/messageRenderer.js');
    const [r1, r2, r3] = result.reels;
    const reelsStr = `${r1.emoji} │ ${r2.emoji} │ ${r3.emoji}`;
    const profitStr = result.profit >= 0 ? `+${result.profit}` : `${result.profit}`;

    const rendered = await messageRenderer.render(guildId, 'GAME_SLOT_RESULT', {
      user,
      username: user.username,
      game: 'Slot Machine',
      bet: String(bet),
      reels: reelsStr,
      payout: formatCoins(result.totalPayout),
      profit: profitStr,
      balance: formatCoins(result.currentCoins),
    });

    if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
      return {
        embed: rendered.embeds?.[0] || defaultEmbed,
        embeds: rendered.embeds || [defaultEmbed],
        content: rendered.content,
      };
    }
  } catch (_) {}

  return { embed: defaultEmbed, embeds: [defaultEmbed] };
}

module.exports = {
  playSlot,
  buildSlotEmbed,
  renderSlotResult,
  buildSlotComponents,
  SYMBOLS,
};
