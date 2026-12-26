const { AttachmentBuilder } = require('discord.js');
const { PixelCanvas, parseHex } = require('./pixelCanvas.js');

const COLOR_MAP = {
  red: { fill: '#DC2626', dark: '#991B1B', light: '#FCA5A5', label: 'MERAH' },
  yellow: { fill: '#EAB308', dark: '#A16207', light: '#FEF08A', label: 'KUNING' },
  green: { fill: '#16A34A', dark: '#166534', light: '#86EFAC', label: 'HIJAU' },
  blue: { fill: '#2563EB', dark: '#1E40AF', light: '#93C5FD', label: 'BIRU' },
  wild: { fill: '#18181B', dark: '#09090B', light: '#E2E8F0', label: 'WILD' },
};

const BG_DARK = '#0B111E';
const TABLE_FELT = '#111B2E';
const TABLE_BORDER = '#1E2D4A';
const PANEL_BG = '#152238';
const TEXT_WHITE = '#F8FAFC';
const TEXT_MUTED = '#94A3B8';
const ACCENT_GOLD = '#FBBF24';
const ACCENT_EMERALD = '#22C55E';

function fillTiltedOval(canvas, cx, cy, rx, ry, angleDeg, hex, alpha = 255) {
  const [r, g, b] = parseHex(hex);
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const bound = Math.ceil(Math.max(rx, ry)) + 2;
  const x0 = Math.max(0, Math.floor(cx - bound));
  const y0 = Math.max(0, Math.floor(cy - bound));
  const x1 = Math.min(canvas.width - 1, Math.ceil(cx + bound));
  const y1 = Math.min(canvas.height - 1, Math.ceil(cy + bound));

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = px + 0.5 - cx;
      const dy = py + 0.5 - cy;
      const ux = (dx * cos + dy * sin) / rx;
      const uy = (-dx * sin + dy * cos) / ry;
      const d = Math.hypot(ux, uy);
      if (d <= 0.96) {
        canvas.blendPixel(px, py, r, g, b, alpha);
      } else if (d < 1.04) {
        const edge = (1.04 - d) / 0.08;
        canvas.blendPixel(px, py, r, g, b, Math.round(alpha * edge));
      }
    }
  }
}

function drawWildQuadrants(canvas, cx, cy, radius) {
  const colors = [
    parseHex('#DC2626'),
    parseHex('#2563EB'),
    parseHex('#EAB308'),
    parseHex('#16A34A'),
  ];
  const x0 = Math.max(0, Math.floor(cx - radius - 1));
  const y0 = Math.max(0, Math.floor(cy - radius - 1));
  const x1 = Math.min(canvas.width - 1, Math.ceil(cx + radius + 1));
  const y1 = Math.min(canvas.height - 1, Math.ceil(cy + radius + 1));

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = px + 0.5 - cx;
      const dy = py + 0.5 - cy;
      const dist = Math.hypot(dx, dy);
      if (dist <= radius) {
        const q = dy < 0 ? (dx < 0 ? 0 : 1) : (dx < 0 ? 2 : 3);
        const [r, g, b] = colors[q];
        const a = dist > radius - 1 ? Math.round(255 * (radius - dist)) : 255;
        canvas.blendPixel(px, py, r, g, b, Math.max(0, Math.min(255, a)));
      }
    }
  }
}

function drawSkipSymbol(canvas, cx, cy, radius, hex) {
  const thick = Math.max(2.2, radius * 0.24);
  canvas.strokeCircle(cx, cy, radius, thick, hex);
  const off = radius * 0.66;
  canvas.drawThickLine(cx - off, cy - off, cx + off, cy + off, thick, hex);
}

function drawReverseSymbol(canvas, cx, cy, size, hex) {
  const thick = Math.max(2, size * 0.18);
  const dx = size * 0.48;
  const dy = size * 0.34;
  // Upper-right arrow
  canvas.drawThickLine(cx - dx, cy - dy * 0.25, cx + dx, cy - dy * 0.25, thick, hex);
  canvas.drawThickLine(cx + dx * 0.45, cy - dy, cx + dx, cy - dy * 0.25, thick, hex);
  canvas.drawThickLine(cx + dx * 0.45, cy + dy * 0.35, cx + dx, cy - dy * 0.25, thick, hex);
  // Lower-left arrow
  canvas.drawThickLine(cx + dx, cy + dy * 0.55, cx - dx, cy + dy * 0.55, thick, hex);
  canvas.drawThickLine(cx - dx * 0.45, cy - dy * 0.05, cx - dx, cy + dy * 0.55, thick, hex);
  canvas.drawThickLine(cx - dx * 0.45, cy + dy * 1.2, cx - dx, cy + dy * 0.55, thick, hex);
}

