const crypto = require('crypto');
const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');
const { recordWin, recordLoss, formatCoins } = require('../gameManager.js');
const { renderUnoTable, renderUnoHand } = require('./unoRenderer.js');

const COLORS = ['red', 'yellow', 'green', 'blue'];
const COLOR_META = {
  red: { emoji: '🔴', name: 'Merah', hex: '#DC2626' },
  yellow: { emoji: '🟡', name: 'Kuning', hex: '#EAB308' },
  green: { emoji: '🟢', name: 'Hijau', hex: '#16A34A' },
  blue: { emoji: '🔵', name: 'Biru', hex: '#2563EB' },
  wild: { emoji: '🌈', name: 'Wild', hex: '#8B5CF6' },
};

const BOT_NAMES = ['Bot Luna', 'Bot Nova', 'Bot Axel'];
const ACTIVE_GAMES = new Map();
const GAME_TTL_MS = 20 * 60 * 1000;

setInterval(() => {
  const now = Date.now();
  for (const [id, g] of ACTIVE_GAMES.entries()) {
    if (now - g.updatedAt > GAME_TTL_MS) ACTIVE_GAMES.delete(id);
  }
}, 5 * 60 * 1000).unref();

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createOfficialDeck() {
  const deck = [];
  let seq = 1;
  for (const color of COLORS) {
    deck.push({ id: `c${seq++}`, color, value: '0' });
    for (let n = 1; n <= 9; n++) {
      deck.push({ id: `c${seq++}`, color, value: String(n) });
      deck.push({ id: `c${seq++}`, color, value: String(n) });
    }
    for (const action of ['skip', 'reverse', 'draw2']) {
      deck.push({ id: `c${seq++}`, color, value: action });
      deck.push({ id: `c${seq++}`, color, value: action });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: `c${seq++}`, color: 'wild', value: 'wild' });
    deck.push({ id: `c${seq++}`, color: 'wild', value: 'wild4' });
  }
  return shuffle(deck);
}

function formatCardLabel(card) {
  const meta = COLOR_META[card.color] || COLOR_META.wild;
  const valMap = {
    skip: 'Skip (⊘)',
    reverse: 'Reverse (⇄)',
    draw2: 'Draw +2',
    wild: 'Wild (Pilih Warna)',
    wild4: 'Wild Draw +4',
  };
  const valText = valMap[card.value] || card.value;
  return card.color === 'wild' ? `${meta.emoji} ${valText}` : `${meta.emoji} ${meta.name} ${valText}`;
}

function drawFromDeck(game, count = 1) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (game.deck.length === 0) {
      if (game.discardPile.length <= 1) break;
      const top = game.discardPile.pop();
      game.deck = shuffle(game.discardPile);
      game.discardPile = [top];
    }
    const card = game.deck.pop();
    if (card) drawn.push(card);
  }
  return drawn;
}

function getTopCard(game) {
  return game.discardPile[game.discardPile.length - 1];
}

function canPlayCard(game, card) {
  if (!card || game.status !== 'playing') return false;
  const top = getTopCard(game);
  if (!top) return true;

  if (game.pendingDraw > 0) {
    if (top.value === 'draw2') return card.value === 'draw2' || card.value === 'wild4';
    if (top.value === 'wild4') return card.value === 'wild4';
    return false;
  }

  if (card.color === 'wild') return true;
  if (card.color === game.currentColor) return true;
  if (card.value === top.value) return true;
  return false;
}

function nextIndex(game, steps = 1) {
  const n = game.players.length;
  return ((game.currentIndex + game.direction * steps) % n + n) % n;
}

function pushLog(game, entry) {
  game.logs.push(entry);
  if (game.logs.length > 5) game.logs.shift();
}

