const crypto = require('crypto');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { recordGame, formatCoins } = require('../gameManager.js');
const { renderElementalBoard } = require('./gameRenderer.js');

const ELEMENTS = {
  fire: { key: 'fire', label: 'Api', emoji: '🔥', beats: 'nature' },
  water: { key: 'water', label: 'Air', emoji: '💧', beats: 'fire' },
  nature: { key: 'nature', label: 'Alam', emoji: '🌿', beats: 'volt' },
  volt: { key: 'volt', label: 'Petir', emoji: '⚡', beats: 'water' },
  shield: { key: 'shield', label: 'Perisai', emoji: '🛡️', beats: null },
};

const BOSS_POOL = [
  { name: 'Ignis Sovereign', emoji: '🐉' },
  { name: 'Leviathan Abyss', emoji: '🌊' },
  { name: 'Sylvan Guardian', emoji: '🌳' },
  { name: 'Volt Archon', emoji: '⚡' },
];

const activeDuels = new Map();

setInterval(() => {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, duel] of activeDuels.entries()) {
    if (duel.createdAt < cutoff) activeDuels.delete(id);
  }
}, 5 * 60 * 1000).unref();

function buildHpBar(hp) {
  const clamped = Math.max(0, Math.min(100, hp));
  const filled = Math.round(clamped / 10);
  const color = clamped > 50 ? '🟩' : clamped > 25 ? '🟨' : '🟥';
  return `${color.repeat(filled)}${'⬛'.repeat(10 - filled)} \`${clamped}/100 HP\``;
}

function createElementalGame(guildId, userId, bet = 75) {
  const id = crypto.randomBytes(4).toString('hex');
  const boss = BOSS_POOL[crypto.randomInt(0, BOSS_POOL.length)];
  const duel = {
    id,
    guildId,
    userId,
    bet,
    boss,
    playerHp: 100,
    bossHp: 100,
    round: 1,
    maxRounds: 6,
    lastLog: 'Pilih kartu elemen untuk menyerang atau **🛡️ Perisai** untuk bertahan + memulihkan HP!',
    status: 'playing',
    createdAt: Date.now(),
  };
  activeDuels.set(id, duel);
  return duel;
}

function getElementalGame(id) {
  return activeDuels.get(id) || null;
}

function playElementalTurn(duel, playerMove) {
  if (duel.status !== 'playing') return duel;

  const bossChoices = ['fire', 'water', 'nature', 'volt', 'shield'];
  const bossMove = bossChoices[crypto.randomInt(0, bossChoices.length)];
  const pEl = ELEMENTS[playerMove] || ELEMENTS.fire;
  const bEl = ELEMENTS[bossMove];

  let pDmg = 0;
  let bDmg = 0;
  let note = '';

  if (playerMove === 'shield' && bossMove === 'shield') {
    duel.playerHp = Math.min(100, duel.playerHp + 10);
    duel.bossHp = Math.min(100, duel.bossHp + 10);
    note = 'Keduanya bertahan dan memulihkan +10 HP!';
  } else if (playerMove === 'shield') {
    const incoming = crypto.randomInt(18, 28);
    bDmg = Math.round(incoming * 0.3);
    duel.playerHp = Math.min(100, duel.playerHp + 14 - bDmg);
    note = `Perisai menahan 70% serangan ${bEl.emoji} (-${bDmg} HP) & memulihkan +14 HP!`;
  } else if (bossMove === 'shield') {
    const outgoing = crypto.randomInt(18, 28);
    pDmg = Math.round(outgoing * 0.3);
    duel.bossHp = Math.min(100, duel.bossHp + 12 - pDmg);
    note = `Boss menangkis serangan ${pEl.emoji} (-${pDmg} HP) & memulihkan +12 HP!`;
  } else {
    const baseP = crypto.randomInt(18, 28);
    const baseB = crypto.randomInt(16, 26);
    if (pEl.beats === bossMove) {
      pDmg = Math.round(baseP * 1.65);
      bDmg = Math.round(baseB * 0.65);
      note = `💥 **SUPER EFEKTIF!** ${pEl.emoji} menghancurkan ${bEl.emoji}!`;
    } else if (bEl.beats === playerMove) {
      pDmg = Math.round(baseP * 0.65);
      bDmg = Math.round(baseB * 1.55);
      note = `⚠️ **TERTAHAN!** ${bEl.emoji} Boss mengungguli ${pEl.emoji} milikmu!`;
    } else {
      pDmg = baseP;
      bDmg = baseB;
      note = `⚔️ Bentrokan seimbang antara ${pEl.emoji} vs ${bEl.emoji}!`;
    }
    duel.bossHp = Math.max(0, duel.bossHp - pDmg);
    duel.playerHp = Math.max(0, duel.playerHp - bDmg);
  }

  duel.lastLog = `**Ronde ${duel.round}:** Kamu ${pEl.emoji} vs Boss ${bEl.emoji}\n${note} *(Boss -${pDmg} HP | Kamu -${bDmg} HP)*`;

  if (duel.bossHp <= 0 || duel.playerHp <= 0 || duel.round >= duel.maxRounds) {
    if (duel.bossHp <= 0 || duel.playerHp > duel.bossHp) {
      duel.status = 'won';
      const reward = Math.round(duel.bet * 1.6);
      recordGame(duel.guildId, duel.userId, 'elemental', 'win', reward);
    } else if (duel.playerHp < duel.bossHp) {
      duel.status = 'lost';
      recordGame(duel.guildId, duel.userId, 'elemental', 'loss', -duel.bet);
    } else {
      duel.status = 'draw';
      recordGame(duel.guildId, duel.userId, 'elemental', 'draw', 0);
    }
    activeDuels.delete(duel.id);
  } else {
    duel.round += 1;
  }

  return duel;
}