function getShortCornerLabel(value) {
  if (value === 'skip') return 'SK';
  if (value === 'reverse') return 'RV';
  if (value === 'draw2') return '+2';
  if (value === 'wild') return 'W';
  if (value === 'wild4') return '+4';
  return String(value);
}

function drawCentered(canvas, text, x, y, scale, hex) {
  canvas.drawText(text, x, y, scale, hex, 'center');
}

function drawUnoCardBack(canvas, x, y, w, h) {
  canvas.fillRoundedRect(x + 3, y + 4, w, h, 10, '#050810', 150);
  canvas.fillRoundedRect(x, y, w, h, 10, '#F8FAFC');
  canvas.fillRoundedRect(x + 4, y + 4, w - 8, h - 8, 7, '#111827');
  fillTiltedOval(canvas, x + w / 2, y + h / 2, w * 0.38, h * 0.34, -28, '#DC2626');
  const scale = w >= 88 ? 3 : 2;
  drawCentered(canvas, 'UNO', x + w / 2 + 1, y + h / 2 - (7 * scale) / 2 + 1, scale, '#111827');
  drawCentered(canvas, 'UNO', x + w / 2, y + h / 2 - (7 * scale) / 2, scale, ACCENT_GOLD);
}

function drawUnoCard(canvas, x, y, w, h, card, opts = {}) {
  const { playable = false, dimmed = false, indexBadge = null, activeWildColor = null } = opts;
  const palette = COLOR_MAP[card.color] || COLOR_MAP.wild;
  const radius = Math.max(7, Math.round(w * 0.12));

  // Soft drop shadow
  canvas.fillRoundedRect(x + 3, y + 4, w, h, radius, '#050810', 140);

  // Playable glow outline
  if (playable) {
    canvas.fillRoundedRect(x - 3, y - 3, w + 6, h + 6, radius + 3, ACCENT_EMERALD, 235);
  }

  // White card border + colored face
  canvas.fillRoundedRect(x, y, w, h, radius, '#F8FAFC');
  const inset = Math.max(3, Math.round(w * 0.055));
  canvas.fillRoundedRect(x + inset, y + inset, w - inset * 2, h - inset * 2, Math.max(4, radius - 2), palette.fill);

  // Inner subtle darker top/bottom accent bar for depth
  canvas.fillRoundedRect(x + inset, y + inset, w - inset * 2, Math.round(h * 0.16), Math.max(4, radius - 2), palette.dark, 65);

  // Tilted white oval
  const cx = x + w / 2;
  const cy = y + h / 2;
  fillTiltedOval(canvas, cx, cy, w * 0.36, h * 0.34, -26, '#FFFFFF', 240);

  // Center graphic
  const bigScale = w >= 92 ? 5 : w >= 68 ? 3 : 2;
  const medScale = w >= 92 ? 4 : w >= 68 ? 3 : 2;

  if (card.value === 'wild') {
    drawWildQuadrants(canvas, cx, cy, Math.round(w * 0.24));
    if (activeWildColor && COLOR_MAP[activeWildColor]) {
      canvas.strokeCircle(cx, cy, Math.round(w * 0.28), 3, COLOR_MAP[activeWildColor].fill);
    }
  } else if (card.value === 'wild4') {
    drawWildQuadrants(canvas, cx, cy, Math.round(w * 0.25));
    drawCentered(canvas, '+4', cx + 1, cy - (7 * medScale) / 2 + 1, medScale, '#09090B');
    drawCentered(canvas, '+4', cx, cy - (7 * medScale) / 2, medScale, '#FFFFFF');
  } else if (card.value === 'skip') {
    drawSkipSymbol(canvas, cx, cy, Math.round(w * 0.2), palette.fill);
  } else if (card.value === 'reverse') {
    drawReverseSymbol(canvas, cx, cy, Math.round(w * 0.34), palette.fill);
  } else if (card.value === 'draw2') {
    drawCentered(canvas, '+2', cx + 1, cy - (7 * medScale) / 2 + 1, medScale, '#0F172A');
    drawCentered(canvas, '+2', cx, cy - (7 * medScale) / 2, medScale, palette.fill);
  } else {
    const numStr = String(card.value);
    drawCentered(canvas, numStr, cx + 2, cy - (7 * bigScale) / 2 + 2, bigScale, '#0F172A');
    drawCentered(canvas, numStr, cx, cy - (7 * bigScale) / 2, bigScale, palette.fill);
  }

  // Corner indices
  const cornerText = getShortCornerLabel(card.value);
  const cScale = w >= 92 ? 2 : 1;
  const padX = inset + (w >= 92 ? 6 : 4);
  const padY = inset + (w >= 92 ? 6 : 4);
  canvas.drawText(cornerText, x + padX, y + padY, cScale, '#FFFFFF');
  const cw = canvas.measureText(cornerText, cScale);
  canvas.drawText(cornerText, x + w - padX - cw, y + h - padY - 7 * cScale, cScale, '#FFFFFF');

  // Dim overlay for unplayable cards in hand
  if (dimmed) {
    canvas.fillRoundedRect(x, y, w, h, radius, '#0B111E', 135);
  }

  // Index pill badge (#1, #2, ...) at top-right when rendering hand
  if (indexBadge !== null) {
    const label = String(indexBadge);
    const bw = label.length > 1 ? 24 : 18;
    const bh = 16;
    const bx = x + w - bw + 2;
    const by = y - 6;
    canvas.fillRoundedRect(bx, by, bw, bh, 5, playable ? ACCENT_EMERALD : '#334155');
    drawCentered(canvas, label, bx + bw / 2, by + 4, 1, '#FFFFFF');
  }
}