function createUnoLobby(guildId, hostUser) {
  const id = crypto.randomBytes(4).toString('hex');
  const game = {
    id,
    guildId,
    hostId: hostUser.id,
    status: 'lobby',
    isMultiplayer: false,
    players: [
      {
        id: hostUser.id,
        username: hostUser.displayName || hostUser.username,
        isBot: false,
        hand: [],
        saidUno: false,
      },
    ],
    deck: [],
    discardPile: [],
    currentColor: 'red',
    currentIndex: 0,
    direction: 1,
    pendingDraw: 0,
    pendingWild: null,
    drawnPlayable: false,
    turnCount: 1,
    winnerId: null,
    rewardCoins: 0,
    logs: [],
    tableMessage: null,
    updatedAt: Date.now(),
  };
  ACTIVE_GAMES.set(id, game);
  return game;
}

function getUnoGame(id) {
  return ACTIVE_GAMES.get(id) || null;
}

function deleteUnoGame(id) {
  ACTIVE_GAMES.delete(id);
}

function joinUnoLobby(game, user) {
  if (game.status !== 'lobby') return { ok: false, reason: 'Match sudah dimulai.' };
  if (game.players.some((p) => p.id === user.id)) return { ok: false, reason: 'Anda sudah berada di meja ini.' };
  if (game.players.length >= 4) return { ok: false, reason: 'Meja sudah penuh (maksimal 4 pemain).' };

  game.players.push({
    id: user.id,
    username: user.displayName || user.username,
    isBot: false,
    hand: [],
    saidUno: false,
  });
  game.updatedAt = Date.now();
  return { ok: true };
}

function startUnoMatch(game, mode = 'multi') {
  if (game.status !== 'lobby') return { ok: false, reason: 'Match sudah berjalan.' };

  if (mode === 'solo1') {
    game.players = [game.players[0]];
    game.players.push({ id: `bot_1_${game.id}`, username: BOT_NAMES[0], isBot: true, hand: [], saidUno: false });
  } else if (mode === 'solo3') {
    game.players = [game.players[0]];
    for (let i = 0; i < 3; i++) {
      game.players.push({ id: `bot_${i + 1}_${game.id}`, username: BOT_NAMES[i], isBot: true, hand: [], saidUno: false });
    }
  } else {
    // Multiplayer lobby: if only 1 human, add 1 bot so match can start
    if (game.players.length < 2) {
      game.players.push({ id: `bot_1_${game.id}`, username: BOT_NAMES[0], isBot: true, hand: [], saidUno: false });
    }
  }

  const humanCount = game.players.filter((p) => !p.isBot).length;
  game.isMultiplayer = humanCount > 1;
  game.deck = createOfficialDeck();
  game.discardPile = [];
  game.direction = 1;
  game.currentIndex = 0;
  game.pendingDraw = 0;
  game.pendingWild = null;
  game.drawnPlayable = false;
  game.turnCount = 1;
  game.status = 'playing';
  game.logs = [];

  for (const p of game.players) {
    p.hand = drawFromDeck(game, 7);
    p.saidUno = false;
  }

  // Starting card must be a regular colored card for a fair opening
  let firstIdx = game.deck.findIndex((c) => c.color !== 'wild' && !['draw2', 'skip', 'reverse'].includes(c.value));
  if (firstIdx === -1) firstIdx = 0;
  const [starter] = game.deck.splice(firstIdx, 1);
  game.discardPile.push(starter);
  game.currentColor = starter.color === 'wild' ? COLORS[crypto.randomInt(0, 4)] : starter.color;

  pushLog(game, `🎴 Match dimulai! Kartu pembuka: **${formatCardLabel(starter)}**`);
  game.updatedAt = Date.now();
  return { ok: true };
}

