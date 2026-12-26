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
const { renderBuckshotTable } = require('./buckshotRenderer.js');

const ITEMS = {
  magnifier: { name: 'Kaca Pembesar', emoji: '🔍', desc: 'Intip peluru aktif di chamber (LIVE / BLANK)' },
  beer: { name: 'Bir', emoji: '🍺', desc: 'Keluarkan peluru aktif dari shotgun dengan aman' },
  cigarettes: { name: 'Rokok', emoji: '🚬', desc: 'Pulihkan +1 Charge (HP) Anda' },
  saw: { name: 'Gergaji Tangan', emoji: '🪚', desc: 'Potong laras shotgun: tembakan berikutnya 2x Damage!' },
  handcuffs: { name: 'Borgol', emoji: '🔗', desc: 'Borgol 1 lawan agar giliran berikutnya dilewati' },
  inverter: { name: 'Inverter', emoji: '🔄', desc: 'Balik jenis peluru aktif (LIVE <-> BLANK)' },
  phone: { name: 'Burner Phone', emoji: '📱', desc: 'Dengar bocoran posisi salah satu peluru di dalam shotgun' },
};

const ITEM_KEYS = Object.keys(ITEMS);
const AI_NAMES = ['DEALER', 'REAPER', 'VULTURE'];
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

function pushLog(game, entry) {
  game.logs.push(entry);
  if (game.logs.length > 6) game.logs.shift();
}

function getAlivePlayers(game) {
  return game.players.filter((p) => p.hp > 0);
}

function loadNextChamber(game, isFirst = false) {
  game.loadoutCount += 1;
  const total = crypto.randomInt(3, 9); // 3..8 shells
  const minLive = Math.max(1, Math.floor(total / 3));
  const maxLive = Math.min(total - 1, Math.ceil((total * 2) / 3));
  const liveCount = crypto.randomInt(minLive, maxLive + 1);
  const blankCount = total - liveCount;

  const shells = [];
  for (let i = 0; i < liveCount; i++) shells.push('live');
  for (let i = 0; i < blankCount; i++) shells.push('blank');
  game.shells = shuffle(shells);
  game.spentShells = [];
  game.sawedOff = false;
  game.botKnownShell = null;

  // Give +2 random items to each alive player (max 6)
  for (const p of getAlivePlayers(game)) {
    for (let i = 0; i < 2; i++) {
      if (p.items.length < 6) {
        p.items.push(ITEM_KEYS[crypto.randomInt(0, ITEM_KEYS.length)]);
      }
    }
  }

  game.lastBanner = `LOAD #${game.loadoutCount}: ${liveCount} LIVE / ${blankCount} BLANK DIMUAT`;
  if (!isFirst) {
    game.lastShotType = null;
  }
  pushLog(game, `🔫 **Reload #${game.loadoutCount}:** **${liveCount} LIVE 🔴** & **${blankCount} BLANK 🔵** dimasukkan. Semua pemain hidup dapat **+2 Item**!`);
}

function createBuckshotLobby(guildId, hostUser) {
  const id = crypto.randomBytes(4).toString('hex');
  const game = {
    id,
    guildId,
    hostId: hostUser.id,
    status: 'lobby',
    players: [
      {
        id: hostUser.id,
        username: hostUser.displayName || hostUser.username,
        isBot: false,
        hp: 4,
        maxHp: 4,
        items: [],
        cuffed: false,
      },
    ],
    shells: [],
    spentShells: [],
    loadoutCount: 0,
    currentIndex: 0,
    sawedOff: false,
    pendingCuffUserId: null,
    botKnownShell: null,
    lastShotType: null,
    lastBanner: '',
    winnerId: null,
    rewardCoins: 0,
    logs: [],
    updatedAt: Date.now(),
  };
  ACTIVE_GAMES.set(id, game);
  return game;
}

function getBuckshotGame(id) {
  return ACTIVE_GAMES.get(id) || null;
}

function deleteBuckshotGame(id) {
  ACTIVE_GAMES.delete(id);
}

function joinBuckshotLobby(game, user) {
  if (game.status !== 'lobby') return { ok: false, reason: 'Match sudah dimulai.' };
  if (game.players.some((p) => p.id === user.id)) return { ok: false, reason: 'Anda sudah duduk di meja ini.' };
  if (game.players.length >= 4) return { ok: false, reason: 'Meja sudah penuh (maksimal 4 pemain).' };

  game.players.push({
    id: user.id,
    username: user.displayName || user.username,
    isBot: false,
    hp: 4,
    maxHp: 4,
    items: [],
    cuffed: false,
  });
  game.updatedAt = Date.now();
  return { ok: true };
}

