const { AttachmentBuilder } = require('discord.js');
const { PixelCanvas } = require('../games/pixelCanvas.js');

const TEXT_WHITE = '#F8FAFC';
const TEXT_SOFT = '#CBD5E1';
const TEXT_MUTED = '#94A3B8';

function cleanLabel(str, maxLen = 22) {
  const s = String(str || '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
  if (!s) return 'Player';
  return s.length > maxLen ? `${s.slice(0, maxLen - 2)}..` : s;
}

function drawGlossyHeart(canvas, cx, cy, size, hex) {
  const r = size * 0.29;
  canvas.fillCircle(cx - r * 0.82, cy - r * 0.35, r, hex);
  canvas.fillCircle(cx + r * 0.82, cy - r * 0.35, r, hex);
  canvas.fillPolygon(
    [
      [cx - r * 1.66, cy - r * 0.05],
      [cx + r * 1.66, cy - r * 0.05],
      [cx, cy + r * 1.85],
    ],
    hex
  );
  // Glossy specular shine on upper-left lobe
  canvas.fillEllipse(cx - r * 0.9, cy - r * 0.55, r * 0.35, r * 0.22, '#FFFFFF', 120);
}

// ==========================================
// 1. NEON ROMANCE SHIP CARD
// ==========================================
function renderShipCard({ name1, name2, shipName, percent, tierLabel, colorHex = '#EC4899' }) {
  const w = 740;
  const h = 310;
  const canvas = new PixelCanvas(w, h, '#0B0714');

  // Velvet plum-to-midnight gradient
  canvas.fillLinearGradientRect(12, 12, w - 24, h - 24, 22, '#240C2E', '#0D0E21', 135);
  canvas.fillRadialGlow(w / 2, 120, 175, colorHex, 85);
  canvas.fillRadialGlow(120, 260, 140, '#8B5CF6', 40);
  canvas.fillRadialGlow(w - 120, 260, 140, '#F43F5E', 40);
  canvas.strokeRoundedRect(12, 12, w - 24, h - 24, 22, 2.2, colorHex, 200);

  // Floating romantic bokeh & mini hearts
  for (const [bx, by, br] of [[78, 56, 12], [662, 62, 15], [58, 250, 10], [685, 240, 13]]) {
    canvas.fillCircle(bx, by, br, colorHex, 28);
  }
  canvas.drawStar(272, 68, 6, 2, 4, '#F9A8D4', 210);
  canvas.drawStar(468, 72, 7, 2.4, 4, '#FFFFFF', 190);

  // Header
  canvas.drawFontText('COMPATIBILITY SHIP METER', w / 2, 30, 15, '#F9A8D4', 'center');

  // Left & Right glass user plaques
  canvas.drawGlassPanel(36, 74, 232, 84, 16, '#17102B', colorHex, 200);
  canvas.drawFontText('PARTNER 01', 152, 90, 11, TEXT_MUTED, 'center');
  canvas.drawFontText(cleanLabel(name1, 14), 152, 112, 23, TEXT_WHITE, 'center');

  canvas.drawGlassPanel(w - 268, 74, 232, 84, 16, '#17102B', colorHex, 200);
  canvas.drawFontText('PARTNER 02', w - 152, 90, 11, TEXT_MUTED, 'center');
  canvas.drawFontText(cleanLabel(name2, 14), w - 152, 112, 23, TEXT_WHITE, 'center');

  // Center Glowing Heart Medallion + Percentage
  canvas.fillCircle(w / 2, 116, 62, '#140920', 225);
  canvas.strokeCircle(w / 2, 116, 62, 2.5, colorHex, 210);
  canvas.strokeCircle(w / 2, 116, 54, 1, '#FFFFFF', 55);
  drawGlossyHeart(canvas, w / 2, 98, 46, colorHex);
  canvas.drawFontText(`${percent}%`, w / 2, 128, 30, TEXT_WHITE, 'center');

  // Smooth Neon Gradient Progress Bar
  const barX = 48;
  const barY = 194;
  const barW = w - 96;
  const barH = 24;
  canvas.fillRoundedRect(barX, barY, barW, barH, 12, '#0A0714', 240);
  canvas.strokeRoundedRect(barX, barY, barW, barH, 12, 1.5, '#FFFFFF', 40);
  const fillW = Math.max(24, Math.round((barW * Math.max(0, Math.min(100, percent))) / 100));
  canvas.fillLinearGradientRect(barX, barY, fillW, barH, 12, '#A855F7', colorHex, 0);
  canvas.fillRoundedRect(barX + 4, barY + 3, Math.max(8, fillW - 8), 7, 4, '#FFFFFF', 65);
  // Glowing orb at tip of bar
  canvas.fillRadialGlow(barX + fillW - 10, barY + barH / 2, 22, colorHex, 140);

  // Bottom pills
  canvas.drawGlassPanel(48, 236, 290, 42, 11, '#16102A', '#F9A8D4', 200);
  canvas.drawFontText(`SHIP: ${cleanLabel(shipName, 16).toUpperCase()}`, 193, 249, 16, '#F9A8D4', 'center');

  canvas.fillLinearGradientRect(354, 236, 338, 42, 11, colorHex, '#F43F5E', 15, 220);
  canvas.drawFontText(cleanLabel(tierLabel, 24).toUpperCase(), 523, 249, 16, TEXT_WHITE, 'center');

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'ship-card.png' });
}

