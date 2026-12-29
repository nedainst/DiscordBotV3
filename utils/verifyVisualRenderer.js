const crypto = require('crypto');
const { AttachmentBuilder } = require('discord.js');
const { PixelCanvas } = require('./games/pixelCanvas.js');

const TEXT_WHITE = '#F8FAFC';
const TEXT_SOFT = '#CBD5E1';
const TEXT_MUTED = '#94A3B8';
const EMERALD = '#22C55E';
const EMERALD_LIGHT = '#4ADE80';
const CYAN = '#38BDF8';

const CHAR_COLORS = ['#F8FAFC', '#38BDF8', '#4ADE80', '#FBBF24', '#C084FC'];

const MODE_BADGE_TEXT = {
  image: 'IMAGE CAPTCHA',
  emoji: 'EMOJI MATCH',
  math: 'MATH CHECK',
  text: 'CODE CHECK',
  direct: '1-CLICK VERIFY',
  rules: 'RULES CONSENT',
  manual: 'STAFF REVIEW',
};

function cleanAscii(str, maxLen = 26) {
  const s = String(str || '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
  if (!s) return 'SERVER';
  return s.length > maxLen ? `${s.slice(0, maxLen - 2)}..` : s;
}

function drawShieldEmblem(canvas, cx, cy, accentHex) {
  canvas.fillRadialGlow(cx, cy, 76, accentHex, 95);
  canvas.fillCircle(cx, cy, 52, '#0B1220', 225);
  canvas.strokeCircle(cx, cy, 52, 2, accentHex, 195);
  canvas.strokeCircle(cx, cy, 44, 1, '#FFFFFF', 40);

  // Geometric Shield silhouette
  const shieldOuter = [
    [cx, cy - 30],
    [cx + 26, cy - 20],
    [cx + 24, cy + 4],
    [cx, cy + 30],
    [cx - 24, cy + 4],
    [cx - 26, cy - 20],
  ];
  const shieldInner = [
    [cx, cy - 24],
    [cx + 20, cy - 16],
    [cx + 18, cy + 2],
    [cx, cy + 23],
    [cx - 18, cy + 2],
    [cx - 20, cy - 16],
  ];
  canvas.fillPolygon(shieldOuter, accentHex, 240);
  canvas.fillPolygon(shieldInner, '#0F1B2E', 235);

  // Crisp white checkmark inside shield
  canvas.drawThickLine(cx - 10, cy + 1, cx - 2, cy + 10, 4.2, '#FFFFFF');
  canvas.drawThickLine(cx - 2, cy + 10, cx + 13, cy - 8, 4.2, '#FFFFFF');
}

/**
 * Minimalist Security Gateway Banner for the live Verification Panel.
 */
function renderVerifyBannerCard({ serverName = 'SERVER', mode = 'image', minAgeDays = 0, accentHex = EMERALD } = {}) {
  const w = 760;
  const h = 215;
  const canvas = new PixelCanvas(w, h, '#070B13');

  canvas.fillLinearGradientRect(12, 12, w - 24, h - 24, 20, '#111A2D', '#0A0F1A', 135);
  canvas.fillRadialGlow(108, h / 2, 165, accentHex, 55);
  canvas.fillRadialGlow(w - 100, 45, 145, CYAN, 30);
  canvas.strokeRoundedRect(12, 12, w - 24, h - 24, 20, 1.8, accentHex, 155);

  // Left Shield Emblem
  drawShieldEmblem(canvas, 108, h / 2, accentHex);

  // Right Typography Stack
  const rx = 190;
  canvas.drawFontText('SECURITY GATEWAY  •  VERIFICATION', rx, 44, 13, accentHex, 'left');

  const safeServer = cleanAscii(serverName, 24);
  canvas.drawFontText(safeServer, rx, 68, safeServer.length > 18 ? 27 : 32, TEXT_WHITE, 'left');

  canvas.drawFontText('Selesaikan verifikasi singkat untuk membuka akses penuh server.', rx, 112, 14, TEXT_MUTED, 'left');

  // Subtle status pills row
  const pillY = 144;
  const modeLabel = MODE_BADGE_TEXT[mode] || 'SECURITY CHECK';

  canvas.drawGlassPanel(rx, pillY, 152, 30, 8, '#0D1729', accentHex, 200);
  canvas.fillCircle(rx + 16, pillY + 15, 4, accentHex);
  canvas.drawFontText(modeLabel, rx + 28, pillY + 9, 12, TEXT_SOFT, 'left');

  canvas.drawGlassPanel(rx + 164, pillY, 138, 30, 8, '#0D1729', CYAN, 200);
  canvas.fillCircle(rx + 180, pillY + 15, 4, CYAN);
  canvas.drawFontText('ANTI-BOT AKTIF', rx + 192, pillY + 9, 12, TEXT_SOFT, 'left');

  if (minAgeDays > 0) {
    canvas.drawGlassPanel(rx + 314, pillY, 142, 30, 8, '#0D1729', '#F59E0B', 200);
    canvas.fillCircle(rx + 330, pillY + 15, 4, '#F59E0B');
    canvas.drawFontText(`MIN ${minAgeDays} HARI`, rx + 342, pillY + 9, 12, TEXT_SOFT, 'left');
  }

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'verify-banner.png' });
}

/**
 * Renders a modern dark-slate anti-OCR security captcha PNG.
 */