function finalizeWinner(game, winner) {
  game.status = 'finished';
  game.winnerId = winner.id;
  game.pendingDraw = 0;
  game.pendingWild = null;
  game.rewardCoins = game.players.length >= 3 ? 250 : 150;

  if (!winner.isBot) {
    recordWin(game.guildId, winner.id, 'uno', game.rewardCoins);
  }
  for (const p of game.players) {
    if (!p.isBot && p.id !== winner.id) {
      recordLoss(game.guildId, p.id, 'uno', 0);
    }
  }

  pushLog(game, `🏆 **${winner.username}** menghabiskan semua kartu dan MENANG!`);
  game.updatedAt = Date.now();
}

function applyCardResolution(game, player, card, chosenWildColor = null) {
  game.discardPile.push(card);
  game.drawnPlayable = false;

  if (card.color === 'wild') {
    game.currentColor = chosenWildColor || COLORS[crypto.randomInt(0, 4)];
  } else {
    game.currentColor = card.color;
  }

  if (player.hand.length === 0) {
    finalizeWinner(game, player);
    return;
  }

  // If player dropped to 1 card without pre-calling UNO, they are vulnerable to Catch!
  if (player.hand.length > 1) {
    player.saidUno = false;
  }

  const colMeta = COLOR_META[game.currentColor];
  let steps = 1;

  if (card.value === 'skip') {
    const skipped = game.players[nextIndex(game, 1)];
    pushLog(game, `⊘ **${player.username}** mainkan **${formatCardLabel(card)}** → **${skipped.username}** dilewati!`);
    steps = 2;
  } else if (card.value === 'reverse') {
    game.direction *= -1;
    if (game.players.length === 2) {
      pushLog(game, `⇄ **${player.username}** mainkan **${formatCardLabel(card)}** → 2P Reverse = giliran lagi!`);
      steps = 2;
    } else {
      const dirText = game.direction === 1 ? 'Searah ↻' : 'Berlawanan ↺';
      pushLog(game, `⇄ **${player.username}** mainkan **${formatCardLabel(card)}** → Arah jadi **${dirText}**!`);
      steps = 1;
    }
  } else if (card.value === 'draw2') {
    game.pendingDraw += 2;
    pushLog(game, `💥 **${player.username}** mainkan **${formatCardLabel(card)}** → Stack hukuman: **+${game.pendingDraw}**!`);
    steps = 1;
  } else if (card.value === 'wild4') {
    game.pendingDraw += 4;
    pushLog(
      game,
      `🌈 **${player.username}** mainkan **Wild +4** → Warna **${colMeta.emoji} ${colMeta.name}**, Stack: **+${game.pendingDraw}**!`
    );
    steps = 1;
  } else if (card.value === 'wild') {
    pushLog(game, `🌈 **${player.username}** mainkan **Wild** → Ganti warna ke **${colMeta.emoji} ${colMeta.name}**!`);
    steps = 1;
  } else {
    pushLog(game, `🃏 **${player.username}** mainkan **${formatCardLabel(card)}**`);
    steps = 1;
  }

  game.currentIndex = nextIndex(game, steps);
  game.turnCount += 1;
  game.updatedAt = Date.now();
}

function playCard(game, userId, cardId) {
  if (game.status !== 'playing') return { ok: false, reason: 'Match sudah berakhir.' };
  const player = game.players[game.currentIndex];
  if (!player || player.id !== userId) return { ok: false, reason: 'Bukan giliran Anda saat ini!' };
  if (game.pendingWild) return { ok: false, reason: 'Pilih warna Wild terlebih dahulu!' };

  const idx = player.hand.findIndex((c) => c.id === cardId);
  if (idx === -1) return { ok: false, reason: 'Kartu tidak ditemukan di tangan Anda.' };

  const card = player.hand[idx];
  if (!canPlayCard(game, card)) {
    return {
      ok: false,
      reason: game.pendingDraw > 0
        ? `Sedang ada Stack +${game.pendingDraw}! Hanya bisa counter dengan +2/+4 atau Ambil Kartu.`
        : 'Kartu tersebut tidak cocok dengan warna atau simbol di meja!',
    };
  }

  player.hand.splice(idx, 1);

  if (card.color === 'wild' && player.hand.length > 0 && !player.isBot) {
    game.pendingWild = { userId, card };
    game.updatedAt = Date.now();
    return { ok: true, needsColor: true };
  }

  applyCardResolution(game, player, card);
  return { ok: true, needsColor: false };
}