function startBuckshotMatch(game, mode = 'multi') {
  if (game.status !== 'lobby') return { ok: false, reason: 'Match sudah berjalan.' };

  if (mode === 'solo1') {
    game.players = [game.players[0]];
    game.players.push({ id: `ai_1_${game.id}`, username: AI_NAMES[0], isBot: true, hp: 4, maxHp: 4, items: [], cuffed: false });
  } else if (mode === 'solo3') {
    game.players = [game.players[0]];
    for (let i = 0; i < 3; i++) {
      game.players.push({ id: `ai_${i + 1}_${game.id}`, username: AI_NAMES[i], isBot: true, hp: 4, maxHp: 4, items: [], cuffed: false });
    }
  } else if (game.players.length < 2) {
    game.players.push({ id: `ai_1_${game.id}`, username: AI_NAMES[0], isBot: true, hp: 4, maxHp: 4, items: [], cuffed: false });
  }

  for (const p of game.players) {
    p.hp = 4;
    p.maxHp = 4;
    p.items = [];
    p.cuffed = false;
  }

  game.status = 'playing';
  game.currentIndex = 0;
  game.loadoutCount = 0;
  game.logs = [];
  game.pendingCuffUserId = null;
  game.lastShotType = null;
  loadNextChamber(game, true);
  game.updatedAt = Date.now();
  return { ok: true };
}

function finalizeWinner(game, winner) {
  game.status = 'finished';
  game.winnerId = winner.id;
  game.sawedOff = false;
  game.pendingCuffUserId = null;
  game.rewardCoins = game.players.length >= 3 ? 350 : 200;
  game.lastBanner = `${winner.username.toUpperCase()} BERTAHAN HIDUP!`;

  if (!winner.isBot) {
    recordWin(game.guildId, winner.id, 'buckshot', game.rewardCoins);
  }
  for (const p of game.players) {
    if (!p.isBot && p.id !== winner.id) {
      recordLoss(game.guildId, p.id, 'buckshot', 0);
    }
  }

  pushLog(game, `🏆 **${winner.username}** adalah penyintas terakhir dan MENANG!`);
  game.updatedAt = Date.now();
}

function advanceTurn(game) {
  const alive = getAlivePlayers(game);
  if (alive.length <= 1) {
    if (alive[0]) finalizeWinner(game, alive[0]);
    return;
  }

  const n = game.players.length;
  for (let step = 1; step <= n * 2; step++) {
    const idx = (game.currentIndex + step) % n;
    const candidate = game.players[idx];
    if (candidate.hp <= 0) continue;

    if (candidate.cuffed) {
      candidate.cuffed = false;
      pushLog(game, `🔗 **${candidate.username}** terborgol — gilirannya dilewati!`);
      continue;
    }

    game.currentIndex = idx;
    return;
  }
}