function truncateAscii(str, maxLen) {
  const clean = String(str || 'PLAYER')
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]/g, '')
    .trim();
  if (!clean) return 'PLAYER';
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 2)}..` : clean;
}

function drawPlayerSeat(canvas, x, y, w, h, player, isCurrentTurn) {
  const borderCol = isCurrentTurn ? ACCENT_GOLD : player.hand.length === 1 ? '#EF4444' : '#263859';
  canvas.fillRoundedRect(x, y, w, h, 10, isCurrentTurn ? '#1C2C49' : PANEL_BG);
  canvas.strokeRoundedRect(x, y, w, h, 10, isCurrentTurn ? 2.5 : 1.5, borderCol);

  const name = truncateAscii(player.username, 11);
  canvas.drawText(name, x + 12, y + 10, 2, isCurrentTurn ? ACCENT_GOLD : TEXT_WHITE);

  const countText = `${player.hand.length} KARTU`;
  canvas.drawText(countText, x + 12, y + 32, 1, TEXT_MUTED);

  // Mini card fan preview on bottom-right of seat box so player name never collides
  const shown = Math.min(player.hand.length, 4);
  for (let i = 0; i < shown; i++) {
    const cx = x + w - 24 - i * 8;
    const cy = y + 34;
    canvas.fillRoundedRect(cx, cy, 15, 22, 3, '#F8FAFC');
    canvas.fillRoundedRect(cx + 2, cy + 2, 11, 18, 2, '#1E293B');
    canvas.fillRoundedRect(cx + 4, cy + 6, 7, 10, 2, '#DC2626');
  }

  // UNO alert badge
  if (player.hand.length === 1) {
    const badgeColor = player.saidUno ? ACCENT_EMERALD : '#EF4444';
    const badgeText = player.saidUno ? 'UNO!' : 'LUPA UNO';
    const bw = badgeText.length * 6 + 10;
    canvas.fillRoundedRect(x + 12, y + h - 18, bw, 13, 4, badgeColor);
    drawCentered(canvas, badgeText, x + 12 + bw / 2, y + h - 15, 1, '#FFFFFF');
  } else if (isCurrentTurn) {
    canvas.fillRoundedRect(x + 12, y + h - 18, 62, 13, 4, ACCENT_GOLD);
    drawCentered(canvas, 'GILIRAN', x + 43, y + h - 15, 1, '#0F172A');
  }
}

function renderUnoTable(game, canPlayFn) {
  const showSoloHand = !game.isMultiplayer && game.status === 'playing';
  const width = 760;
  const height = showSoloHand ? 510 : 380;
  const canvas = new PixelCanvas(width, height, BG_DARK);

  // Main table surface
  canvas.fillRoundedRect(14, 14, width - 28, height - 28, 18, TABLE_FELT);
  canvas.strokeRoundedRect(14, 14, width - 28, height - 28, 18, 2, TABLE_BORDER);

  // Top header bar
  canvas.fillRoundedRect(26, 24, width - 52, 34, 8, '#0D1526');
  canvas.drawText('SILHOUETTE UNO ARENA', 40, 34, 2, ACCENT_GOLD);

  const dirLabel = game.direction === 1 ? 'ARAH: SEARAH >>' : 'ARAH: << BALIK';
  canvas.drawText(dirLabel, 345, 34, 2, '#38BDF8');

  const activeCol = COLOR_MAP[game.currentColor] || COLOR_MAP.red;
  canvas.fillRoundedRect(width - 178, 29, 140, 24, 6, activeCol.fill);
  drawCentered(canvas, `WARNA: ${activeCol.label}`, width - 108, 37, 1, game.currentColor === 'yellow' ? '#0F172A' : '#FFFFFF');

  // Player seats strip
  const seatCount = game.players.length;
  const gap = 12;
  const totalSeatsW = width - 52;
  const seatW = Math.floor((totalSeatsW - gap * (seatCount - 1)) / seatCount);
  const seatY = 68;
  const seatH = 66;

  game.players.forEach((p, idx) => {
    const sx = 26 + idx * (seatW + gap);
    drawPlayerSeat(canvas, sx, seatY, seatW, seatH, p, idx === game.currentIndex && game.status === 'playing');
  });

  // Center arena (Draw Pile + Discard Pile + Active Color Ring)
  const centerY = 152;
  const arenaH = 166;
  canvas.fillRoundedRect(26, centerY, width - 52, arenaH, 14, '#0E1728');
  canvas.strokeRoundedRect(26, centerY, width - 52, arenaH, 14, 1.5, '#1D2D4A');

  // Subtle colored halo behind discard pile
  canvas.fillCircle(358, centerY + 82, 74, activeCol.fill, 35);
  canvas.strokeCircle(358, centerY + 82, 74, 2, activeCol.fill, 95);

  // Draw Pile (stacked look)
  const deckX = 112;
  const deckY = centerY + 18;
  drawUnoCardBack(canvas, deckX - 6, deckY + 4, 92, 130);
  drawUnoCardBack(canvas, deckX - 3, deckY + 2, 92, 130);
  drawUnoCardBack(canvas, deckX, deckY, 92, 130);
  canvas.fillRoundedRect(deckX + 10, deckY + 102, 72, 18, 5, '#0F172A', 220);
  drawCentered(canvas, `DEK: ${game.deck.length}`, deckX + 46, deckY + 107, 1, TEXT_WHITE);

  // Discard Pile (previous card peek + top card)
  const discX = 310;
  const discY = centerY + 18;
  if (game.discardPile.length > 1) {
    const prev = game.discardPile[game.discardPile.length - 2];
    drawUnoCard(canvas, discX - 18, discY + 6, 86, 122, prev, { dimmed: true });
  }
  const topCard = game.discardPile[game.discardPile.length - 1];
  if (topCard) {
    drawUnoCard(canvas, discX, discY, 94, 132, topCard, {
      activeWildColor: topCard.color === 'wild' ? game.currentColor : null,
    });
  }

  // Right-side status panel inside arena
  const infoX = 486;
  const infoW = 232;
  const infoCx = infoX + infoW / 2;
  canvas.fillRoundedRect(infoX, centerY + 20, infoW, 126, 10, PANEL_BG);
  canvas.strokeRoundedRect(infoX, centerY + 20, infoW, 126, 10, 1.5, '#263859');

  if (game.pendingDraw > 0) {
    canvas.fillRoundedRect(infoX + 14, centerY + 30, infoW - 28, 36, 8, '#DC2626');
    drawCentered(canvas, `STACK +${game.pendingDraw}!`, infoCx, centerY + 41, 2, '#FFFFFF');
    drawCentered(canvas, 'LAWAN DENGAN +2/+4', infoCx, centerY + 78, 1, '#FCA5A5');
    drawCentered(canvas, 'ATAU AMBIL KARTU', infoCx, centerY + 93, 1, TEXT_MUTED);
  } else if (game.status === 'finished') {
    const winner = game.players.find((p) => p.id === game.winnerId);
    canvas.fillRoundedRect(infoX + 14, centerY + 30, infoW - 28, 34, 8, ACCENT_EMERALD);
    drawCentered(canvas, 'PEMENANG!', infoCx, centerY + 40, 2, '#052E16');
    drawCentered(canvas, truncateAscii(winner?.username || 'PLAYER', 14), infoCx, centerY + 80, 2, ACCENT_GOLD);
    drawCentered(canvas, 'MATCH SELESAI', infoCx, centerY + 112, 1, TEXT_MUTED);
  } else {
    const curr = game.players[game.currentIndex];
    drawCentered(canvas, 'GILIRAN SAAT INI', infoCx, centerY + 34, 1, TEXT_MUTED);
    drawCentered(canvas, truncateAscii(curr?.username || 'PLAYER', 14), infoCx, centerY + 52, 2, ACCENT_GOLD);
    canvas.fillRoundedRect(infoX + 24, centerY + 82, infoW - 48, 22, 6, activeCol.fill);
    drawCentered(canvas, activeCol.label, infoCx, centerY + 89, 1, game.currentColor === 'yellow' ? '#0F172A' : '#FFFFFF');
    drawCentered(canvas, `RONDE #${game.turnCount}`, infoCx, centerY + 116, 1, TEXT_MUTED);
  }

  // Solo mode: render human player's hand right on the table for instant 1-click gameplay!
  if (showSoloHand) {
    const human = game.players.find((p) => !p.isBot);
    if (human) {
      const trayY = 330;
      canvas.fillRoundedRect(26, trayY, width - 52, 152, 12, '#0D1526');
      canvas.strokeRoundedRect(26, trayY, width - 52, 152, 12, 1.5, '#1E2D4A');
      canvas.drawText(`KARTU ANDA (${human.hand.length}) - HIJAU = BISA DIMAINKAN`, 40, trayY + 10, 1, TEXT_MUTED);

      const maxShow = Math.min(human.hand.length, 10);
      const cardW = 62;
      const cardH = 92;
      const spacing = maxShow > 1 ? Math.min(68, Math.floor((width - 100 - cardW) / (maxShow - 1))) : 0;
      const totalW = cardW + spacing * Math.max(0, maxShow - 1);
      const startX = Math.floor((width - totalW) / 2);
      const cardY = trayY + 34;

      for (let i = 0; i < maxShow; i++) {
        const card = human.hand[i];
        const ok = canPlayFn ? canPlayFn(game, card) : false;
        drawUnoCard(canvas, startX + i * spacing, cardY, cardW, cardH, card, {
          playable: ok,
          dimmed: !ok,
          indexBadge: i + 1,
        });
      }

      if (human.hand.length > maxShow) {
        drawCentered(
          canvas,
          `+${human.hand.length - maxShow} KARTU LAINNYA DI DROPDOWN`,
          width / 2,
          trayY + 134,
          1,
          ACCENT_GOLD
        );
      }
    }
  } else {
    // Footer hint strip
    drawCentered(
      canvas,
      'KLIK LIHAT DAN MAINKAN KARTUKU UNTUK MEMBUKA KARTU RAHASIA ANDA',
      width / 2,
      height - 42,
      1,
      TEXT_MUTED
    );
  }

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'uno-table.png' });
}