function chooseWildColor(game, userId, color) {
  if (!game.pendingWild || game.pendingWild.userId !== userId) {
    return { ok: false, reason: 'Tidak ada kartu Wild yang menunggu pilihan warna.' };
  }
  if (!COLORS.includes(color)) return { ok: false, reason: 'Warna tidak valid.' };

  const player = game.players[game.currentIndex];
  const { card } = game.pendingWild;
  game.pendingWild = null;

  applyCardResolution(game, player, card, color);
  return { ok: true };
}

function drawCardAction(game, userId) {
  if (game.status !== 'playing') return { ok: false, reason: 'Match sudah berakhir.' };
  const player = game.players[game.currentIndex];
  if (!player || player.id !== userId) return { ok: false, reason: 'Bukan giliran Anda saat ini!' };
  if (game.pendingWild) return { ok: false, reason: 'Pilih warna Wild terlebih dahulu!' };

  // Eating a pending draw stack (+2 / +4 / +6 ...)
  if (game.pendingDraw > 0) {
    const qty = game.pendingDraw;
    const drawn = drawFromDeck(game, qty);
    player.hand.push(...drawn);
    player.saidUno = false;
    game.pendingDraw = 0;
    game.drawnPlayable = false;
    pushLog(game, `📥 **${player.username}** menerima hukuman & mengambil **+${drawn.length} kartu**!`);
    game.currentIndex = nextIndex(game, 1);
    game.turnCount += 1;
    game.updatedAt = Date.now();
    return { ok: true, drawn, ateStack: true, playableDrawn: false };
  }

  // Regular draw (1 card)
  if (game.drawnPlayable) {
    // Player already drew a playable card this turn and chose to pass
    game.drawnPlayable = false;
    pushLog(game, `⏭️ **${player.username}** melewati giliran.`);
    game.currentIndex = nextIndex(game, 1);
    game.turnCount += 1;
    game.updatedAt = Date.now();
    return { ok: true, drawn: [], passed: true };
  }

  const drawn = drawFromDeck(game, 1);
  if (drawn.length > 0) {
    player.hand.push(drawn[0]);
    player.saidUno = false;
    if (canPlayCard(game, drawn[0])) {
      game.drawnPlayable = true;
      pushLog(game, `📥 **${player.username}** mengambil 1 kartu (bisa langsung dimainkan!).`);
      game.updatedAt = Date.now();
      return { ok: true, drawn, playableDrawn: true };
    }
  }

  pushLog(game, `📥 **${player.username}** mengambil 1 kartu dari dek.`);
  game.currentIndex = nextIndex(game, 1);
  game.turnCount += 1;
  game.updatedAt = Date.now();
  return { ok: true, drawn, playableDrawn: false };
}

function callUno(game, userId) {
  const player = game.players.find((p) => p.id === userId);
  if (!player) return { ok: false, reason: 'Anda bukan pemain di meja ini.' };
  if (player.hand.length > 2) return { ok: false, reason: 'Tombol UNO hanya bisa ditekan saat kartu Anda tersisa 1 atau 2!' };
  if (player.saidUno) return { ok: false, reason: 'Anda sudah berteriak UNO!' };

  player.saidUno = true;
  pushLog(game, `🔥 **${player.username}** berteriak **UNO!!**`);
  game.updatedAt = Date.now();
  return { ok: true };
}

function getCatchablePlayer(game) {
  return game.players.find((p) => p.hand.length === 1 && !p.saidUno) || null;
}