function shootTarget(game, shooterId, targetId) {
  if (game.status !== 'playing') return { ok: false, reason: 'Match sudah berakhir.' };
  const shooter = game.players[game.currentIndex];
  if (!shooter || shooter.id !== shooterId) return { ok: false, reason: 'Bukan giliran Anda saat ini!' };
  if (game.pendingCuffUserId) return { ok: false, reason: 'Pilih target borgol terlebih dahulu!' };

  const target = game.players.find((p) => p.id === targetId && p.hp > 0);
  if (!target) return { ok: false, reason: 'Target tidak valid atau sudah tereliminasi.' };

  if (game.shells.length === 0) {
    loadNextChamber(game);
  }

  const shell = game.shells.shift();
  game.spentShells.push(shell);
  game.botKnownShell = null;

  const dmg = game.sawedOff ? 2 : 1;
  game.sawedOff = false;
  const isSelf = shooter.id === target.id;
  game.lastShotType = shell;

  if (shell === 'live') {
    target.hp = Math.max(0, target.hp - dmg);
    const elimTag = target.hp === 0 ? ' 💀 TERELIMINASI!' : '';
    if (isSelf) {
      game.lastBanner = `BOOM! ${shooter.username} KENA -${dmg} HP`;
      pushLog(game, `💥 **BOOM!** **${shooter.username}** menembak dirinya sendiri dengan **LIVE 🔴** (-${dmg} HP)!${elimTag}`);
    } else {
      game.lastBanner = `BOOM! ${target.username} KENA -${dmg} HP`;
      pushLog(game, `💥 **BOOM!** **${shooter.username}** menembak **${target.username}** dengan **LIVE 🔴** (-${dmg} HP)!${elimTag}`);
    }

    const alive = getAlivePlayers(game);
    if (alive.length <= 1) {
      if (alive[0]) finalizeWinner(game, alive[0]);
      return { ok: true, shell, dmg };
    }

    advanceTurn(game);
  } else {
    if (isSelf) {
      game.lastBanner = `CLICK... BLANK! ${shooter.username} EXTRA TURN`;
      pushLog(game, `🔵 **CLICK... BLANK!** **${shooter.username}** menembak diri sendiri dan selamat — **DAPAT EXTRA TURN!**`);
    } else {
      game.lastBanner = `CLICK... BLANK KE ${target.username}`;
      pushLog(game, `🔵 **CLICK... BLANK!** Tembakan **${shooter.username}** ke **${target.username}** kosong.`);
      advanceTurn(game);
    }
  }

  if (game.status === 'playing' && game.shells.length === 0) {
    loadNextChamber(game);
  }

  game.updatedAt = Date.now();
  return { ok: true, shell, dmg };
}

function useItem(game, userId, itemKey) {
  if (game.status !== 'playing') return { ok: false, reason: 'Match sudah berakhir.' };
  const player = game.players[game.currentIndex];
  if (!player || player.id !== userId) return { ok: false, reason: 'Bukan giliran Anda!' };
  if (game.pendingCuffUserId) return { ok: false, reason: 'Pilih target borgol terlebih dahulu!' };

  const idx = player.items.indexOf(itemKey);
  if (idx === -1) return { ok: false, reason: 'Item tersebut tidak ada di inventaris Anda.' };

  if (itemKey === 'cigarettes') {
    if (player.hp >= player.maxHp) return { ok: false, reason: 'Charge (HP) Anda sudah penuh!' };
    player.items.splice(idx, 1);
    player.hp = Math.min(player.maxHp, player.hp + 1);
    game.lastBanner = `${player.username} MEROKOK (+1 CHARGE)`;
    pushLog(game, `🚬 **${player.username}** menggunakan **Rokok** → pulih **+1 Charge** (${player.hp}/${player.maxHp}).`);
    game.updatedAt = Date.now();
    return { ok: true };
  }

  if (itemKey === 'saw') {
    if (game.sawedOff) return { ok: false, reason: 'Laras shotgun sudah dipotong (2x DMG aktif)!' };
    player.items.splice(idx, 1);
    game.sawedOff = true;
    game.lastBanner = `${player.username} MEMOTONG LARAS (2X DMG!)`;
    pushLog(game, `🪚 **${player.username}** memotong laras shotgun dengan **Gergaji** → tembakan berikutnya **2x DAMAGE!**`);
    game.updatedAt = Date.now();
    return { ok: true };
  }

  if (itemKey === 'beer') {
    player.items.splice(idx, 1);
    const ejected = game.shells.shift();
    game.spentShells.push(ejected);
    game.botKnownShell = null;
    const tag = ejected === 'live' ? 'LIVE 🔴' : 'BLANK 🔵';
    game.lastShotType = ejected;
    game.lastBanner = `BIR: PELURU ${ejected.toUpperCase()} DIKELUARKAN`;
    pushLog(game, `🍺 **${player.username}** menenggak **Bir** & mengeluarkan peluru **${tag}** dari shotgun!`);
    if (game.shells.length === 0) {
      loadNextChamber(game);
    }
    game.updatedAt = Date.now();
    return { ok: true };
  }

  if (itemKey === 'inverter') {
    player.items.splice(idx, 1);
    if (game.shells.length > 0) {
      game.shells[0] = game.shells[0] === 'live' ? 'blank' : 'live';
      if (game.botKnownShell) {
        game.botKnownShell = game.botKnownShell === 'live' ? 'blank' : 'live';
      }
    }
    game.lastBanner = `${player.username} MEMBALIK PELURU (INVERTER)`;
    pushLog(game, `🔄 **${player.username}** mengaktifkan **Inverter** → polaritas peluru aktif dibalik!`);
    game.updatedAt = Date.now();
    return { ok: true };
  }

  if (itemKey === 'magnifier') {
    player.items.splice(idx, 1);
    const current = game.shells[0];
    if (player.isBot) game.botKnownShell = current;
    game.lastBanner = `${player.username} MENGINTIP CHAMBER`;
    pushLog(game, `🔍 **${player.username}** menggunakan **Kaca Pembesar** untuk mengintip peluru di chamber...`);
    game.updatedAt = Date.now();
    return {
      ok: true,
      secretMessage: `🔍 **Hasil Kaca Pembesar:** Peluru yang ada di chamber sekarang adalah **${current === 'live' ? 'LIVE 🔴 (Berisi Peluru Tajam!)' : 'BLANK 🔵 (Kosong / Aman!)'}**`,
    };
  }

  if (itemKey === 'phone') {
    player.items.splice(idx, 1);
    const pos = crypto.randomInt(0, game.shells.length);
    const shell = game.shells[pos];
    game.lastBanner = `${player.username} MENELEPON BURNER PHONE`;
    pushLog(game, `📱 **${player.username}** mengangkat **Burner Phone** dan mendengarkan suara misterius...`);
    game.updatedAt = Date.now();
    return {
      ok: true,
      secretMessage: `📱 **Suara Burner Phone:** *"Peluru ke-${pos + 1} di dalam shotgun adalah **${shell === 'live' ? 'LIVE 🔴' : 'BLANK 🔵'}**..."*`,
    };
  }

  if (itemKey === 'handcuffs') {
    const targets = getAlivePlayers(game).filter((p) => p.id !== player.id && !p.cuffed);
    if (targets.length === 0) return { ok: false, reason: 'Semua lawan sudah dalam keadaan terborgol!' };

    player.items.splice(idx, 1);
    if (targets.length === 1 || player.isBot) {
      const victim = targets[0];
      victim.cuffed = true;
      game.lastBanner = `${victim.username} DIBORGOL (SKIP TURN)`;
      pushLog(game, `🔗 **${player.username}** memborgol **${victim.username}** → giliran berikutnya dilewati!`);
      game.updatedAt = Date.now();
      return { ok: true };
    }

    game.pendingCuffUserId = player.id;
    game.updatedAt = Date.now();
    return { ok: true, needsCuffTarget: true };
  }

  return { ok: false, reason: 'Item tidak dikenal.' };
}

