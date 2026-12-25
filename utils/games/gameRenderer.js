const { AttachmentBuilder } = require('discord.js');
const { PixelCanvas } = require('./pixelCanvas.js');

// Shared dark-slate palette inspired by the reference UI
const PALETTE = {
  bg: '#0E131D',
  panel: '#161E2E',
  cardDark: '#232F44',
  border: '#2B3952',
  text: '#F8FAFC',
  muted: '#94A3B8',
  emerald: '#22C55E',
  emeraldDark: '#14532D',
  blue: '#3B82F6',
  red: '#EF4444',
  amber: '#F59E0B',
  whiteCard: '#F8FAFC',
  blackSuit: '#111827',
};

function drawSuitIcon(canvas, suit, cx, cy, size, color) {
  if (suit === '♦' || suit === 'D') {
    canvas.fillDiamond(cx, cy, size, Math.round(size * 1.25), color);
    return;
  }
  if (suit === '♥' || suit === 'H') {
    const r = Math.round(size * 0.55);
    canvas.fillCircle(cx - r * 0.85, cy - r * 0.35, r, color);
    canvas.fillCircle(cx + r * 0.85, cy - r * 0.35, r, color);
    canvas.fillDiamond(cx, cy + r * 0.35, Math.round(size * 1.05), Math.round(size * 1.05), color);
    return;
  }
  if (suit === '♣' || suit === 'C') {
    const r = Math.round(size * 0.5);
    canvas.fillCircle(cx, cy - r * 0.85, r, color);
    canvas.fillCircle(cx - r * 0.9, cy + r * 0.25, r, color);
    canvas.fillCircle(cx + r * 0.9, cy + r * 0.25, r, color);
    canvas.fillRoundedRect(cx - 2, cy + r * 0.3, 5, Math.round(size * 0.85), 2, color);
    return;
  }
  // Spade
  const r = Math.round(size * 0.52);
  canvas.fillDiamond(cx, cy - r * 0.35, Math.round(size * 0.98), Math.round(size * 1.0), color);
  canvas.fillCircle(cx - r * 0.78, cy + r * 0.35, r, color);
  canvas.fillCircle(cx + r * 0.78, cy + r * 0.35, r, color);
  canvas.fillRoundedRect(cx - 2, cy + r * 0.45, 5, Math.round(size * 0.85), 2, color);
}

function drawPlayingCard(canvas, x, y, w, h, card, hidden = false) {
  if (hidden) {
    canvas.fillRoundedRect(x, y, w, h, 10, '#334155');
    canvas.strokeRoundedRect(x, y, w, h, 10, 2, '#475569');
    canvas.drawText('?', x + w / 2, y + h / 2 - 14, 4, '#CBD5E1', 'center');
    return;
  }
  canvas.fillRoundedRect(x, y, w, h, 10, PALETTE.whiteCard);
  const isRed = card.suit === '♥' || card.suit === '♦';
  const suitColor = isRed ? PALETTE.red : PALETTE.blackSuit;
  const rankStr = String(card.value || card.rank || '?');
  canvas.drawText(rankStr, x + 10, y + 10, rankStr.length > 1 ? 2 : 3, suitColor, 'left');
  drawSuitIcon(canvas, card.suit, x + w / 2 + 2, y + h / 2 + 12, 16, suitColor);
}

