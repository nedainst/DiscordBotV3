const { AttachmentBuilder } = require('discord.js');
const { PixelCanvas } = require('../games/pixelCanvas.js');

const BG_DARK = '#0B101C';
const CARD_BG = '#131B2E';
const PANEL_BG = '#1A243B';
const BORDER_SUBTLE = '#263554';
const TEXT_WHITE = '#F8FAFC';
const TEXT_MUTED = '#94A3B8';

function cleanLabel(str, maxLen = 22) {
  const s = String(str || '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
  if (!s) return 'Player';
  return s.length > maxLen ? `${s.slice(0, maxLen - 2)}..` : s;
}

function drawHeart(canvas, cx, cy, size, hex) {
  const r = size * 0.28;
  canvas.fillCircle(cx - r * 0.85, cy - r * 0.4, r, hex);
  canvas.fillCircle(cx + r * 0.85, cy - r * 0.4, r, hex);
  canvas.fillDiamond(cx, cy + r * 0.35, r * 1.65, r * 1.45, hex);
}

function renderShipCard({ name1, name2, shipName, percent, tierLabel, colorHex = '#EC4899' }) {
  const w = 680;
  const h = 270;
  const canvas = new PixelCanvas(w, h, BG_DARK);

  canvas.fillRoundedRect(14, 14, w - 28, h - 28, 18, CARD_BG);
  canvas.strokeRoundedRect(14, 14, w - 28, h - 28, 18, 2, colorHex);

  // Decorative glow behind center heart
  canvas.fillCircle(w / 2, 108, 62, colorHex, 30);
  canvas.strokeCircle(w / 2, 108, 52, 2, colorHex, 90);

  // Header
  canvas.drawFontText('COMPATIBILITY SHIP METER', w / 2, 28, 16, TEXT_MUTED, 'center');

  // Left & Right user cards
  canvas.fillRoundedRect(34, 68, 224, 72, 12, PANEL_BG);
  canvas.strokeRoundedRect(34, 68, 224, 72, 12, 1.5, BORDER_SUBTLE);
  canvas.drawFontText(cleanLabel(name1, 14), 146, 94, 21, TEXT_WHITE, 'center');

  canvas.fillRoundedRect(w - 258, 68, 224, 72, 12, PANEL_BG);
  canvas.strokeRoundedRect(w - 258, 68, 224, 72, 12, 1.5, BORDER_SUBTLE);
  canvas.drawFontText(cleanLabel(name2, 14), w - 146, 94, 21, TEXT_WHITE, 'center');

  // Center heart + percentage
  drawHeart(canvas, w / 2, 92, 46, colorHex);
  canvas.drawFontText(`${percent}%`, w / 2, 118, 30, TEXT_WHITE, 'center');

  // Progress bar
  const barX = 48;
  const barY = 168;
  const barW = w - 96;
  const barH = 22;
  canvas.fillRoundedRect(barX, barY, barW, barH, 11, '#0C1322');
  canvas.strokeRoundedRect(barX, barY, barW, barH, 11, 1.5, BORDER_SUBTLE);
  const fillW = Math.max(22, Math.round((barW * Math.max(0, Math.min(100, percent))) / 100));
  canvas.fillRoundedRect(barX, barY, fillW, barH, 11, colorHex);

  // Footer pills: Ship Name & Tier Verdict
  canvas.fillRoundedRect(48, 206, 260, 34, 8, PANEL_BG);
  canvas.drawFontText(`SHIP: ${cleanLabel(shipName, 16).toUpperCase()}`, 178, 216, 15, '#F9A8D4', 'center');

  canvas.fillRoundedRect(326, 206, 306, 34, 8, colorHex, 55);
  canvas.strokeRoundedRect(326, 206, 306, 34, 8, 1.5, colorHex);
  canvas.drawFontText(cleanLabel(tierLabel, 24).toUpperCase(), 479, 216, 15, TEXT_WHITE, 'center');

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'ship-card.png' });
}