function applyHandcuffTarget(game, userId, targetId) {
  if (game.pendingCuffUserId !== userId) return { ok: false, reason: 'Tidak ada aksi borgol yang menunggu.' };
  const target = game.players.find((p) => p.id === targetId && p.hp > 0 && !p.cuffed);
  if (!target) return { ok: false, reason: 'Target borgol tidak valid.' };

  const player = game.players[game.currentIndex];
  target.cuffed = true;
  game.pendingCuffUserId = null;
  game.lastBanner = `${target.username} DIBORGOL (SKIP TURN)`;
  pushLog(game, `🔗 **${player.username}** memborgol **${target.username}** → giliran berikutnya dilewati!`);
  game.updatedAt = Date.now();
  return { ok: true };
}

function runBotTurns(game) {
  let guard = 0;
  while (game.status === 'playing' && guard < 15) {
    const bot = game.players[game.currentIndex];
    if (!bot || !bot.isBot || bot.hp <= 0) break;
    guard += 1;

    // 1. Heal if injured
    if (bot.hp < bot.maxHp && bot.items.includes('cigarettes')) {
      useItem(game, bot.id, 'cigarettes');
    }

    // 2. Peek chamber if holding magnifier and don't know shell
    if (!game.botKnownShell && bot.items.includes('magnifier') && game.shells.length > 1) {
      useItem(game, bot.id, 'magnifier');
    }

    const liveLeft = game.shells.filter((s) => s === 'live').length;
    const blankLeft = game.shells.filter((s) => s === 'blank').length;
    let known = game.botKnownShell;
    if (!known) {
      if (liveLeft === 0) known = 'blank';
      else if (blankLeft === 0) known = 'live';
    }

    // 3. Handcuff strongest opponent if holding cuffs
    const enemies = getAlivePlayers(game).filter((p) => p.id !== bot.id);
    if (enemies.length === 0) break;
    enemies.sort((a, b) => b.hp - a.hp);
    const primaryTarget = enemies[0];

    if (bot.items.includes('handcuffs') && enemies.some((e) => !e.cuffed) && crypto.randomInt(0, 100) < 65) {
      useItem(game, bot.id, 'handcuffs');
    }

    // 4. If known BLANK -> use Inverter (to make it LIVE & shoot enemy!) or shoot self for extra turn
    if (known === 'blank') {
      if (bot.items.includes('inverter') && crypto.randomInt(0, 100) < 60) {
        useItem(game, bot.id, 'inverter');
        known = 'live';
      } else {
        shootTarget(game, bot.id, bot.id);
        continue;
      }
    }

    // 5. If known LIVE -> use Saw if available, then shoot strongest enemy!
    if (known === 'live') {
      if (!game.sawedOff && bot.items.includes('saw')) {
        useItem(game, bot.id, 'saw');
      }
      shootTarget(game, bot.id, primaryTarget.id);
      continue;
    }

    // 6. Uncertain odds: consider Beer if 50/50, else play probability
    const liveProb = liveLeft / Math.max(1, game.shells.length);
    if (bot.items.includes('beer') && liveProb >= 0.4 && liveProb <= 0.6 && game.shells.length > 2) {
      useItem(game, bot.id, 'beer');
      continue;
    }

    if (liveProb >= 0.5) {
      if (!game.sawedOff && bot.items.includes('saw') && liveProb >= 0.65) {
        useItem(game, bot.id, 'saw');
      }
      shootTarget(game, bot.id, primaryTarget.id);
    } else {
      shootTarget(game, bot.id, bot.id);
    }
  }
}