function renderBlackjackBoard(game, calcHandFn) {
  const c = new PixelCanvas(640, 360, PALETTE.bg);
  const ended = game.status !== 'playing' && game.status !== 'in_progress';
  const playerVal = calcHandFn(game.playerHand);
  const dealerVal = ended ? calcHandFn(game.dealerHand) : '?';

  // Dealer tray
  c.fillRoundedRect(24, 24, 592, 134, 14, PALETTE.panel);
  c.strokeRoundedRect(24, 24, 592, 134, 14, 2, PALETTE.border);
  c.drawText('DEALER', 46, 48, 2, PALETTE.muted, 'left');
  c.drawText(String(dealerVal), 46, 80, 5, PALETTE.text, 'left');

  const dCards = game.dealerHand || [];
  const dStartX = Math.max(240, 596 - dCards.length * 88);
  dCards.forEach((card, i) => {
    const isHidden = !ended && i === 1;
    drawPlayingCard(c, dStartX + i * 88, 39, 76, 104, card, isHidden);
  });

  // Player tray
  c.fillRoundedRect(24, 174, 592, 134, 14, PALETTE.panel);
  c.strokeRoundedRect(24, 174, 592, 134, 14, 2, PALETTE.border);
  c.drawText('YOUR HAND', 46, 198, 2, PALETTE.muted, 'left');
  c.drawText(String(playerVal), 46, 230, 5, playerVal > 21 ? PALETTE.red : PALETTE.text, 'left');

  const pCards = game.playerHand || [];
  const pStartX = Math.max(240, 596 - pCards.length * 88);
  pCards.forEach((card, i) => {
    drawPlayingCard(c, pStartX + i * 88, 189, 76, 104, card, false);
  });

  // Footer status
  let footerText = `BET: ${game.bet} COINS`;
  let footerColor = PALETTE.muted;
  if (['win', 'player_win', 'dealer_bust', 'blackjack'].includes(game.status)) {
    const won = game.status === 'blackjack' ? Math.round(game.bet * 1.5) : game.bet;
    footerText = `YOU WON! +${game.payout || won} COINS`;
    footerColor = PALETTE.emerald;
  } else if (['loss', 'bust', 'player_bust', 'dealer_win'].includes(game.status)) {
    footerText = `DEALER WINS -${game.bet} COINS`;
    footerColor = PALETTE.red;
  } else if (game.status === 'draw' || game.status === 'push') {
    footerText = 'PUSH - BET REFUNDED';
    footerColor = PALETTE.amber;
  }
  c.drawText(footerText, 320, 324, 2, footerColor, 'center');

  return new AttachmentBuilder(c.toPngBuffer(), { name: 'blackjack-board.png' });
}

function findTttWinLine(board) {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];
  for (const line of lines) {
    const [a, b, d] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[d]) return line;
  }
  return [];
}

function drawBigX(c, cx, cy, r, thickness, color) {
  c.drawThickLine(cx - r, cy - r, cx + r, cy + r, thickness, color);
  c.drawThickLine(cx + r, cy - r, cx - r, cy + r, thickness, color);
}

function renderTttBoard(game) {
  const c = new PixelCanvas(560, 340, PALETTE.bg);
  const winLine = findTttWinLine(game.board);

  // Left 3x3 board
  const startX = 24;
  const startY = 24;
  const cell = 90;
  const gap = 11;

  for (let i = 0; i < 9; i++) {
    const row = Math.floor(i / 3);
    const col = i % 3;
    const x = startX + col * (cell + gap);
    const y = startY + row * (cell + gap);
    const val = game.board[i];
    const isWinCell = winLine.includes(i);

    c.fillRoundedRect(x, y, cell, cell, 12, isWinCell ? PALETTE.emerald : PALETTE.panel);
    if (!isWinCell) c.strokeRoundedRect(x, y, cell, cell, 12, 2, PALETTE.border);

    const cx = x + cell / 2;
    const cy = y + cell / 2;
    if (val === 'X') {
      drawBigX(c, cx, cy, 24, 9, isWinCell ? '#FFFFFF' : PALETTE.blue);
    } else if (val === 'O') {
      c.strokeCircle(cx, cy, 25, 9, isWinCell ? '#FFFFFF' : PALETTE.red);
    } else {
      c.drawText(String(i + 1), cx, cy - 10, 3, '#475569', 'center');
    }
  }

  // Right status cards
  const rx = 342;
  const rw = 194;
  const xName = (game.playerX?.username || 'PLAYER X').slice(0, 11);
  const oName = (game.playerO?.username || 'BOT AI').slice(0, 11);

  const activeTurn = game.currentTurn || game.turn || 'X';
  const isPlaying = game.status === 'playing' || game.status === 'in_progress';

  c.fillRoundedRect(rx, 24, rw, 86, 12, PALETTE.panel);
  c.strokeRoundedRect(rx, 24, rw, 86, 12, 2, activeTurn === 'X' && isPlaying ? PALETTE.blue : PALETTE.border);
  drawBigX(c, rx + 28, 67, 11, 5, PALETTE.blue);
  c.drawText(xName, rx + 52, 59, 2, PALETTE.text, 'left');

  c.fillRoundedRect(rx, 126, rw, 86, 12, PALETTE.panel);
  c.strokeRoundedRect(rx, 126, rw, 86, 12, 2, activeTurn === 'O' && isPlaying ? PALETTE.red : PALETTE.border);
  c.strokeCircle(rx + 28, 169, 11, 4, PALETTE.red);
  c.drawText(oName, rx + 52, 161, 2, PALETTE.text, 'left');

  // Turn / Result card
  c.fillRoundedRect(rx, 228, rw, 88, 12, PALETTE.panel);
  let statusTxt = `TURN: ${activeTurn}`;
  let statusCol = PALETTE.muted;
  if (game.status === 'win' || game.status === 'surrendered') {
    const winName = game.winner === 'X' ? xName : oName;
    statusTxt = `${winName.slice(0, 8)} WON!`;
    statusCol = PALETTE.emerald;
  } else if (game.status === 'draw') {
    statusTxt = 'DRAW GAME!';
    statusCol = PALETTE.amber;
  }
  c.strokeRoundedRect(rx, 228, rw, 88, 12, 2, statusCol === PALETTE.muted ? PALETTE.border : statusCol);
  c.drawText(statusTxt, rx + rw / 2, 264, 2, statusCol, 'center');

  return new AttachmentBuilder(c.toPngBuffer(), { name: 'ttt-board.png' });
}