function renderKhodamCard({ username, khodamName, rarity, power, element, auraColor = '#A855F7' }) {
  const w = 680;
  const h = 285;
  const canvas = new PixelCanvas(w, h, BG_DARK);

  canvas.fillRoundedRect(14, 14, w - 28, h - 28, 18, CARD_BG);
  canvas.strokeRoundedRect(14, 14, w - 28, h - 28, 18, 2.5, auraColor);

  // Top header & Rarity badge
  canvas.fillRoundedRect(28, 26, w - 56, 40, 10, '#0D1424');
  canvas.drawFontText(`KHODAM PENDAMPING: ${cleanLabel(username, 16).toUpperCase()}`, 44, 38, 16, TEXT_MUTED, 'left');

  const rarityW = 128;
  canvas.fillRoundedRect(w - 36 - rarityW, 32, rarityW, 28, 7, auraColor);
  canvas.drawFontText(cleanLabel(rarity, 12).toUpperCase(), w - 36 - rarityW / 2, 39, 14, '#090D16', 'center');

  // Mystic Emblem on left
  const ex = 112;
  const ey = 152;
  canvas.fillCircle(ex, ey, 58, auraColor, 35);
  canvas.strokeCircle(ex, ey, 54, 2.5, auraColor, 180);
  canvas.strokeCircle(ex, ey, 40, 1.5, '#F8FAFC', 90);
  canvas.fillDiamond(ex, ey, 26, 26, auraColor, 220);
  canvas.fillDiamond(ex, ey, 14, 14, '#F8FAFC', 235);

  // Khodam Name & Details on right
  const rx = 196;
  canvas.drawFontText('ENTITAS TERDETEKSI', rx, 86, 13, auraColor, 'left');
  const displayName = cleanLabel(khodamName, 26);
  const nameSize = displayName.length > 20 ? 22 : 27;
  canvas.drawFontText(displayName, rx, 108, nameSize, TEXT_WHITE, 'left');

  // Power bar
  const pBarW = 440;
  const pRatio = Math.max(0.08, Math.min(1, power / 9999));
  canvas.drawFontText(`POWER LEVEL: ${power.toLocaleString('en-US')} / 9,999`, rx, 152, 14, TEXT_MUTED, 'left');
  canvas.fillRoundedRect(rx, 174, pBarW, 18, 9, '#0C1322');
  canvas.strokeRoundedRect(rx, 174, pBarW, 18, 9, 1.5, BORDER_SUBTLE);
  canvas.fillRoundedRect(rx, 174, Math.round(pBarW * pRatio), 18, 9, auraColor);

  // Element & Aura badges
  canvas.fillRoundedRect(rx, 208, 210, 36, 9, PANEL_BG);
  canvas.strokeRoundedRect(rx, 208, 210, 36, 9, 1.5, BORDER_SUBTLE);
  canvas.drawFontText(`ELEMEN: ${cleanLabel(element, 12).toUpperCase()}`, rx + 105, 219, 14, TEXT_WHITE, 'center');

  canvas.fillRoundedRect(rx + 226, 208, 214, 36, 9, PANEL_BG);
  canvas.strokeRoundedRect(rx + 226, 208, 214, 36, 9, 1.5, auraColor);
  canvas.drawFontText(`TIER: ${cleanLabel(rarity, 12).toUpperCase()}`, rx + 333, 219, 14, auraColor, 'center');

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'khodam-card.png' });
}

function renderFortuneCard({ username, luckPercent, luckyNumber, luckyColorName, luckyColorHex, moodLabel, dateStr }) {
  const w = 680;
  const h = 270;
  const canvas = new PixelCanvas(w, h, BG_DARK);

  const accent = '#F59E0B';
  canvas.fillRoundedRect(14, 14, w - 28, h - 28, 18, CARD_BG);
  canvas.strokeRoundedRect(14, 14, w - 28, h - 28, 18, 2, accent);

  // Top Header
  canvas.fillRoundedRect(28, 26, w - 56, 38, 10, '#0D1424');
  canvas.drawFontText(`RAMALAN HOKI: ${cleanLabel(username, 16).toUpperCase()}`, 44, 37, 16, accent, 'left');
  canvas.drawFontText(cleanLabel(dateStr, 14), w - 44, 38, 14, TEXT_MUTED, 'right');

  // Left circular luck gauge
  const cx = 122;
  const cy = 156;
  const gaugeCol = luckPercent >= 75 ? '#22C55E' : luckPercent >= 45 ? '#F59E0B' : '#EF4444';
  canvas.fillCircle(cx, cy, 62, gaugeCol, 28);
  canvas.strokeCircle(cx, cy, 56, 6, '#1E293B');
  canvas.strokeCircle(cx, cy, 56, 4, gaugeCol);
  canvas.drawFontText(`${luckPercent}%`, cx, cy - 18, 30, TEXT_WHITE, 'center');
  canvas.drawFontText('HOKI', cx, cy + 16, 13, gaugeCol, 'center');

  // Right stats grid (3 clean tiles)
  const gx = 214;
  canvas.fillRoundedRect(gx, 82, 208, 72, 12, PANEL_BG);
  canvas.strokeRoundedRect(gx, 82, 208, 72, 12, 1.5, BORDER_SUBTLE);
  canvas.drawFontText('ANGKA KEBERUNTUNGAN', gx + 104, 94, 12, TEXT_MUTED, 'center');
  canvas.drawFontText(`#${luckyNumber}`, gx + 104, 115, 28, accent, 'center');

  canvas.fillRoundedRect(gx + 224, 82, 212, 72, 12, PANEL_BG);
  canvas.strokeRoundedRect(gx + 224, 82, 212, 72, 12, 1.5, luckyColorHex || accent);
  canvas.drawFontText('WARNA PEMBAWA HOKI', gx + 330, 94, 12, TEXT_MUTED, 'center');
  canvas.fillCircle(gx + 258, 128, 11, luckyColorHex || accent);
  canvas.drawFontText(cleanLabel(luckyColorName, 12).toUpperCase(), gx + 280, 119, 18, TEXT_WHITE, 'left');

  // Bottom Mood banner
  canvas.fillRoundedRect(gx, 170, 436, 62, 12, PANEL_BG);
  canvas.strokeRoundedRect(gx, 170, 436, 62, 12, 1.5, BORDER_SUBTLE);
  canvas.drawFontText('VIBE & MOOD HARI INI', gx + 218, 181, 12, TEXT_MUTED, 'center');
  canvas.drawFontText(cleanLabel(moodLabel, 28).toUpperCase(), gx + 218, 201, 20, '#38BDF8', 'center');

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'fortune-card.png' });
}

module.exports = {
  renderShipCard,
  renderKhodamCard,
  renderFortuneCard,
};