function buildBuckshotLobbyPayload(game) {
  const seatLines = game.players
    .map((p, i) => `**${i + 1}.** <@${p.id}> ${i === 0 ? '*(Host)*' : ''}`)
    .join('\n');

  const embed = new EmbedBuilder()
    .setColor('#22C55E')
    .setTitle('🔫 Buckshot Roulette — Ruang Bawah Tanah (2–4 Pemain)')
    .setDescription(
      'Tanda tangani surat pernyataan & hadapi **Shotgun 12-Gauge** dengan peluru **LIVE 🔴** & **BLANK 🔵** acak!\n\n' +
      `**👥 Pemain di Meja (${game.players.length}/4):**\n${seatLines}\n\n` +
      '*Main solo melawan **Dealer AI**, meja chaos **4 Pemain vs 3 AI**, atau ajak teman klik **Gabung Meja**!*'
    )
    .addFields({
      name: '🎒 7 Item Asli Steam Aktif',
      value:
        '🔍 **Kaca Pembesar** (Intip peluru) • 🍺 **Bir** (Buang peluru) • 🚬 **Rokok** (+1 HP)\n' +
        '🪚 **Gergaji** (2x Damage) • 🔗 **Borgol** (Skip lawan) • 🔄 **Inverter** (Balik peluru) • 📱 **Burner Phone** (Bocoran)',
      inline: false,
    })
    .setFooter({ text: 'Tembak diri sendiri & dapat BLANK = Extra Turn! • Hadiah: +200 / +350 Koin' })
    .setTimestamp();

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`game_bs_solo1|${game.id}`)
      .setLabel('Solo vs Dealer AI')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🤖'),
    new ButtonBuilder()
      .setCustomId(`game_bs_solo3|${game.id}`)
      .setLabel('Meja 4 Pemain (vs 3 AI)')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('💀'),
    new ButtonBuilder()
      .setCustomId(`game_bs_join|${game.id}`)
      .setLabel(`Gabung (${game.players.length}/4)`)
      .setStyle(ButtonStyle.Success)
      .setEmoji('👥')
      .setDisabled(game.players.length >= 4)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`game_bs_start|${game.id}`)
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

