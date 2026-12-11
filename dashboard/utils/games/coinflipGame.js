const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { formatCoins, recordGame, getUserStats } = require('../gameManager.js');

function playCoinflip(guildId, userId, userChoice, bet = 50) {
  const isHeads = Math.random() < 0.5;
  const flipResult = isHeads ? 'heads' : 'tails';
  const flipEmoji = isHeads ? '🦅' : '🪙';
  const flipLabel = isHeads ? 'Gambar (Heads)' : 'Angka (Tails)';

  const isWin = userChoice === flipResult;
  const profit = isWin ? bet : -bet;

  recordGame(guildId, userId, 'coinflip', isWin ? 'win' : 'loss', profit);
  const user = getUserStats(guildId, userId);

  return {
    userChoice,
    flipResult,
    flipEmoji,
    flipLabel,
    isWin,
    bet,
    profit,
    newBalance: user.coins,
  };
}

function buildCoinflipEmbed(result, user) {
  const isWin = result.isWin;
  const userChoiceLabel = result.userChoice === 'heads' ? '🦅 Gambar' : '🪙 Angka';

  const embed = new EmbedBuilder()
    .setColor(isWin ? '#10B981' : '#EF4444')
    .setTitle('🪙 Lempar Koin Keberuntungan (Coinflip)')
    .setDescription(
      `Pemain: <@${user.id}>\n` +
      `Taruhan: ${formatCoins(result.bet)}\n\n` +
      `👤 Pilihan Anda: **${userChoiceLabel}**\n` +
      `🪙 Hasil Lemparan: ${result.flipEmoji} **${result.flipLabel}**\n\n` +
      `> ${isWin ? `🎉 **TEBAKAN TEPAT!** Anda menang (+${formatCoins(result.profit)})!` : `🔴 **TEBAKAN MELESET!** Anda kalah (-${formatCoins(result.bet)}).`}\n\n` +
      `💳 **Sisa Saldo Koin:** ${formatCoins(result.newBalance)}`
    )
    .setFooter({ text: 'Peluang 50:50 yang adil dan transparan!' })
    .setTimestamp();

  return embed;
}

function buildCoinflipComponents(bet = 50) {
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`cf_play|heads|${bet}`)
      .setLabel('Gambar (Heads)')
      .setEmoji('🦅')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`cf_play|tails|${bet}`)
      .setLabel('Angka (Tails)')
      .setEmoji('🪙')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`cf_play|heads|${bet * 2}`)
      .setLabel(`Gandakan (${bet * 2})`)
      .setEmoji('⚡')
      .setStyle(ButtonStyle.Secondary)
  );

  return [row];
}

/**
 * Render hasil coinflip via Universal Message Engine dengan fallback
 */
async function renderCoinflipResult(guildId, result, user) {
  const defaultEmbed = buildCoinflipEmbed(result, user);
  try {
    const { messageRenderer } = require('../messages/messageRenderer.js');
    const userChoiceLabel = result.userChoice === 'heads' ? '🦅 Gambar' : '🪙 Angka';
    const flipResultLabel = `${result.flipEmoji} ${result.flipLabel}`;
    const profitStr = result.isWin ? `+${result.profit}` : `${result.profit}`;

    const rendered = await messageRenderer.render(guildId, 'GAME_COINFLIP_RESULT', {
      user,
      username: user.username,
      game: 'Coinflip',
      bet: String(result.bet),
      profit: profitStr,
      userChoice: userChoiceLabel,
      flipResult: flipResultLabel,
      balance: String(result.newBalance),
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
  playCoinflip,
  buildCoinflipEmbed,
  renderCoinflipResult,
  buildCoinflipComponents,
};