function renderMinesBoard(game, mult) {
  const c = new PixelCanvas(580, 348, PALETTE.bg);
  const startX = 24;
  const startY = 24;
  const cell = 68;
  const gap = 9;
  const ended = game.status !== 'playing';

  for (let i = 0; i < 16; i++) {
    const row = Math.floor(i / 4);
    const col = i % 4;
    const x = startX + col * (cell + gap);
    const y = startY + row * (cell + gap);
    const isMine = game.mines.has(i);
    const isOpen = game.revealed.has(i);

    let bg = PALETTE.panel;
    let border = PALETTE.border;
    if (isOpen) {
      bg = PALETTE.emeraldDark;
      border = PALETTE.emerald;
    } else if (ended && isMine) {
      bg = i === game.explodedAt ? '#7F1D1D' : '#450A0A';
      border = PALETTE.red;
    }

    c.fillRoundedRect(x, y, cell, cell, 10, bg);
    c.strokeRoundedRect(x, y, cell, cell, 10, 2, border);

    const cx = x + cell / 2;
    const cy = y + cell / 2;
    if (isOpen) {
      c.fillDiamond(cx, cy, 18, 22, PALETTE.emerald);
      c.fillDiamond(cx, cy - 3, 9, 11, '#BBF7D0');
    } else if (ended && isMine) {
      c.fillCircle(cx, cy + 2, 16, PALETTE.red);
      c.fillCircle(cx - 5, cy - 4, 4, '#FCA5A5');
    } else {
      c.fillCircle(cx, cy, 4, '#334155');
    }
  }

  // Right info cards
  const rx = 344;
  const rw = 212;
  const payout = game.status === 'playing' ? Math.round(game.bet * mult) : game.payout;

  c.fillRoundedRect(rx, 24, rw, 88, 12, PALETTE.panel);
  c.strokeRoundedRect(rx, 24, rw, 88, 12, 2, PALETTE.border);
  c.drawText('MULTIPLIER', rx + 18, 42, 2, PALETTE.muted, 'left');
  c.drawText(`${mult}X`, rx + 18, 68, 4, PALETTE.emerald, 'left');

  c.fillRoundedRect(rx, 128, rw, 88, 12, PALETTE.panel);
  c.strokeRoundedRect(rx, 128, rw, 88, 12, 2, PALETTE.border);
  c.drawText('CASHOUT', rx + 18, 146, 2, PALETTE.muted, 'left');
  c.drawText(`${payout}`, rx + 18, 172, 4, PALETTE.amber, 'left');

  c.fillRoundedRect(rx, 232, rw, 92, 12, PALETTE.panel);
  const stColor = game.status === 'won' ? PALETTE.emerald : game.status === 'lost' ? PALETTE.red : PALETTE.blue;
  const stText = game.status === 'won' ? 'CASHOUT OK!' : game.status === 'lost' ? 'BOOM! LOST' : `GEMS: ${game.revealed.size}/13`;
  c.strokeRoundedRect(rx, 232, rw, 92, 12, 2, stColor);
  c.drawText(stText, rx + rw / 2, 270, 2, stColor, 'center');

  return new AttachmentBuilder(c.toPngBuffer(), { name: 'mines-board.png' });
}

