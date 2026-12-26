const { AttachmentBuilder } = require('discord.js');
const { PixelCanvas, parseHex } = require('./pixelCanvas.js');

const BG_BUNKER = '#090C0A';
const TABLE_STEEL = '#111714';
const TABLE_BORDER = '#24332A';
const MONITOR_BG = '#0D1410';
const CRT_GREEN = '#4ADE80';
const CRT_DIM = '#166534';
const LIVE_RED = '#DC2626';
const BLANK_BLUE = '#3B82F6';
const BRASS_GOLD = '#D97706';
const AMBER = '#F59E0B';
const TEXT_LIGHT = '#E2E8F0';
const TEXT_MUTED = '#64748B';

const ITEM_SHORT = {
  magnifier: { tag: 'MAG', color: '#38BDF8' },
  beer: { tag: 'BER', color: '#F59E0B' },
  cigarettes: { tag: 'CIG', color: '#22C55E' },
  saw: { tag: 'SAW', color: '#EF4444' },
  handcuffs: { tag: 'CUF', color: '#A855F7' },
  inverter: { tag: 'INV', color: '#EC4899' },
  phone: { tag: 'PHN', color: '#14B8A6' },
};

function drawCentered(canvas, text, x, y, scale, hex) {
  canvas.drawText(text, x, y, scale, hex, 'center');
}