function catchUno(game, catcherId) {
  if (game.status !== 'playing') return { ok: false, reason: 'Match sudah berakhir.' };
  const target = getCatchablePlayer(game);
  if (!target) return { ok: false, reason: 'Tidak ada pemain yang lupa teriak UNO saat ini.' };
  if (target.id === catcherId) return { ok: false, reason: 'Anda tidak bisa menangkap diri sendiri! Tekan tombol UNO!.' };

  const catcher = game.players.find((p) => p.id === catcherId);
  const drawn = drawFromDeck(game, 2);
  target.hand.push(...drawn);
  target.saidUno = false;

  pushLog(
    game,
    `🚨 **${catcher?.username || 'Pemain'}** menangkap **${target.username}** yang lupa UNO! Penalti **+2 kartu**!`
  );
  game.updatedAt = Date.now();
  return { ok: true, target };
}

function pickBestBotColor(hand) {
  const counts = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const c of hand) {
    if (counts[c.color] !== undefined) counts[c.color] += 1;
  }
  return COLORS.reduce((best, col) => (counts[col] > counts[best] ? col : best), COLORS[crypto.randomInt(0, 4)]);
}

function runBotTurns(game) {
  let guard = 0;
  while (game.status === 'playing' && guard < 12) {
    const curr = game.players[game.currentIndex];
    if (!curr || !curr.isBot) break;
    guard += 1;

    // Bot may catch a forgetful human player (45% chance)
    const forgetful = getCatchablePlayer(game);
    if (forgetful && forgetful.id !== curr.id && crypto.randomInt(0, 100) < 45) {
      catchUno(game, curr.id);
    }

    const playable = curr.hand.filter((c) => canPlayCard(game, c));
    if (playable.length === 0) {
      const res = drawCardAction(game, curr.id);
      if (res.playableDrawn && res.drawn[0]) {
        const card = res.drawn[0];
        const idx = curr.hand.findIndex((c) => c.id === card.id);
        if (idx !== -1) curr.hand.splice(idx, 1);
        const wildCol = card.color === 'wild' ? pickBestBotColor(curr.hand) : null;
        applyCardResolution(game, curr, card, wildCol);
      }
      continue;
    }

    // Smart priority: non-wild action cards first if next player is low on cards, else highest value non-wild, save wilds for last
    const nextPlayer = game.players[nextIndex(game, 1)];
    playable.sort((a, b) => {
      const score = (c) => {
        if (c.color === 'wild') return c.value === 'wild4' ? 1 : 2;
        if (['draw2', 'skip', 'reverse'].includes(c.value)) return nextPlayer.hand.length <= 2 ? 10 : 6;
        return 5;
      };
      return score(b) - score(a);
    });

    const chosen = playable[0];
    const idx = curr.hand.findIndex((c) => c.id === chosen.id);
    curr.hand.splice(idx, 1);

    // 80% chance bot remembers to call UNO when dropping to 1 card
    if (curr.hand.length === 1 && crypto.randomInt(0, 100) < 80) {
      curr.saidUno = true;
      pushLog(game, `🔥 **${curr.username}** berteriak **UNO!!**`);
    }

    const wildCol = chosen.color === 'wild' ? pickBestBotColor(curr.hand) : null;
    applyCardResolution(game, curr, chosen, wildCol);
  }
}