function renderVaultBoard(game) {
  const c = new PixelCanvas(380, 482, PALETTE.bg);
  c.drawText('CIPHER VAULT', 190, 22, 3, PALETTE.text, 'center');

  const cell = 54;
  const gap = 10;
  const gridW = 4 * cell + 3 * gap;
  const startX = Math.round((380 - gridW) / 2);
  const startY = 62;

  for (let row = 0; row < 6; row++) {
    const hist = game.history[row];
    const isDraftRow = !hist && row === game.history.length && game.status === 'playing';

    for (let col = 0; col < 4; col++) {
      const x = startX + col * (cell + gap);
      const y = startY + row * (cell + gap);

      let bg = PALETTE.panel;
      let border = PALETTE.border;
      let digit = '';

      if (hist) {
        const digits = hist.guessStr.split(' ');
        const clueArr = Array.from(hist.clues);
        digit = digits[col] || '';
        if (clueArr[col] === '🟩') {
          bg = PALETTE.emerald;
          border = PALETTE.emerald;
        } else if (clueArr[col] === '🟨') {
          bg = PALETTE.amber;
          border = PALETTE.amber;
        } else {
          bg = '#334155';
          border = '#475569';
        }
      } else if (isDraftRow && game.draft[col]) {
        digit = game.draft[col];
        bg = '#1E3A8A';
        border = PALETTE.blue;
      }

      c.fillRoundedRect(x, y, cell, cell, 10, bg);
      c.strokeRoundedRect(x, y, cell, cell, 10, 2, border);
      if (digit) {
        c.drawText(digit, x + cell / 2, y + cell / 2 - 14, 4, '#FFFFFF', 'center');
      }
    }
  }

  let foot = `ATTEMPTS: ${game.history.length}/6`;
  let footCol = PALETTE.muted;
  if (game.status === 'won') {
    foot = `CRACKED! +${game.reward} COINS`;
    footCol = PALETTE.emerald;
  } else if (game.status === 'lost') {
    foot = `CODE: ${game.secret.join(' ')}`;
    footCol = PALETTE.red;
  }
  c.drawText(foot, 190, 450, 2, footCol, 'center');

  return new AttachmentBuilder(c.toPngBuffer(), { name: 'vault-board.png' });
}

function renderElementalBoard(duel) {
  const c = new PixelCanvas(600, 310, PALETTE.bg);
  c.drawText(`ELEMENTAL CLASH - R${duel.round}/${duel.maxRounds}`, 300, 22, 2, PALETTE.muted, 'center');

  // Player card
  c.fillRoundedRect(24, 58, 260, 172, 14, PALETTE.panel);
  c.strokeRoundedRect(24, 58, 260, 172, 14, 2, PALETTE.blue);
  c.drawText('PLAYER', 44, 78, 2, PALETTE.blue, 'left');
  c.drawText(`${duel.playerHp} HP`, 44, 112, 4, PALETTE.text, 'left');
  c.fillRoundedRect(44, 176, 220, 24, 8, '#0F172A');
  const pW = Math.round((Math.max(0, duel.playerHp) / 100) * 220);
  if (pW > 4) c.fillRoundedRect(44, 176, pW, 24, 8, duel.playerHp > 35 ? PALETTE.emerald : PALETTE.red);

  // Boss card
  c.fillRoundedRect(316, 58, 260, 172, 14, PALETTE.panel);
  c.strokeRoundedRect(316, 58, 260, 172, 14, 2, PALETTE.red);
  c.drawText(duel.boss.name.slice(0, 13), 336, 78, 2, PALETTE.red, 'left');
  c.drawText(`${duel.bossHp} HP`, 336, 112, 4, PALETTE.text, 'left');
  c.fillRoundedRect(336, 176, 220, 24, 8, '#0F172A');
  const bW = Math.round((Math.max(0, duel.bossHp) / 100) * 220);
  if (bW > 4) c.fillRoundedRect(336, 176, bW, 24, 8, PALETTE.red);

  // Footer
  let foot = `BET: ${duel.bet} COINS`;
  let footCol = PALETTE.muted;
  if (duel.status === 'won') {
    foot = `VICTORY! +${Math.round(duel.bet * 1.6)} COINS`;
    footCol = PALETTE.emerald;
  } else if (duel.status === 'lost') {
    foot = `DEFEAT! -${duel.bet} COINS`;
    footCol = PALETTE.red;
  } else if (duel.status === 'draw') {
    foot = 'DRAW - REFUNDED';
    footCol = PALETTE.amber;
  }
  c.drawText(foot, 300, 258, 3, footCol, 'center');

  return new AttachmentBuilder(c.toPngBuffer(), { name: 'elemental-board.png' });
}