function buildElementalEmbed(duel) {
  let color = '#8B5CF6';
  let resultBanner = '';

  if (duel.status === 'won') {
    color = '#10B981';
    resultBanner = `\n\n🏆 **MENANG!** Kamu menaklukkan **${duel.boss.name}** dan meraih **+${formatCoins(Math.round(duel.bet * 1.6))}**!`;
  } else if (duel.status === 'lost') {
    color = '#EF4444';
    resultBanner = `\n\n💀 **KALAH!** **${duel.boss.name}** terlalu kuat (-${formatCoins(duel.bet)}).`;
  } else if (duel.status === 'draw') {
    color = '#F59E0B';
    resultBanner = '\n\n🤝 **SERI!** Taruhanmu dikembalikan utuh.';
  }

  return new EmbedBuilder()
    .setColor(color)
    .setTitle(`🃏 Duel Elemen — vs ${duel.boss.emoji} ${duel.boss.name}`)
    .setDescription(`Pemain: <@${duel.userId}>\n> ${duel.lastLog}${resultBanner}`)
    .setImage('attachment://elemental-board.png')
    .setFooter({ text: '🔥 > 🌿 > ⚡ > 💧 > 🔥  •  🛡️ Perisai tahan 70% damage + heal' })
    .setTimestamp();
}

function buildElementalPayload(duel) {
  return {
    embeds: [buildElementalEmbed(duel)],
    files: [renderElementalBoard(duel)],
    attachments: [],
    components: buildElementalComponents(duel),
  };
}

function buildElementalComponents(duel) {
  if (duel.status !== 'playing') {
    return [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`elem_replay|${duel.bet}`)
          .setLabel('Duel Lagi')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🔄'),
        new ButtonBuilder()
          .setCustomId('game_hub_back')
          .setLabel('Kembali ke Arcade')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('🏠')
      ),
    ];
  }

  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`elem_move|${duel.id}|fire`).setLabel('Api').setEmoji('🔥').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`elem_move|${duel.id}|water`).setLabel('Air').setEmoji('💧').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`elem_move|${duel.id}|nature`).setLabel('Alam').setEmoji('🌿').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`elem_move|${duel.id}|volt`).setLabel('Petir').setEmoji('⚡').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`elem_move|${duel.id}|shield`).setLabel('Perisai').setEmoji('🛡️').setStyle(ButtonStyle.Secondary)
    ),
  ];
}

module.exports = {
  createElementalGame,
  getElementalGame,
  playElementalTurn,
  buildElementalEmbed,
  buildElementalComponents,
  buildElementalPayload,
};