// ==========================================
// 2. HOLOGRAPHIC KHODAM TRADING CARD
// ==========================================
function drawArcaneEmblem(canvas, cx, cy, auraColor) {
  canvas.fillRadialGlow(cx, cy, 88, auraColor, 130);
  canvas.fillCircle(cx, cy, 62, '#0D0B1A', 220);
  canvas.strokeCircle(cx, cy, 62, 2.5, auraColor, 220);
  canvas.strokeCircle(cx, cy, 50, 1.2, '#FFFFFF', 70);

  // Sacred geometry 6-point star (two overlapping triangles)
  const r = 42;
  const triUp = [0, 1, 2].map((i) => {
    const a = ((i * 120 - 90) * Math.PI) / 180;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
  const triDn = [0, 1, 2].map((i) => {
    const a = ((i * 120 + 90) * Math.PI) / 180;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
  for (let i = 0; i < 3; i++) {
    const n = (i + 1) % 3;
    canvas.drawThickLine(triUp[i][0], triUp[i][1], triUp[n][0], triUp[n][1], 2.2, auraColor, 200);
    canvas.drawThickLine(triDn[i][0], triDn[i][1], triDn[n][0], triDn[n][1], 2.2, auraColor, 200);
  }

  // Radiant core crystal
  canvas.drawStar(cx, cy, 24, 10, 4, auraColor, 245);
  canvas.drawStar(cx, cy, 13, 5, 4, '#FFFFFF', 240);
}

function renderKhodamCard({ username, khodamName, rarity, power, element, auraColor = '#A855F7' }) {
  const w = 740;
  const h = 320;
  const canvas = new PixelCanvas(w, h, '#080712');

  // Deep mystic gradient + holographic diagonal foil band
  canvas.fillLinearGradientRect(12, 12, w - 24, h - 24, 22, '#17112B', '#090C19', 135);
  canvas.fillPolygon([[440, 14], [520, 14], [380, h - 14], [300, h - 14]], auraColor, 18);
  canvas.fillPolygon([[540, 14], [575, 14], [435, h - 14], [400, h - 14]], '#FFFFFF', 12);
  canvas.fillRadialGlow(124, 175, 180, auraColor, 65);
  canvas.strokeRoundedRect(12, 12, w - 24, h - 24, 22, 2.5, auraColor, 215);

  // Header glass strip
  canvas.drawGlassPanel(28, 26, w - 56, 42, 12, '#0E0B1E', auraColor, 195);
  canvas.drawFontText(`KHODAM PENDAMPING  •  ${cleanLabel(username, 16).toUpperCase()}`, 46, 39, 15, TEXT_SOFT, 'left');

  const rarity2 = rarity === 'MYTHIC' ? '#FDE047' : rarity === 'LEGENDARY' ? '#FB923C' : auraColor;
  const rarityW = 144;
  canvas.fillLinearGradientRect(w - 36 - rarityW, 33, rarityW, 28, 8, auraColor, rarity2, 15);
  canvas.drawFontText(cleanLabel(rarity, 12).toUpperCase(), w - 36 - rarityW / 2, 40, 13, '#090D16', 'center');

  // Left Arcane Magic Circle Emblem
  drawArcaneEmblem(canvas, 124, 178, auraColor);
  canvas.drawStar(64, 118, 7, 2.5, 4, '#FEF08A', 220);
  canvas.drawStar(182, 232, 6, 2, 4, '#FFFFFF', 200);

  // Right Entity Details
  const rx = 224;
  const rw = 480;
  canvas.drawFontText('ENTITAS SPIRITUAL TERDETEKSI', rx, 86, 13, auraColor, 'left');
  const displayName = cleanLabel(khodamName, 26);
  canvas.drawFontText(displayName, rx, 110, displayName.length > 20 ? 24 : 30, TEXT_WHITE, 'left');

  // Glossy Power Bar
  const pRatio = Math.max(0.08, Math.min(1, power / 9999));
  canvas.drawFontText('POWER LEVEL', rx, 160, 13, TEXT_MUTED, 'left');
  canvas.drawFontText(`${power.toLocaleString('en-US')} / 9,999`, rx + rw, 160, 14, TEXT_WHITE, 'right');

  canvas.fillRoundedRect(rx, 182, rw, 20, 10, '#090814', 240);
  canvas.strokeRoundedRect(rx, 182, rw, 20, 10, 1.4, '#FFFFFF', 40);
  const fw = Math.max(20, Math.round(rw * pRatio));
  canvas.fillLinearGradientRect(rx, 182, fw, 20, 10, auraColor, rarity2, 0);
  canvas.fillRoundedRect(rx + 4, 185, Math.max(6, fw - 8), 6, 3, '#FFFFFF', 65);

  // Bottom Element & Tier glass cards
  canvas.drawGlassPanel(rx, 224, 232, 54, 12, '#120F24', '#FFFFFF', 200);
  canvas.drawFontText('ELEMEN AURA', rx + 116, 234, 11, TEXT_MUTED, 'center');
  canvas.drawFontText(cleanLabel(element, 14).toUpperCase(), rx + 116, 252, 17, TEXT_WHITE, 'center');

  canvas.drawGlassPanel(rx + 248, 224, 232, 54, 12, '#120F24', auraColor, 200);
  canvas.drawFontText('RARITY TIER', rx + 364, 234, 11, TEXT_MUTED, 'center');
  canvas.drawFontText(cleanLabel(rarity, 14).toUpperCase(), rx + 364, 252, 17, auraColor, 'center');

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'khodam-card.png' });
}

// ==========================================
// 3. CELESTIAL TAROT FORTUNE CARD
// ==========================================
function renderFortuneCard({ username, luckPercent, luckyNumber, luckyColorName, luckyColorHex, moodLabel, dateStr }) {
  const w = 740;
  const h = 310;
  const canvas = new PixelCanvas(w, h, '#060A18');

  const accent = '#F59E0B';
  // Cosmic midnight-to-indigo gradient
  canvas.fillLinearGradientRect(12, 12, w - 24, h - 24, 22, '#0F1738', '#080D1F', 145);
  canvas.fillRadialGlow(130, 176, 170, '#F59E0B', 50);
  canvas.fillRadialGlow(w - 110, 110, 160, luckyColorHex || '#38BDF8', 45);
  canvas.strokeRoundedRect(12, 12, w - 24, h - 24, 22, 2.2, accent, 195);

  // Subtle constellation lines & stars in background
  const stars = [[620, 74], [665, 92], [690, 62], [645, 125], [220, 275], [270, 286]];
  canvas.drawThickLine(620, 74, 665, 92, 1, '#FFFFFF', 35);
  canvas.drawThickLine(665, 92, 690, 62, 1, '#FFFFFF', 35);
  canvas.drawThickLine(665, 92, 645, 125, 1, '#FFFFFF', 35);
  for (const [sx, sy] of stars) {
    canvas.drawStar(sx, sy, 5, 1.8, 4, '#FEF08A', 150);
  }

  // Header glass bar
  canvas.drawGlassPanel(28, 26, w - 56, 42, 12, '#0B112A', accent, 195);
  canvas.drawFontText(`RAMALAN HOKI HARIAN  •  ${cleanLabel(username, 16).toUpperCase()}`, 46, 39, 15, '#FDE047', 'left');
  canvas.drawFontText(cleanLabel(dateStr, 14), w - 46, 40, 14, TEXT_MUTED, 'right');

  // Left True Arc-Progress Circular Luck Gauge!
  const cx = 132;
  const cy = 180;
  const gaugeCol = luckPercent >= 75 ? '#4ADE80' : luckPercent >= 45 ? '#FBBF24' : '#F87171';
  canvas.fillCircle(cx, cy, 68, '#0A0F24', 225);
  canvas.strokeCircle(cx, cy, 58, 10, '#1E293B', 220);
  const sweepDeg = Math.max(12, Math.round((luckPercent / 100) * 360));
  canvas.strokeArc(cx, cy, 58, 10, -90, -90 + sweepDeg, gaugeCol, 255);
  canvas.drawFontText(`${luckPercent}%`, cx, cy - 20, 32, TEXT_WHITE, 'center');
  canvas.drawFontText('TINGKAT HOKI', cx, cy + 16, 11, gaugeCol, 'center');

  // Right Grid Cards
  const gx = 232;
  const gw = 472;
  const halfW = 228;

  canvas.drawGlassPanel(gx, 86, halfW, 92, 14, '#111936', '#FBBF24', 200);
  canvas.fillRoundedRect(gx + 24, 88, halfW - 48, 3, 1.5, '#FBBF24');
  canvas.drawFontText('ANGKA KEBERUNTUNGAN', gx + halfW / 2, 102, 12, TEXT_MUTED, 'center');
  canvas.drawFontText(`#${luckyNumber}`, gx + halfW / 2, 126, 34, '#FBBF24', 'center');

  canvas.drawGlassPanel(gx + halfW + 16, 86, halfW, 92, 14, '#111936', luckyColorHex || accent, 200);
  canvas.fillRoundedRect(gx + halfW + 40, 88, halfW - 48, 3, 1.5, luckyColorHex || accent);
  canvas.drawFontText('WARNA PEMBAWA HOKI', gx + halfW + 16 + halfW / 2, 102, 12, TEXT_MUTED, 'center');
  canvas.fillRadialGlow(gx + halfW + 52, 144, 22, luckyColorHex || accent, 120);
  canvas.fillCircle(gx + halfW + 52, 144, 13, luckyColorHex || accent);
  canvas.strokeCircle(gx + halfW + 52, 144, 13, 2, '#FFFFFF', 150);
  canvas.drawFontText(cleanLabel(luckyColorName, 14).toUpperCase(), gx + halfW + 76, 134, 17, TEXT_WHITE, 'left');

  // Bottom Mood Card
  canvas.drawGlassPanel(gx, 196, gw, 82, 14, '#111936', '#38BDF8', 200);
  canvas.drawFontText('VIBE & MOOD SEMESTA HARI INI', gx + gw / 2, 210, 12, TEXT_MUTED, 'center');
  canvas.drawFontText(cleanLabel(moodLabel, 28).toUpperCase(), gx + gw / 2, 234, 23, '#38BDF8', 'center');

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'fortune-card.png' });
}

module.exports = {
  renderShipCard,
  renderKhodamCard,
  renderFortuneCard,
};