function truncateAscii(str, maxLen) {
  const clean = String(str || 'PLAYER')
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]/g, '')
    .trim();
  if (!clean) return 'PLAYER';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 2)}..` : clean;
}

function drawScanlines(canvas, x, y, w, h, alpha = 22) {
  const [r, g, b] = parseHex('#000000');
  for (let py = y; py < y + h; py += 3) {
    for (let px = x; px < x + w; px++) {
      canvas.blendPixel(px, py, r, g, b, alpha);
    }
  }
}

function drawShellIcon(canvas, x, y, type, dimmed = false) {
  // Upright 12-gauge shotgun shell (16x34)
  const bodyHex = type === 'live' ? LIVE_RED : type === 'blank' ? BLANK_BLUE : '#334155';
  const capHex = dimmed ? '#475569' : BRASS_GOLD;
  const alpha = dimmed ? 110 : 255;

  // Plastic hull
  canvas.fillRoundedRect(x, y, 16, 24, 3, bodyHex, alpha);
  // Highlight stripe on hull
  if (!dimmed) {
    canvas.fillRoundedRect(x + 3, y + 3, 3, 18, 1, '#FFFFFF', 75);
  }
  // Brass base + rim
  canvas.fillRoundedRect(x, y + 22, 16, 10, 2, capHex, alpha);
  canvas.fillRoundedRect(x - 1, y + 30, 18, 4, 1, capHex, alpha);

  if (type === 'unknown') {
    drawCentered(canvas, '?', x + 8, y + 8, 1, '#CBD5E1');
  }
}

function drawShotgun(canvas, cx, cy, isSawedOff, lastShotType) {
  // Centered 12-gauge pump shotgun silhouette (~320px wide)
  const sx = cx - 155;
  const sy = cy - 16;

  // Subtle shadow under gun
  canvas.fillRoundedRect(sx + 10, sy + 28, isSawedOff ? 225 : 295, 10, 5, '#030504', 140);

  // Wooden stock (left)
  canvas.fillRoundedRect(sx, sy + 12, 74, 24, 5, '#78350F');
  canvas.fillRoundedRect(sx + 4, sy + 14, 62, 7, 3, '#92400E');
  // Grip slope
  canvas.fillRoundedRect(sx + 66, sy + 10, 26, 20, 4, '#5C280B');

  // Steel receiver (middle)
  canvas.fillRoundedRect(sx + 88, sy + 4, 86, 26, 4, '#334155');
  canvas.strokeRoundedRect(sx + 88, sy + 4, 86, 26, 4, 1.5, '#64748B');
  // Ejection port
  canvas.fillRoundedRect(sx + 118, sy + 9, 32, 10, 2, '#0F172A');
  // Trigger guard
  canvas.strokeRoundedRect(sx + 94, sy + 28, 22, 12, 4, 2, '#475569');

  // Barrel & magazine tube
  const barrelLen = isSawedOff ? 78 : 146;
  canvas.fillRoundedRect(sx + 172, sy + 6, barrelLen, 10, 2, '#64748B');
  canvas.fillRoundedRect(sx + 172, sy + 8, barrelLen, 3, 1, '#94A3B8');
  canvas.fillRoundedRect(sx + 172, sy + 17, Math.min(barrelLen - 8, 120), 8, 2, '#475569');

  // Wooden pump forend
  canvas.fillRoundedRect(sx + 186, sy + 16, 46, 13, 3, '#78350F');
  for (let gx = sx + 192; gx <= sx + 224; gx += 6) {
    canvas.drawThickLine(gx, sy + 18, gx, sy + 27, 1.5, '#451A03');
  }

  // Sawed-off jagged red glow at muzzle
  const muzzleX = sx + 172 + barrelLen;
  if (isSawedOff) {
    canvas.fillCircle(muzzleX + 2, sy + 11, 10, LIVE_RED, 130);
    canvas.fillRoundedRect(muzzleX + 12, sy - 2, 74, 22, 5, LIVE_RED);
    drawCentered(canvas, '2X DMG!', muzzleX + 49, sy + 5, 1, '#FFFFFF');
  } else if (lastShotType === 'live') {
    canvas.fillCircle(muzzleX + 6, sy + 11, 16, '#F97316', 160);
    canvas.fillCircle(muzzleX + 4, sy + 11, 9, '#FEF08A', 220);
  } else if (lastShotType === 'blank') {
    canvas.strokeCircle(muzzleX + 10, sy + 11, 11, 2, BLANK_BLUE, 180);
  }
}

function drawPlayerMonitor(canvas, x, y, w, h, player, isCurrentTurn) {
  const isDead = player.hp <= 0;
  const borderCol = isDead
    ? '#450A0A'
    : isCurrentTurn
      ? AMBER
      : player.cuffed
        ? '#A855F7'
        : '#1E3A2A';

  canvas.fillRoundedRect(x, y, w, h, 8, isDead ? '#140B0B' : MONITOR_BG);
  canvas.strokeRoundedRect(x, y, w, h, 8, isCurrentTurn ? 2.5 : 1.5, borderCol);

  const name = truncateAscii(player.username, 11);
  canvas.drawText(name, x + 10, y + 9, 2, isDead ? '#7F1D1D' : isCurrentTurn ? AMBER : TEXT_LIGHT);

  // Status badge (top-right)
  if (isDead) {
    canvas.fillRoundedRect(x + w - 48, y + 8, 40, 14, 3, '#7F1D1D');
    drawCentered(canvas, 'DEAD', x + w - 28, y + 11, 1, '#FCA5A5');
  } else if (player.cuffed) {
    canvas.fillRoundedRect(x + w - 52, y + 8, 44, 14, 3, '#7E22CE');
    drawCentered(canvas, 'CUFF', x + w - 30, y + 11, 1, '#F3E8FF');
  } else if (isCurrentTurn) {
    canvas.fillRoundedRect(x + w - 50, y + 8, 42, 14, 3, AMBER);
    drawCentered(canvas, 'TURN', x + w - 29, y + 11, 1, '#0F172A');
  }

  // CRT Defibrillator Charge Bars (HP)
  const barY = y + 31;
  const barW = 24;
  const barH = 12;
  for (let i = 0; i < player.maxHp; i++) {
    const bx = x + 10 + i * (barW + 5);
    const active = i < player.hp;
    canvas.fillRoundedRect(bx, barY, barW, barH, 2, active ? CRT_GREEN : '#1A241E');
    if (active) {
      canvas.fillRoundedRect(bx + 2, barY + 2, barW - 4, 3, 1, '#BBF7D0', 140);
    }
  }
  canvas.drawText(`${player.hp}/${player.maxHp}`, x + 10 + player.maxHp * (barW + 5) + 4, barY + 2, 1, isDead ? '#991B1B' : CRT_GREEN);

  // Held items strip (bottom of monitor)
  const itemY = y + 50;
  if (isDead) {
    canvas.drawText('ELIMINATED', x + 10, itemY + 3, 1, '#7F1D1D');
  } else if (player.items.length === 0) {
    canvas.drawText('NO ITEMS', x + 10, itemY + 3, 1, TEXT_MUTED);
  } else {
    const shown = player.items.slice(0, 5);
    shown.forEach((key, idx) => {
      const meta = ITEM_SHORT[key] || { tag: 'ITM', color: '#94A3B8' };
      const ix = x + 10 + idx * 31;
      canvas.fillRoundedRect(ix, itemY, 27, 14, 3, '#18221D');
      canvas.strokeRoundedRect(ix, itemY, 27, 14, 3, 1, meta.color);
      drawCentered(canvas, meta.tag, ix + 13.5, itemY + 3, 1, meta.color);
    });
    if (player.items.length > 5) {
      canvas.drawText(`+${player.items.length - 5}`, x + 10 + 5 * 31, itemY + 3, 1, AMBER);
    }
  }
}

function renderBuckshotTable(game) {
  const width = 760;
  const height = 430;
  const canvas = new PixelCanvas(width, height, BG_BUNKER);

  // Outer industrial steel frame
  canvas.fillRoundedRect(14, 14, width - 28, height - 28, 14, TABLE_STEEL);
  canvas.strokeRoundedRect(14, 14, width - 28, height - 28, 14, 2, TABLE_BORDER);

  // Top CRT Header Bar
  canvas.fillRoundedRect(26, 24, width - 52, 34, 6, MONITOR_BG);
  canvas.strokeRoundedRect(26, 24, width - 52, 34, 6, 1, '#1E3A2A');
  canvas.drawText('BUCKSHOT ROULETTE // 12-GAUGE', 40, 34, 2, CRT_GREEN);
  canvas.drawText(`LOAD #${game.loadoutCount}`, width - 130, 34, 2, AMBER);

  // Player Monitors (2 to 4 seats across top)
  const seatCount = game.players.length;
  const gap = 10;
  const totalW = width - 52;
  const seatW = Math.floor((totalW - gap * (seatCount - 1)) / seatCount);
  const seatY = 68;
  const seatH = 72;

  game.players.forEach((p, idx) => {
    const sx = 26 + idx * (seatW + gap);
    drawPlayerMonitor(canvas, sx, seatY, seatW, seatH, p, idx === game.currentIndex && game.status === 'playing');
  });

  // Center Shotgun Table Surface
  const arenaY = 152;
  const arenaH = 190;
  canvas.fillRoundedRect(26, arenaY, width - 52, arenaH, 10, '#0C120F');
  canvas.strokeRoundedRect(26, arenaY, width - 52, arenaH, 10, 1.5, '#1D2E25');

  // Shotgun centerpiece
  drawShotgun(canvas, 275, arenaY + 58, game.sawedOff, game.lastShotType);

  // Right-side Live/Blank CRT Counter Panel
  const panelX = 505;
  const panelW = 215;
  const panelCx = panelX + panelW / 2;
  canvas.fillRoundedRect(panelX, arenaY + 14, panelW, 162, 8, MONITOR_BG);
  canvas.strokeRoundedRect(panelX, arenaY + 14, panelW, 162, 8, 1.5, '#1E3A2A');

  const liveLeft = game.shells.filter((s) => s === 'live').length;
  const blankLeft = game.shells.filter((s) => s === 'blank').length;

  if (game.status === 'finished') {
    const winner = game.players.find((p) => p.id === game.winnerId);
    canvas.fillRoundedRect(panelX + 14, arenaY + 26, panelW - 28, 32, 6, CRT_GREEN);
    drawCentered(canvas, 'SURVIVOR!', panelCx, arenaY + 35, 2, '#052E16');
    drawCentered(canvas, truncateAscii(winner?.username || 'PLAYER', 13), panelCx, arenaY + 76, 2, AMBER);
    drawCentered(canvas, 'MATCH SELESAI', panelCx, arenaY + 114, 1, TEXT_MUTED);
  } else {
    drawCentered(canvas, 'PELURU TERSISA', panelCx, arenaY + 26, 1, TEXT_MUTED);

    // Live vs Blank pills
    canvas.fillRoundedRect(panelX + 10, arenaY + 46, 94, 36, 6, '#3B0A0A');
    canvas.strokeRoundedRect(panelX + 10, arenaY + 46, 94, 36, 6, 1.5, LIVE_RED);
    drawCentered(canvas, `${liveLeft} LIVE`, panelX + 57, arenaY + 58, 2, '#FCA5A5');

    canvas.fillRoundedRect(panelX + 110, arenaY + 46, 94, 36, 6, '#0B1E3D');
    canvas.strokeRoundedRect(panelX + 110, arenaY + 46, 94, 36, 6, 1.5, BLANK_BLUE);
    drawCentered(canvas, `${blankLeft} BLANK`, panelX + 157, arenaY + 58, 2, '#93C5FD');

    // Current turn indicator
    const curr = game.players[game.currentIndex];
    drawCentered(canvas, 'MEMEGANG SHOTGUN:', panelCx, arenaY + 98, 1, TEXT_MUTED);
    drawCentered(canvas, truncateAscii(curr?.username || 'PLAYER', 14), panelCx, arenaY + 114, 2, AMBER);

    if (game.sawedOff) {
      canvas.fillRoundedRect(panelX + 26, arenaY + 142, panelW - 52, 20, 4, LIVE_RED);
      drawCentered(canvas, 'LARAS DIPOTONG (2X)', panelCx, arenaY + 148, 1, '#FFFFFF');
    } else {
      drawCentered(canvas, `TOTAL: ${game.shells.length} PELURU`, panelCx, arenaY + 148, 1, CRT_GREEN);
    }
  }

  // Shell Chamber Rack (bottom-left of center arena)
  const rackX = 44;
  const rackY = arenaY + 118;
  canvas.fillRoundedRect(rackX, rackY, 442, 58, 6, '#0A0F0C');
  canvas.strokeRoundedRect(rackX, rackY, 442, 58, 6, 1, '#1E2D24');
  canvas.drawText('CHAMBER:', rackX + 12, rackY + 24, 1, TEXT_MUTED);

  // Show remaining shells as mystery icons + spent shells dimmed
  const spent = game.spentShells.slice(-6);
  const remCount = game.shells.length;
  let cursorX = rackX + 76;

  // Remaining mystery shells (hidden order)
  for (let i = 0; i < remCount; i++) {
    drawShellIcon(canvas, cursorX, rackY + 12, 'unknown', false);
    cursorX += 26;
  }

  // Divider if there are spent shells
  if (spent.length > 0 && cursorX < rackX + 380) {
    canvas.drawThickLine(cursorX + 4, rackY + 12, cursorX + 4, rackY + 46, 1.5, '#26382E');
    cursorX += 16;
    for (const s of spent) {
      if (cursorX > rackX + 416) break;
      drawShellIcon(canvas, cursorX, rackY + 12, s, true);
      cursorX += 24;
    }
  }

  // Bottom CRT Status Feed
  const feedY = 352;
  canvas.fillRoundedRect(26, feedY, width - 52, 46, 6, MONITOR_BG);
  canvas.strokeRoundedRect(26, feedY, width - 52, 46, 6, 1, '#1E3A2A');

  const bannerText = truncateAscii(game.lastBanner || 'PILIH TARGET TEMBAKAN ATAU GUNAKAN ITEM', 56);
  const bannerColor = game.lastShotType === 'live' ? '#F87171' : game.lastShotType === 'blank' ? '#60A5FA' : CRT_GREEN;
  drawCentered(canvas, bannerText, width / 2, feedY + 16, 2, bannerColor);

  // Subtle CRT scanlines overlay for authentic gritty monitor vibe
  drawScanlines(canvas, 16, 16, width - 32, height - 32, 18);

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'buckshot-table.png' });
}

module.exports = {
  renderBuckshotTable,
  ITEM_SHORT,
};