function renderCaptchaCard(code, { attemptsLeft = 3, maxAttempts = 3 } = {}) {
  const w = 560;
  const h = 215;
  const c = new PixelCanvas(w, h, '#070B13');

  c.fillLinearGradientRect(12, 12, w - 24, h - 24, 18, '#121C30', '#0A0F1B', 140);
  c.fillRadialGlow(w / 2, 112, 180, EMERALD, 35);
  c.strokeRoundedRect(12, 12, w - 24, h - 24, 18, 1.8, '#2B3B58', 210);

  // Header
  c.fillCircle(38, 38, 5, EMERALD);
  c.drawFontText('SECURITY CAPTCHA', 52, 30, 16, TEXT_WHITE, 'left');
  c.drawFontText(`PERCOBAAN: ${attemptsLeft}/${maxAttempts}`, w - 34, 31, 13, TEXT_MUTED, 'right');

  // Glass inner code box
  c.drawGlassPanel(30, 62, w - 60, 96, 14, '#0B1221', '#475569', 230);

  // Subtle background interference lines (anti-OCR, still crisp for humans)
  for (let i = 0; i < 6; i++) {
    const x1 = crypto.randomInt(42, 260);
    const y1 = crypto.randomInt(70, 150);
    const x2 = crypto.randomInt(290, w - 42);
    const y2 = crypto.randomInt(70, 150);
    c.drawThickLine(x1, y1, x2, y2, 1.8, '#334155', 145);
  }

  for (let i = 0; i < 36; i++) {
    c.fillCircle(crypto.randomInt(40, w - 40), crypto.randomInt(70, 150), 1.8, '#475569', 115);
  }

  // Crisp Poppins Bold characters with subtle vertical jitter
  const chars = String(code || 'ABCDEF').toUpperCase().split('');
  const stepX = Math.floor(410 / Math.max(1, chars.length));
  const startX = Math.round(w / 2 - ((chars.length - 1) * stepX) / 2);

  chars.forEach((ch, idx) => {
    const jitterY = crypto.randomInt(-8, 9);
    const color = CHAR_COLORS[idx % CHAR_COLORS.length];
    const cx = startX + idx * stepX;
    const cy = 90 + jitterY;
    c.drawFontText(ch, cx + 2, cy + 2, 46, '#050810', 'center');
    c.drawFontText(ch, cx, cy, 46, color, 'center');
  });

  c.drawFontText('KETIK KODE DI ATAS MELALUI TOMBOL JAWAB', w / 2, 174, 12, TEXT_MUTED, 'center');
  return c.toPngBuffer();
}

/**
 * Renders a modern visual Math verification card.
 */
function renderMathChallengeCard(question, { attemptsLeft = 3, maxAttempts = 3 } = {}) {
  const w = 560;
  const h = 205;
  const c = new PixelCanvas(w, h, '#070B13');

  c.fillLinearGradientRect(12, 12, w - 24, h - 24, 18, '#121C30', '#0A0F1B', 140);
  c.fillRadialGlow(w / 2, 108, 175, CYAN, 40);
  c.strokeRoundedRect(12, 12, w - 24, h - 24, 18, 1.8, '#2B3B58', 210);

  c.fillCircle(38, 38, 5, CYAN);
  c.drawFontText('MATH VERIFICATION', 52, 30, 16, TEXT_WHITE, 'left');
  c.drawFontText(`PERCOBAAN: ${attemptsLeft}/${maxAttempts}`, w - 34, 31, 13, TEXT_MUTED, 'right');

  c.drawGlassPanel(30, 62, w - 60, 88, 14, '#0B1221', CYAN, 230);

  for (let i = 0; i < 4; i++) {
    c.drawThickLine(
      crypto.randomInt(44, 220),
      crypto.randomInt(70, 140),
      crypto.randomInt(310, w - 44),
      crypto.randomInt(70, 140),
      1.6,
      '#334155',
      115
    );
  }

  const expr = `${String(question || '5 + 5').replace(/×/g, 'x').replace(/−/g, '-')} = ?`;
  c.drawFontText(expr, w / 2, 87, 40, CYAN, 'center');

  c.drawFontText('JAWAB HITUNGAN DI ATAS UNTUK MEMBUKA AKSES SERVER', w / 2, 166, 12, TEXT_MUTED, 'center');
  return c.toPngBuffer();
}

/**
 * Renders a sleek "ACCESS GRANTED" visual verification pass card.
 */
function renderVerifiedPassCard({ username = 'MEMBER', serverName = 'SERVER' } = {}) {
  const w = 560;
  const h = 175;
  const c = new PixelCanvas(w, h, '#070B13');

  c.fillLinearGradientRect(12, 12, w - 24, h - 24, 18, '#0D241C', '#0A101C', 135);
  c.fillRadialGlow(88, h / 2, 130, EMERALD, 65);
  c.strokeRoundedRect(12, 12, w - 24, h - 24, 18, 2, EMERALD, 210);

  // Glowing emerald checkmark medallion
  c.fillCircle(88, h / 2, 40, '#0D2E20', 240);
  c.strokeCircle(88, h / 2, 40, 3, EMERALD_LIGHT);
  c.drawThickLine(70, h / 2 + 2, 83, h / 2 + 15, 5.5, '#FFFFFF');
  c.drawThickLine(83, h / 2 + 15, 108, h / 2 - 13, 5.5, '#FFFFFF');

  const safeUser = cleanAscii(username, 20);
  const safeServer = cleanAscii(serverName, 24);

  c.drawFontText('ACCESS GRANTED', 150, 40, 15, EMERALD_LIGHT, 'left');
  c.drawFontText(safeUser, 150, 68, 28, TEXT_WHITE, 'left');
  c.drawFontText(`TERVERIFIKASI DI ${safeServer.toUpperCase()}`, 150, 114, 13, TEXT_MUTED, 'left');

  return c.toPngBuffer();
}

module.exports = {
  renderVerifyBannerCard,
  renderCaptchaCard,
  renderMathChallengeCard,
  renderVerifiedPassCard,
};