function buildUnoLobbyPayload(game) {
  const seatLines = game.players
    .map((p, i) => `**${i + 1}.** <@${p.id}> ${i === 0 ? '*(Host)*' : ''}`)
    .join('\n');

  const embed = new EmbedBuilder()
    .setColor('#DC2626')
    .setTitle('🃏 Silhouette UNO Arena — Lobby Meja')
    .setDescription(
      'Mainkan **UNO Card Asli (108 Kartu)** lengkap dengan papan kartu visual HD, aturan **Stacking (+2/+4)**, **Skip & Reverse**, dan fitur **Teriak / Tangkap UNO!**\n\n' +
      `**👥 Pemain di Meja (${game.players.length}/4):**\n${seatLines}\n\n` +
      '*Pilih mode cepat melawan Bot AI, atau ajak teman klik **Gabung Meja** lalu Host tekan **Mulai Multiplayer**!*'
    )
    .addFields({
      name: '📜 Aturan Pro Aktif',
      value:
        '• **108 Kartu Resmi:** Angka 0–9, Skip, Reverse, Draw +2, Wild, Wild +4\n' +
        '• **Stacking:** Counter `+2` dengan `+2/+4`, dan `+4` dengan `+4`!\n' +
        '• **UNO! & Tangkap:** Lupa tekan `UNO!` saat sisa 1 kartu? Lawan bisa tangkap (+2 kartu)!',
      inline: false,
    })
    .setFooter({ text: 'Hadiah pemenang: +150 koin (1v1) • +250 koin (3-4 pemain)' })
    .setTimestamp();

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`game_uno_solo1|${game.id}`)
      .setLabel('Solo vs 1 Bot')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🤖'),
    new ButtonBuilder()
      .setCustomId(`game_uno_solo3|${game.id}`)
      .setLabel('Meja 4 Pemain (vs 3 Bot)')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🔥'),
    new ButtonBuilder()
      .setCustomId(`game_uno_join|${game.id}`)
      .setLabel(`Gabung (${game.players.length}/4)`)
      .setStyle(ButtonStyle.Success)
      .setEmoji('👥')
      .setDisabled(game.players.length >= 4)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`game_uno_start|${game.id}`)
      .setLabel('Mulai Match Multiplayer')
      .setStyle(ButtonStyle.Success)
      .setEmoji('▶️')
      .setDisabled(game.players.length < 2),
    new ButtonBuilder()
      .setCustomId('game_hub_back')
      .setLabel('Kembali ke Arcade')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🕹️')
  );

  return { embeds: [embed], components: [row1, row2], files: [], attachments: [] };
}

function buildCardSelectRow(game, player) {
  const playableOptions = player.hand.slice(0, 25).map((card, i) => {
    const ok = canPlayCard(game, card);
    const meta = COLOR_META[card.color] || COLOR_META.wild;
    return new StringSelectMenuOptionBuilder()
      .setLabel(`#${i + 1} ${formatCardLabel(card).replace(/^[^\s]+\s/, '')}`)
      .setValue(card.id)
      .setDescription(ok ? '✅ Bisa dimainkan sekarang' : '🔒 Tidak cocok dengan meja')
      .setEmoji(meta.emoji);
  });

  if (playableOptions.length === 0) return null;

  const menu = new StringSelectMenuBuilder()
    .setCustomId(`game_uno_play|${game.id}`)
    .setPlaceholder(
      game.pendingDraw > 0
        ? `💥 Counter Stack +${game.pendingDraw} atau klik Ambil Kartu...`
        : '🃏 Pilih kartu dari tangan Anda untuk dimainkan...'
    )
    .addOptions(playableOptions);

  return new ActionRowBuilder().addComponents(menu);
}

function buildWildColorRow(game) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`game_uno_color|${game.id}|red`).setLabel('Merah').setEmoji('🔴').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`game_uno_color|${game.id}|yellow`).setLabel('Kuning').setEmoji('🟡').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`game_uno_color|${game.id}|green`).setLabel('Hijau').setEmoji('🟢').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`game_uno_color|${game.id}|blue`).setLabel('Biru').setEmoji('🔵').setStyle(ButtonStyle.Primary)
  );
}