function renderUnoHand(player, game, canPlayFn) {
  const cards = player.hand.slice(0, 14);
  const cols = Math.min(cards.length || 1, 7);
  const rows = Math.max(1, Math.ceil(cards.length / 7));
  const width = 680;
  const height = rows === 1 ? 190 : 304;
  const canvas = new PixelCanvas(width, height, BG_DARK);

  canvas.fillRoundedRect(12, 12, width - 24, height - 24, 14, TABLE_FELT);
  canvas.strokeRoundedRect(12, 12, width - 24, height - 24, 14, 2, TABLE_BORDER);

  const activeCol = COLOR_MAP[game.currentColor] || COLOR_MAP.red;
  canvas.drawText(`KARTU ${truncateAscii(player.username, 14)} (${player.hand.length})`, 26, 24, 2, TEXT_WHITE);
  canvas.fillRoundedRect(width - 156, 20, 130, 22, 6, activeCol.fill);
  drawCentered(canvas, `WARNA: ${activeCol.label}`, width - 91, 27, 1, game.currentColor === 'yellow' ? '#0F172A' : '#FFFFFF');

  const cardW = 74;
  const cardH = 104;
  const gapX = 14;
  const gapY = 16;

  cards.forEach((card, i) => {
    const r = Math.floor(i / 7);
    const c = i % 7;
    const rowCount = r === 0 ? cols : Math.min(7, cards.length - 7);
    const rowW = rowCount * cardW + (rowCount - 1) * gapX;
    const startX = Math.floor((width - rowW) / 2);
    const x = startX + c * (cardW + gapX);
    const y = 58 + r * (cardH + gapY);
    const ok = canPlayFn ? canPlayFn(game, card) : false;
    drawUnoCard(canvas, x, y, cardW, cardH, card, {
      playable: ok,
      dimmed: !ok,
      indexBadge: i + 1,
    });
  });

  if (player.hand.length > 14) {
    drawCentered(
      canvas,
      `+${player.hand.length - 14} KARTU LAINNYA TERSEDIA DI DROPDOWN`,
      width / 2,
      height - 24,
      1,
      ACCENT_GOLD
    );
  }

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'uno-hand.png' });
}

module.exports = {
  renderUnoTable,
  renderUnoHand,
  COLOR_MAP,
};