function buildBuckshotTablePayload(game) {
  const curr = game.players[game.currentIndex];
  const recentLogs = game.logs.slice(-4).join('\n') || 'Shotgun sudah diisi. Giliran pertama dimulai!';
  const liveLeft = game.shells.filter((s) => s === 'live').length;
  const blankLeft = game.shells.filter((s) => s === 'blank').length;

  let title = '🔫 Buckshot Roulette // 12-Gauge';
  let color = game.lastShotType === 'live' ? '#DC2626' : game.lastShotType === 'blank' ? '#3B82F6' : '#22C55E';
  let statusLine = `🎯 Memegang Shotgun: **${curr.isBot ? curr.username : `<@${curr.id}>`}** • Chamber: **${liveLeft} LIVE 🔴 / ${blankLeft} BLANK 🔵**`;

  if (game.status === 'finished') {
    const winner = game.players.find((p) => p.id === game.winnerId);
    title = '🏆 Buckshot Roulette — Penyintas Terakhir!';
    color = '#22C55E';
    statusLine = winner.isBot
      ? `💀 **${winner.username}** bertahan hidup sebagai pemenang! Berani coba lagi?`
      : `🎉 Selamat <@${winner.id}>! Anda keluar hidup-hidup dan membawa pulang **+${formatCoins(game.rewardCoins)}**!`;
  } else if (game.pendingCuffUserId) {
    statusLine = `🔗 <@${game.pendingCuffUserId}> menggunakan **Borgol**! Pilih pemain yang ingin diborgol di tombol bawah.`;
  }

  const embed = new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(`${statusLine}\n\n**📜 Log Meja:**\n${recentLogs}`)
    .setImage('attachment://buckshot-table.png')
    .setFooter({
      text: `Loadout #${game.loadoutCount} • Tembak diri sendiri & BLANK = Extra Turn!`,
    });

  const file = renderBuckshotTable(game);
  const components = [];

  if (game.status === 'finished') {
    components.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`game_bs_rematch|${game.id}`)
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

  // Selecting handcuff target
  if (game.pendingCuffUserId) {
    const targets = getAlivePlayers(game).filter((p) => p.id !== game.pendingCuffUserId && !p.cuffed);
    const cuffRow = new ActionRowBuilder().addComponents(
      targets.map((t) =>
        new ButtonBuilder()
          .setCustomId(`game_bs_cuff|${game.id}|${t.id}`)
          .setLabel(`Borgol ${t.username.slice(0, 14)}`)
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🔗')
      )
    );
    components.push(cuffRow);
    return { embeds: [embed], components, files: [file], attachments: [] };
  }

  // Row 1: Shooting buttons (Self + up to 3 alive opponents)
  const opponents = getAlivePlayers(game).filter((p) => p.id !== curr.id);
  const shootRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`game_bs_shoot|${game.id}|${curr.id}`)
      .setLabel('Tembak Diri Sendiri')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔫'),
    ...opponents.map((opp) =>
      new ButtonBuilder()
        .setCustomId(`game_bs_shoot|${game.id}|${opp.id}`)
        .setLabel(`Tembak ${opp.username.slice(0, 14)}`)
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🎯')
    )
  );
  components.push(shootRow);

  // Row 2: Item Select Menu (if current human player has items)
  if (!curr.isBot && curr.items.length > 0) {
    const counts = {};
    for (const k of curr.items) counts[k] = (counts[k] || 0) + 1;
    const options = Object.entries(counts).map(([key, qty]) => {
      const meta = ITEMS[key];
      return new StringSelectMenuOptionBuilder()
        .setLabel(`${meta.name}${qty > 1 ? ` (x${qty})` : ''}`)
        .setValue(key)
        .setDescription(meta.desc)
        .setEmoji(meta.emoji);
    });

    const itemMenu = new StringSelectMenuBuilder()
      .setCustomId(`game_bs_item|${game.id}`)
      .setPlaceholder(`🎒 Gunakan Item (${curr.items.length} item tersedia)...`)
      .addOptions(options);
    components.push(new ActionRowBuilder().addComponents(itemMenu));
  }

  // Row 3: Utility buttons
  components.push(
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`game_bs_guide|${game.id}`)
        .setLabel('Panduan Item')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('📖'),
      new ButtonBuilder()
        .setCustomId(`game_bs_leave|${game.id}`)
        .setLabel('Menyerah')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🏳️')
    )
  );

  return { embeds: [embed], components, files: [file], attachments: [] };
}

module.exports = {
  ITEMS,
  createBuckshotLobby,
  getBuckshotGame,
  deleteBuckshotGame,
  joinBuckshotLobby,
  startBuckshotMatch,
  shootTarget,
  useItem,
  applyHandcuffTarget,
  runBotTurns,
  buildBuckshotLobbyPayload,
  buildBuckshotTablePayload,
};