function buildUnoTablePayload(game) {
  const activeCol = COLOR_META[game.currentColor] || COLOR_META.red;
  const curr = game.players[game.currentIndex];
  const recentLogs = game.logs.slice(-3).join('\n') || 'Match baru dimulai!';
  const catchable = getCatchablePlayer(game);

  let title = '🃏 Silhouette UNO Arena';
  let color = activeCol.hex;
  let statusLine = `🎯 Giliran: **${curr.isBot ? curr.username : `<@${curr.id}>`}** • Warna Aktif: **${activeCol.emoji} ${activeCol.name}**`;

  if (game.status === 'finished') {
    const winner = game.players.find((p) => p.id === game.winnerId);
    title = '🏆 UNO Match Selesai!';
    color = '#22C55E';
    statusLine = winner.isBot
      ? `🤖 **${winner.username}** memenangkan ronde ini! Coba balas dendam di ronde berikutnya.`
      : `🎉 Selamat <@${winner.id}>! Anda memenangkan match dan meraih **+${formatCoins(game.rewardCoins)}**!`;
  } else if (game.pendingWild) {
    statusLine = `🌈 <@${game.pendingWild.userId}> baru saja memainkan **Wild**! Silakan pilih warna selanjutnya di tombol bawah.`;
  } else if (game.pendingDraw > 0) {
    statusLine = `💥 **STACK +${game.pendingDraw} AKTIF!** Giliran **${curr.isBot ? curr.username : `<@${curr.id}>`}** — counter dengan \`+2/+4\` atau ambil kartu!`;
  }

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(`${statusLine}\n\n**📜 Aktivitas Terakhir:**\n${recentLogs}`)
    .setImage('attachment://uno-table.png')
    .setFooter({
      text: `Dek tersisa: ${game.deck.length} kartu • Arah: ${game.direction === 1 ? 'Searah ↻' : 'Berlawanan ↺'}`,
    });

  const file = renderUnoTable(game, canPlayCard);
  const components = [];

  if (game.status === 'finished') {
    components.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`game_uno_rematch|${game.id}`)
          .setLabel('Main Lagi')
          .setStyle(ButtonStyle.Success)
          .setEmoji('🔄'),
        new ButtonBuilder()
          .setCustomId('game_hub_back')
          .setLabel('Kembali ke Arcade')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('🕹️')
      )
    );
    return { embeds: [embed], components, files: [file], attachments: [] };
  }

  // Solo mode: direct 1-click controls right on the main board
  if (!game.isMultiplayer) {
    const human = game.players.find((p) => !p.isBot);
    if (game.pendingWild && game.pendingWild.userId === human.id) {
      components.push(buildWildColorRow(game));
    } else {
      const selectRow = buildCardSelectRow(game, human);
      if (selectRow) components.push(selectRow);
    }

    const drawLabel = game.pendingDraw > 0
      ? `Ambil +${game.pendingDraw} Kartu`
      : game.drawnPlayable
        ? 'Lewati Giliran'
        : 'Ambil 1 Kartu';

    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`game_uno_draw|${game.id}`)
        .setLabel(drawLabel)
        .setStyle(game.pendingDraw > 0 ? ButtonStyle.Danger : ButtonStyle.Primary)
        .setEmoji(game.drawnPlayable ? '⏭️' : '📥')
        .setDisabled(Boolean(game.pendingWild)),
      new ButtonBuilder()
        .setCustomId(`game_uno_uno|${game.id}`)
        .setLabel('UNO!')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🔥')
        .setDisabled(human.hand.length > 2 || human.saidUno)
    );

    if (catchable && catchable.id !== human.id) {
      actionRow.addComponents(
        new ButtonBuilder()
          .setCustomId(`game_uno_catch|${game.id}`)
          .setLabel(`Tangkap ${catchable.username}!`)
          .setStyle(ButtonStyle.Danger)
          .setEmoji('🚨')
      );
    }

    actionRow.addComponents(
      new ButtonBuilder()
        .setCustomId(`game_uno_leave|${game.id}`)
        .setLabel('Menyerah')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🏳️')
    );

    components.push(actionRow);
    return { embeds: [embed], components, files: [file], attachments: [] };
  }

  // Multiplayer PvP mode: secret ephemeral hand button + table controls
  const mpRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`game_uno_hand|${game.id}`)
      .setLabel('Lihat & Mainkan Kartuku')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🃏'),
    new ButtonBuilder()
      .setCustomId(`game_uno_draw|${game.id}`)
      .setLabel(game.pendingDraw > 0 ? `Ambil +${game.pendingDraw}` : game.drawnPlayable ? 'Lewati' : 'Ambil Kartu')
      .setStyle(game.pendingDraw > 0 ? ButtonStyle.Danger : ButtonStyle.Secondary)
      .setEmoji(game.drawnPlayable ? '⏭️' : '📥'),
    new ButtonBuilder()
      .setCustomId(`game_uno_uno|${game.id}`)
      .setLabel('UNO!')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🔥')
  );

  if (catchable) {
    mpRow.addComponents(
      new ButtonBuilder()
        .setCustomId(`game_uno_catch|${game.id}`)
        .setLabel('Tangkap UNO!')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🚨')
    );
  }

  mpRow.addComponents(
    new ButtonBuilder()
      .setCustomId(`game_uno_leave|${game.id}`)
      .setLabel('Keluar')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🚪')
  );

  components.push(mpRow);
  return { embeds: [embed], components, files: [file], attachments: [] };
}