function renderHangmanBoard(game) {
  const c = new PixelCanvas(640, 384, PALETTE.bg);
  c.fillRoundedRect(14, 14, 612, 356, 16, '#121826');

  // Left gallows panel
  c.fillRoundedRect(32, 32, 224, 286, 12, '#1A2233');
  const gColor = '#94A3B8';
  // Base, vertical pole, top beam, rope
  c.drawThickLine(66, 286, 194, 286, 6, gColor);
  c.drawThickLine(102, 286, 102, 66, 6, gColor);
  c.drawThickLine(102, 66, 198, 66, 6, gColor);
  c.drawThickLine(198, 66, 198, 94, 5, gColor);

  // Stickman (6 progressive mistakes)
  const m = game.mistakes || 0;
  const manColor = game.status === 'lost' ? PALETTE.red : '#F8FAFC';
  if (m >= 1) c.strokeCircle(198, 118, 22, 6, manColor);          // Head
  if (m >= 2) c.drawThickLine(198, 140, 198, 208, 6, manColor);   // Body
  if (m >= 3) c.drawThickLine(198, 154, 168, 186, 6, manColor);   // Left arm
  if (m >= 4) c.drawThickLine(198, 154, 228, 186, 6, manColor);   // Right arm
  if (m >= 5) c.drawThickLine(198, 208, 172, 248, 6, manColor);   // Left leg
  if (m >= 6) c.drawThickLine(198, 208, 224, 248, 6, manColor);   // Right leg

  // Right-top word slots
  const letters = game.word.split('');
  const slotGap = 8;
  const maxSlotW = 332;
  const slotSize = Math.min(48, Math.floor((maxSlotW - (letters.length - 1) * slotGap) / letters.length));
  const totalSlotsW = letters.length * slotSize + (letters.length - 1) * slotGap;
  const slotStartX = 274 + Math.round((334 - totalSlotsW) / 2);
  const slotY = 34;

  letters.forEach((ch, idx) => {
    const x = slotStartX + idx * (slotSize + slotGap);
    const revealed = game.guessed.has(ch);
    const showMissed = !revealed && game.status === 'lost';

    let bg = '#1E2738';
    if (revealed) bg = PALETTE.emerald;
    else if (showMissed) bg = PALETTE.red;

    c.fillRoundedRect(x, slotY, slotSize, slotSize, 8, bg);
    if (revealed || showMissed) {
      const textScale = slotSize >= 44 ? 3 : 2;
      const textY = slotY + Math.round((slotSize - 7 * textScale) / 2);
      c.drawText(ch, x + slotSize / 2, textY, textScale, '#FFFFFF', 'center');
    }
  });

  // Right-middle A-Z keyboard (7-7-7-5 layout matching reference)
  const kbRows = [
    ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
    ['H', 'I', 'J', 'K', 'L', 'M', 'N'],
    ['O', 'P', 'Q', 'R', 'S', 'T', 'U'],
    ['V', 'W', 'X', 'Y', 'Z'],
  ];
  const keyW = 42;
  const keyH = 42;
  const keyGap = 6;
  const kbTopY = 104;
  const kbCenterX = 274 + 167;

  kbRows.forEach((row, rIdx) => {
    const rowW = row.length * keyW + (row.length - 1) * keyGap;
    const rowStartX = Math.round(kbCenterX - rowW / 2);
    const y = kbTopY + rIdx * (keyH + keyGap);

    row.forEach((ch, cIdx) => {
      const x = rowStartX + cIdx * (keyW + keyGap);
      const isGuessed = game.guessed.has(ch);
      const isHit = isGuessed && game.word.includes(ch);
      const isMiss = isGuessed && !isHit;

      const bg = isHit ? PALETTE.emerald : isMiss ? '#1A2233' : '#2C374C';
      const fg = isHit ? '#FFFFFF' : isMiss ? '#475569' : '#F8FAFC';

      c.fillRoundedRect(x, y, keyW, keyH, 7, bg);
      c.drawText(ch, x + keyW / 2, y + 14, 2, fg, 'center');
    });
  });

  // Footer status
  let footer = `MISTAKES: ${m}/${game.maxMistakes}`;
  let footerColor = PALETTE.muted;
  if (game.status === 'won') {
    footer = `YOU WON! +${game.reward} COINS`;
    footerColor = PALETTE.emerald;
  } else if (game.status === 'lost') {
    footer = `GAME OVER - WORD: ${game.word}`;
    footerColor = PALETTE.red;
  }
  c.drawText(footer, 320, 336, 2, footerColor, 'center');

  return new AttachmentBuilder(c.toPngBuffer(), { name: 'hangman-board.png' });
}

module.exports = {
  renderBlackjackBoard,
  renderTttBoard,
  renderMinesBoard,
  renderVaultBoard,
  renderElementalBoard,
  renderHangmanBoard,
};
