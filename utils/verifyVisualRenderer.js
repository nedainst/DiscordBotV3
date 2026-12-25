const crypto = require('crypto');
const { PixelCanvas } = require('./games/pixelCanvas.js');

const PALETTE = {
  bg: '#0E131D',
  panel: '#161E2E',
  box: '#1C263B',
  border: '#2B3952',
  text: '#F8FAFC',
  muted: '#94A3B8',
  emerald: '#22C55E',
  emeraldDark: '#14532D',
  cyan: '#38BDF8',
  amber: '#F59E0B',
  violet: '#A78BFA',
};

const CHAR_COLORS = ['#F8FAFC', '#38BDF8', '#22C55E', '#F59E0B', '#A78BFA'];

/**
 * Renders a dark-slate anti-OCR security captcha PNG using Pure-JS PixelCanvas.
 */
function renderCaptchaCard(code, { attemptsLeft = 3, maxAttempts = 3 } = {}) {
  const c = new PixelCanvas(520, 200, PALETTE.bg);
  c.fillRoundedRect(14, 14, 492, 172, 14, PALETTE.panel);
  c.strokeRoundedRect(14, 14, 492, 172, 14, 2, PALETTE.border);

  // Header
  c.fillCircle(38, 38, 6, PALETTE.emerald);
  c.drawText('SECURITY CAPTCHA', 54, 31, 2, PALETTE.text, 'left');
  c.drawText(`TRIES: ${attemptsLeft}/${maxAttempts}`, 484, 31, 2, PALETTE.muted, 'right');

  // Inner code box
  c.fillRoundedRect(32, 62, 456, 86, 12, PALETTE.box);
  c.strokeRoundedRect(32, 62, 456, 86, 12, 2, '#334155');

  // Subtle background interference lines (anti-OCR, still crisp for humans)
  for (let i = 0; i < 6; i++) {
    const x1 = crypto.randomInt(40, 240);
    const y1 = crypto.randomInt(68, 142);
    const x2 = crypto.randomInt(260, 480);
    const y2 = crypto.randomInt(68, 142);
    c.drawThickLine(x1, y1, x2, y2, 2, '#334155', 140);
  }

  // Decoy noise dots
  for (let i = 0; i < 40; i++) {
    const dx = crypto.randomInt(40, 480);
    const dy = crypto.randomInt(68, 142);
    c.fillCircle(dx, dy, 2, '#475569', 120);
  }

  // Render characters with slight vertical jitter and distinct colors
  const chars = String(code || 'ABCDEF').toUpperCase().split('');
  const stepX = Math.floor(380 / Math.max(1, chars.length));
  const startX = Math.round(260 - ((chars.length - 1) * stepX) / 2);

  chars.forEach((ch, idx) => {
    const jitterY = crypto.randomInt(-8, 9);
    const color = CHAR_COLORS[idx % CHAR_COLORS.length];
    const cx = startX + idx * stepX;
    const cy = 86 + jitterY;
    // Shadow for readability
    c.drawText(ch, cx + 2, cy + 2, 5, '#0B1120', 'center');
    c.drawText(ch, cx, cy, 5, color, 'center');
  });

  // Footer hint
  c.drawText('ENTER THE CODE USING THE BUTTON BELOW', 260, 162, 1, PALETTE.muted, 'center');

  return c.toPngBuffer();
}

/**
 * Renders a dark-slate visual Math verification card.
 */
function renderMathChallengeCard(question, { attemptsLeft = 3, maxAttempts = 3 } = {}) {
  const c = new PixelCanvas(520, 190, PALETTE.bg);
  c.fillRoundedRect(14, 14, 492, 162, 14, PALETTE.panel);
  c.strokeRoundedRect(14, 14, 492, 162, 14, 2, PALETTE.border);

  c.fillCircle(38, 38, 6, PALETTE.cyan);
  c.drawText('MATH VERIFICATION', 54, 31, 2, PALETTE.text, 'left');
  c.drawText(`TRIES: ${attemptsLeft}/${maxAttempts}`, 484, 31, 2, PALETTE.muted, 'right');

  c.fillRoundedRect(32, 62, 456, 78, 12, PALETTE.box);
  c.strokeRoundedRect(32, 62, 456, 78, 12, 2, '#334155');

  for (let i = 0; i < 4; i++) {
    c.drawThickLine(
      crypto.randomInt(40, 200),
      crypto.randomInt(68, 134),
      crypto.randomInt(300, 480),
      crypto.randomInt(68, 134),
      2,
      '#334155',
      120
    );
  }

  const expr = `${String(question || '5 + 5').replace(/×/g, 'X').replace(/−/g, '-')} = ?`;
  c.drawText(expr, 260, 86, 4, PALETTE.cyan, 'center');

  c.drawText('SOLVE THE EQUATION TO UNLOCK SERVER ACCESS', 260, 152, 1, PALETTE.muted, 'center');
  return c.toPngBuffer();
}

/**
 * Renders an "ACCESS GRANTED" visual verification pass card.
 */
function renderVerifiedPassCard({ username = 'MEMBER', serverName = 'SERVER' } = {}) {
  const c = new PixelCanvas(520, 160, PALETTE.bg);
  c.fillRoundedRect(14, 14, 492, 132, 14, PALETTE.panel);
  c.strokeRoundedRect(14, 14, 492, 132, 14, 2, PALETTE.emerald);

  // Left emerald checkmark badge
  c.fillCircle(76, 80, 34, PALETTE.emeraldDark);
  c.strokeCircle(76, 80, 34, 4, PALETTE.emerald);
  c.drawThickLine(60, 81, 71, 93, 6, '#FFFFFF');
  c.drawThickLine(71, 93, 94, 67, 6, '#FFFFFF');

  const safeUser = String(username || 'MEMBER').replace(/[^a-zA-Z0-9 _.-]/g, '').slice(0, 18) || 'MEMBER';
  const safeServer = String(serverName || 'SERVER').replace(/[^a-zA-Z0-9 _.-]/g, '').slice(0, 22) || 'SERVER';

  c.drawText('ACCESS GRANTED', 132, 38, 3, PALETTE.emerald, 'left');
  c.drawText(safeUser, 132, 74, 3, PALETTE.text, 'left');
  c.drawText(`VERIFIED IN ${safeServer}`, 132, 112, 1, PALETTE.muted, 'left');

  return c.toPngBuffer();
}

module.exports = {
  renderCaptchaCard,
  renderMathChallengeCard,
  renderVerifiedPassCard,
};