function buildUnoHandPayload(game, player) {
  const isTurn = game.players[game.currentIndex]?.id === player.id;
  const activeCol = COLOR_META[game.currentColor] || COLOR_META.red;

  const embed = new EmbedBuilder()
    .setColor(isTurn ? '#22C55E' : '#475569')
    .setTitle(`🃏 Kartu Rahasia — ${player.username}`)
    .setDescription(
      isTurn
        ? game.pendingWild?.userId === player.id
          ? '🌈 **Pilih warna Wild di tombol bawah!**'
          : `✅ **Sekarang giliran Anda!** Pilih kartu berbingkai hijau di dropdown bawah.\nWarna aktif meja: **${activeCol.emoji} ${activeCol.name}**`
        : `⏳ Menunggu giliran **${game.players[game.currentIndex]?.username}**... (Kartu Anda aman & hanya terlihat oleh Anda)`
    )
    .setImage('attachment://uno-hand.png');

  const file = renderUnoHand(player, game, isTurn ? canPlayCard : null);
  const components = [];

  if (isTurn && game.status === 'playing') {
    if (game.pendingWild?.userId === player.id) {
      components.push(buildWildColorRow(game));
    } else {
      const selectRow = buildCardSelectRow(game, player);
      if (selectRow) components.push(selectRow);
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`game_uno_draw|${game.id}`)
        .setLabel(game.pendingDraw > 0 ? `Ambil +${game.pendingDraw}` : game.drawnPlayable ? 'Lewati Giliran' : 'Ambil 1 Kartu')
        .setStyle(game.pendingDraw > 0 ? ButtonStyle.Danger : ButtonStyle.Primary)
        .setEmoji(game.drawnPlayable ? '⏭️' : '📥')
        .setDisabled(Boolean(game.pendingWild)),
      new ButtonBuilder()
        .setCustomId(`game_uno_uno|${game.id}`)
        .setLabel('Teriak UNO!')
        .setStyle(ButtonStyle.Success)
        .setEmoji('🔥')
        .setDisabled(player.hand.length > 2 || player.saidUno)
    );
    components.push(row);
  }

  return { embeds: [embed], components, files: [file], attachments: [] };
}

module.exports = {
  createOfficialDeck,
  createUnoLobby,
  getUnoGame,
  deleteUnoGame,
  joinUnoLobby,
  startUnoMatch,
  canPlayCard,
  playCard,
  chooseWildColor,
  drawCardAction,
  callUno,
  catchUno,
  runBotTurns,
  buildUnoLobbyPayload,
  buildUnoTablePayload,
  buildUnoHandPayload,
};
