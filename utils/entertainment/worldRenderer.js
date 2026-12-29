const { AttachmentBuilder } = require('discord.js');
const { PixelCanvas } = require('../games/pixelCanvas.js');

const TEXT_WHITE = '#F8FAFC';
const TEXT_SOFT = '#CBD5E1';
const TEXT_MUTED = '#94A3B8';

function cleanAscii(str, maxLen = 24) {
  const s = String(str || '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
  if (!s) return 'Player';
  return s.length > maxLen ? `${s.slice(0, maxLen - 2)}..` : s;
}

function drawGlossBar(canvas, x, y, w, h, ratio, hex1, hex2, labelLeft, labelRight) {
  const pct = Math.max(0, Math.min(1, ratio));
  if (labelLeft) canvas.drawFontText(labelLeft, x, y, 13, TEXT_SOFT, 'left');
  if (labelRight) canvas.drawFontText(labelRight, x + w, y, 13, TEXT_WHITE, 'right');

  const barY = labelLeft || labelRight ? y + 20 : y;
  canvas.fillRoundedRect(x, barY, w, h, h / 2, '#070C17', 235);
  canvas.strokeRoundedRect(x, barY, w, h, h / 2, 1.2, '#FFFFFF', 32);

  if (pct > 0) {
    const fw = Math.max(h, Math.round(w * pct));
    canvas.fillLinearGradientRect(x, barY, fw, h, h / 2, hex1, hex2, 0, 255);
    // Glossy top sheen on the filled progress bar
    canvas.fillRoundedRect(x + 3, barY + 2, Math.max(4, fw - 6), Math.max(3, Math.round(h * 0.34)), h / 3, '#FFFFFF', 65);
  }
}

// ==========================================
// 1. SPECIES-SPECIFIC PET ILLUSTRATIONS
// ==========================================
function drawPetIllustration(canvas, cx, cy, speciesKey, accentHex) {
  // Multi-layered ambient magic aura
  canvas.fillRadialGlow(cx, cy, 88, accentHex, 115);
  canvas.fillCircle(cx, cy, 66, '#0E1528', 210);
  canvas.strokeCircle(cx, cy, 66, 2.5, accentHex, 200);
  canvas.strokeCircle(cx, cy, 56, 1, '#FFFFFF', 45);

  if (speciesKey === 'dragon') {
    // Dragon wings peeking behind
    canvas.fillPolygon([[cx - 48, cy + 4], [cx - 24, cy - 16], [cx - 20, cy + 20]], '#991B1B', 240);
    canvas.fillPolygon([[cx + 48, cy + 4], [cx + 24, cy - 16], [cx + 20, cy + 20]], '#991B1B', 240);
    // Curved golden horns
    canvas.fillPolygon([[cx - 28, cy - 18], [cx - 38, cy - 48], [cx - 12, cy - 26]], '#FBBF24');
    canvas.fillPolygon([[cx + 28, cy - 18], [cx + 38, cy - 48], [cx + 12, cy - 26]], '#FBBF24');
    // Snout & head
    canvas.fillEllipse(cx, cy, 34, 30, '#EF4444');
    canvas.fillEllipse(cx, cy + 12, 22, 14, '#FCA5A5', 140);
    // Fierce cute eyes
    canvas.fillEllipse(cx - 13, cy - 4, 7, 8, '#FEF08A');
    canvas.fillEllipse(cx + 13, cy - 4, 7, 8, '#FEF08A');
    canvas.fillEllipse(cx - 13, cy - 4, 2.5, 6, '#090D16');
    canvas.fillEllipse(cx + 13, cy - 4, 2.5, 6, '#090D16');
    canvas.fillCircle(cx - 15, cy - 7, 2, '#FFFFFF');
    canvas.fillCircle(cx + 11, cy - 7, 2, '#FFFFFF');
  } else if (speciesKey === 'owl') {
    // Astral Owl ear tufts
    canvas.fillPolygon([[cx - 30, cy - 14], [cx - 38, cy - 44], [cx - 12, cy - 28]], '#7C3AED');
    canvas.fillPolygon([[cx + 30, cy - 14], [cx + 38, cy - 44], [cx + 12, cy - 28]], '#7C3AED');
    // Plump owl head + feathered belly
    canvas.fillEllipse(cx, cy + 2, 36, 33, '#8B5CF6');
    canvas.fillEllipse(cx, cy + 15, 24, 17, '#DDD6FE', 180);
    // Large golden astral eyes
    canvas.fillCircle(cx - 14, cy - 4, 12, '#0F172A');
    canvas.fillCircle(cx + 14, cy - 4, 12, '#0F172A');
    canvas.fillCircle(cx - 14, cy - 4, 9, '#FBBF24');
    canvas.fillCircle(cx + 14, cy - 4, 9, '#FBBF24');
    canvas.fillCircle(cx - 14, cy - 4, 4.5, '#0F172A');
    canvas.fillCircle(cx + 14, cy - 4, 4.5, '#0F172A');
    canvas.fillCircle(cx - 16, cy - 7, 2.2, '#FFFFFF');
    canvas.fillCircle(cx + 12, cy - 7, 2.2, '#FFFFFF');
    // Golden beak
    canvas.fillPolygon([[cx - 6, cy + 4], [cx + 6, cy + 4], [cx, cy + 14]], '#F59E0B');
  } else if (speciesKey === 'wolf') {
    // Frost Wolf sharp ears + icy mane
    canvas.fillPolygon([[cx - 34, cy - 10], [cx - 32, cy - 46], [cx - 10, cy - 26]], '#38BDF8');
    canvas.fillPolygon([[cx + 34, cy - 10], [cx + 32, cy - 46], [cx + 10, cy - 26]], '#38BDF8');
    canvas.fillPolygon([[cx - 27, cy - 14], [cx - 27, cy - 36], [cx - 14, cy - 24]], '#E0F2FE');
    canvas.fillPolygon([[cx + 27, cy - 14], [cx + 27, cy - 36], [cx + 14, cy - 24]], '#E0F2FE');
    canvas.fillEllipse(cx, cy + 4, 34, 30, '#0284C7');
    canvas.fillEllipse(cx, cy + 12, 24, 18, '#E0F2FE');
    // Cyan glowing eyes
    canvas.fillEllipse(cx - 13, cy - 3, 7, 6, '#0F172A');
    canvas.fillEllipse(cx + 13, cy - 3, 7, 6, '#0F172A');
    canvas.fillCircle(cx - 13, cy - 3, 3.5, '#7DD3FC');
    canvas.fillCircle(cx + 13, cy - 3, 3.5, '#7DD3FC');
    canvas.fillPolygon([[cx - 6, cy + 7], [cx + 6, cy + 7], [cx, cy + 14]], '#0F172A');
  } else if (speciesKey === 'turtle') {
    // Emerald shell dome + cute head
    canvas.fillEllipse(cx, cy + 6, 40, 28, '#059669');
    canvas.strokeCircle(cx, cy + 4, 18, 2.5, '#34D399', 200);
    canvas.fillEllipse(cx, cy - 12, 22, 18, '#10B981');
    canvas.fillCircle(cx - 8, cy - 15, 4.5, '#090D16');
    canvas.fillCircle(cx + 8, cy - 15, 4.5, '#090D16');
    canvas.fillCircle(cx - 9.5, cy - 16.5, 1.8, '#FFFFFF');
    canvas.fillCircle(cx + 6.5, cy - 16.5, 1.8, '#FFFFFF');
    canvas.fillEllipse(cx - 14, cy - 9, 4, 2.5, '#FCA5A5', 160);
    canvas.fillEllipse(cx + 14, cy - 9, 4, 2.5, '#FCA5A5', 160);
  } else if (speciesKey === 'oren') {
    // Kucing Oren Chaos: cat ears + tabby forehead stripes + crown + whiskers
    canvas.fillPolygon([[cx - 32, cy - 8], [cx - 34, cy - 42], [cx - 10, cy - 26]], '#F59E0B');
    canvas.fillPolygon([[cx + 32, cy - 8], [cx + 34, cy - 42], [cx + 10, cy - 26]], '#F59E0B');
    canvas.fillPolygon([[cx - 26, cy - 12], [cx - 28, cy - 34], [cx - 14, cy - 24]], '#FDE68A');
    canvas.fillPolygon([[cx + 26, cy - 12], [cx + 28, cy - 34], [cx + 14, cy - 24]], '#FDE68A');
    canvas.fillEllipse(cx, cy + 4, 36, 30, '#F59E0B');
    canvas.fillEllipse(cx, cy + 14, 22, 14, '#FEF3C7');
    // Tabby stripes
    canvas.drawThickLine(cx, cy - 24, cx, cy - 12, 4, '#B45309');
    canvas.drawThickLine(cx - 10, cy - 22, cx - 7, cy - 13, 3, '#B45309');
    canvas.drawThickLine(cx + 10, cy - 22, cx + 7, cy - 13, 3, '#B45309');
    // Sparkling big eyes + blush
    canvas.fillCircle(cx - 13, cy - 1, 7, '#0F172A');
    canvas.fillCircle(cx + 13, cy - 1, 7, '#0F172A');
    canvas.fillCircle(cx - 15, cy - 4, 2.6, '#FFFFFF');
    canvas.fillCircle(cx + 11, cy - 4, 2.6, '#FFFFFF');
    canvas.fillCircle(cx - 11, cy + 2, 1.3, '#FFFFFF');
    canvas.fillCircle(cx + 15, cy + 2, 1.3, '#FFFFFF');
    canvas.fillEllipse(cx - 22, cy + 7, 5, 3, '#FB7185', 160);
    canvas.fillEllipse(cx + 22, cy + 7, 5, 3, '#FB7185', 160);
    canvas.fillPolygon([[cx - 4, cy + 7], [cx + 4, cy + 7], [cx, cy + 12]], '#F43F5E');
    // Whiskers
    canvas.drawThickLine(cx - 26, cy + 8, cx - 44, cy + 5, 1.6, '#FDE68A', 200);
    canvas.drawThickLine(cx - 26, cy + 13, cx - 43, cy + 16, 1.6, '#FDE68A', 200);
    canvas.drawThickLine(cx + 26, cy + 8, cx + 44, cy + 5, 1.6, '#FDE68A', 200);
    canvas.drawThickLine(cx + 26, cy + 13, cx + 43, cy + 16, 1.6, '#FDE68A', 200);
  } else {
    // Kitsune Api (default): sleek fox ears, cream cheeks, glowing fire wisps
    canvas.fillPolygon([[cx - 32, cy - 8], [cx - 38, cy - 46], [cx - 8, cy - 26]], '#F97316');
    canvas.fillPolygon([[cx + 32, cy - 8], [cx + 38, cy - 46], [cx + 8, cy - 26]], '#F97316');
    canvas.fillPolygon([[cx - 26, cy - 12], [cx - 31, cy - 36], [cx - 13, cy - 23]], '#FFEDD5');
    canvas.fillPolygon([[cx + 26, cy - 12], [cx + 31, cy - 36], [cx + 13, cy - 23]], '#FFEDD5');
    // Cheek tufts + fox head
    canvas.fillPolygon([[cx - 40, cy + 8], [cx - 28, cy - 6], [cx - 22, cy + 20]], '#FB923C');
    canvas.fillPolygon([[cx + 40, cy + 8], [cx + 28, cy - 6], [cx + 22, cy + 20]], '#FB923C');
    canvas.fillEllipse(cx, cy + 2, 34, 29, '#F97316');
    canvas.fillEllipse(cx, cy + 15, 25, 16, '#FFF7ED');
    // Cute eyes with double specular shine
    canvas.fillCircle(cx - 13, cy - 2, 6.5, '#0F172A');
    canvas.fillCircle(cx + 13, cy - 2, 6.5, '#0F172A');
    canvas.fillCircle(cx - 15, cy - 4.5, 2.5, '#FFFFFF');
    canvas.fillCircle(cx + 11, cy - 4.5, 2.5, '#FFFFFF');
    canvas.fillCircle(cx - 11, cy + 1, 1.2, '#FFFFFF');
    canvas.fillCircle(cx + 15, cy + 1, 1.2, '#FFFFFF');
    canvas.fillEllipse(cx - 21, cy + 6, 5, 3, '#FB7185', 145);
    canvas.fillEllipse(cx + 21, cy + 6, 5, 3, '#FB7185', 145);
    canvas.fillPolygon([[cx - 5, cy + 6], [cx + 5, cy + 6], [cx, cy + 11]], '#0F172A');
  }

  // Magical floating sparkles around pet
  canvas.drawStar(cx - 56, cy - 42, 7, 2.5, 4, '#FEF08A', 220);
  canvas.drawStar(cx + 58, cy - 34, 6, 2, 4, '#FFFFFF', 200);
  canvas.drawStar(cx + 50, cy + 44, 5, 1.8, 4, accentHex, 220);
}

function renderPetCard({ petName, speciesKey, speciesLabel, stageLabel, level, xp, xpNeeded, hunger, mood, energy, power, accentHex, ownerName }) {
  const w = 760;
  const h = 340;
  const canvas = new PixelCanvas(w, h, '#070B14');

  // Deep atmospheric diagonal gradient card body
  canvas.fillLinearGradientRect(12, 12, w - 24, h - 24, 22, '#131C33', '#0A0F1E', 135);
  // Corner ambient light blooms
  canvas.fillRadialGlow(130, 175, 180, accentHex, 55);
  canvas.fillRadialGlow(w - 90, 50, 160, '#38BDF8', 35);
  canvas.strokeRoundedRect(12, 12, w - 24, h - 24, 22, 2, accentHex, 190);

  // Subtle decorative background stars
  canvas.drawStar(695, 295, 6, 2, 4, '#FFFFFF', 60);
  canvas.drawStar(645, 75, 4, 1.5, 4, accentHex, 90);

  // Top glass header
  canvas.drawGlassPanel(28, 26, w - 56, 42, 12, '#0D1528', '#FFFFFF', 180);
  canvas.drawFontText(`COMPANION PET  •  ${cleanAscii(ownerName, 16).toUpperCase()}`, 46, 39, 15, TEXT_SOFT, 'left');

  const stageW = 166;
  canvas.fillLinearGradientRect(w - 36 - stageW, 33, stageW, 28, 8, accentHex, '#FDE047', 15);
  canvas.drawFontText(cleanAscii(stageLabel, 16).toUpperCase(), w - 36 - stageW / 2, 40, 13, '#090D16', 'center');

  // Left Pet Artwork + Level Pill
  drawPetIllustration(canvas, 128, 174, speciesKey, accentHex);
  canvas.fillLinearGradientRect(76, 250, 104, 30, 10, accentHex, '#FBBF24', 0);
  canvas.drawFontText(`LEVEL ${level}`, 128, 258, 15, '#090D16', 'center');

  // Right Info Stack
  const rx = 234;
  const rw = 490;
  canvas.drawFontText(cleanAscii(petName, 20), rx, 84, 30, TEXT_WHITE, 'left');

  // Species & Power pills
  canvas.fillRoundedRect(rx, 122, 175, 24, 7, accentHex, 45);
  canvas.strokeRoundedRect(rx, 122, 175, 24, 7, 1, accentHex, 180);
  canvas.drawFontText(cleanAscii(speciesLabel, 18).toUpperCase(), rx + 87.5, 128, 12, TEXT_WHITE, 'center');

  canvas.fillRoundedRect(rx + 185, 122, 132, 24, 7, '#F59E0B', 40);
  canvas.strokeRoundedRect(rx + 185, 122, 132, 24, 7, 1, '#F59E0B', 180);
  canvas.drawFontText(`POWER ${power}`, rx + 251, 128, 12, '#FDE047', 'center');

  // Glossy XP Bar
  drawGlossBar(canvas, rx, 158, rw, 14, xp / Math.max(1, xpNeeded), '#0EA5E9', '#38BDF8', 'EXPERIENCE PROGRESS', `${xp} / ${xpNeeded} XP`);

  // 3 Glassmorphic Stat Cards (Kenyang, Mood, Energi)
  const cardW = 154;
  const gap = 14;
  const statY = 206;
  const stats = [
    { label: 'KENYANG', val: hunger, c1: hunger < 30 ? '#DC2626' : '#16A34A', c2: hunger < 30 ? '#F87171' : '#4ADE80' },
    { label: 'MOOD', val: mood, c1: mood < 30 ? '#DC2626' : '#D97706', c2: mood < 30 ? '#F87171' : '#FBBF24' },
    { label: 'ENERGI', val: energy, c1: energy < 30 ? '#DC2626' : '#7C3AED', c2: energy < 30 ? '#F87171' : '#C084FC' },
  ];

  stats.forEach((st, i) => {
    const sx = rx + i * (cardW + gap);
    canvas.drawGlassPanel(sx, statY, cardW, 56, 10, '#10182C', st.c2, 195);
    drawGlossBar(canvas, sx + 12, statY + 10, cardW - 24, 11, st.val / 100, st.c1, st.c2, st.label, `${st.val}%`);
  });

  // Bottom Synergy Banner
  canvas.fillLinearGradientRect(rx, 274, rw, 34, 10, '#1E1B4B', '#312E81', 0, 210);
  canvas.strokeRoundedRect(rx, 274, rw, 34, 10, 1.2, '#818CF8', 140);
  canvas.drawFontText('SINERGI WORLD BOSS: +35% BONUS DAMAGE AKTIF!', rx + rw / 2, 284, 13, '#FDE047', 'center');

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'pet-card.png' });
}

// ==========================================
// 2. DEEP-SEA FISHING CATCH CARD
// ==========================================
function drawFishIllustration(canvas, cx, cy, rarityHex) {
  canvas.fillRadialGlow(cx, cy, 85, rarityHex, 105);
  canvas.fillCircle(cx, cy, 62, '#061A2B', 200);
  canvas.strokeCircle(cx, cy, 62, 2.5, rarityHex, 200);

  // Flowing crescent tail fin
  canvas.fillPolygon(
    [
      [cx - 24, cy],
      [cx - 50, cy - 26],
      [cx - 40, cy],
      [cx - 50, cy + 26],
    ],
    rarityHex,
    225
  );
  // Dorsal fin (top) + ventral fin (bottom)
  canvas.fillPolygon([[cx - 12, cy - 16], [cx + 4, cy - 36], [cx + 18, cy - 14]], rarityHex, 200);
  canvas.fillPolygon([[cx - 6, cy + 16], [cx + 4, cy + 32], [cx + 14, cy + 15]], rarityHex, 190);
  // Sleek tapered body
  canvas.fillEllipse(cx + 8, cy, 36, 21, rarityHex);
  // Shimmering belly highlight + upper dorsal shine
  canvas.fillEllipse(cx + 10, cy + 7, 25, 9, '#FFFFFF', 75);
  canvas.fillEllipse(cx + 6, cy - 9, 22, 6, '#FFFFFF', 55);
  // Gill curve
  canvas.strokeArc(cx + 18, cy, 12, 2.2, 130, 230, '#07131E', 140);
  // Crisp bright fish eye
  canvas.fillCircle(cx + 28, cy - 5, 6, '#FFFFFF');
  canvas.fillCircle(cx + 29, cy - 5, 3.5, '#07131E');
  canvas.fillCircle(cx + 30.5, cy - 6.5, 1.4, '#FFFFFF');

  // Underwater rising bubbles
  canvas.strokeCircle(cx + 44, cy - 32, 6, 1.5, '#BAE6FD', 175);
  canvas.fillCircle(cx + 42, cy - 34, 1.5, '#FFFFFF', 180);
  canvas.strokeCircle(cx + 52, cy - 48, 4, 1.2, '#BAE6FD', 145);
  canvas.strokeCircle(cx - 42, cy + 38, 5, 1.4, '#BAE6FD', 140);
}

function renderFishingCard({ username, fishName, rarity, rarityHex, weightKg, valueCoins, rodName, bagCount, bagValue, isNewRecord }) {
  const w = 760;
  const h = 325;
  const canvas = new PixelCanvas(w, h, '#030E18');

  // Rich tropical deep-sea gradient
  canvas.fillLinearGradientRect(12, 12, w - 24, h - 24, 22, '#082F49', '#051322', 165);
  // Sunbeams from surface
  canvas.fillPolygon([[110, 14], [190, 14], [280, h - 14], [140, h - 14]], '#38BDF8', 16);
  canvas.fillPolygon([[440, 14], [520, 14], [610, h - 14], [490, h - 14]], '#7DD3FC', 14);
  canvas.fillRadialGlow(130, 170, 170, rarityHex, 55);
  canvas.strokeRoundedRect(12, 12, w - 24, h - 24, 22, 2.2, rarityHex, 200);

  // Floating background underwater bubbles
  for (const [bx, by, br] of [[680, 95, 7], [705, 125, 4], [650, 275, 6], [240, 290, 5], [580, 62, 4]]) {
    canvas.strokeCircle(bx, by, br, 1.4, '#BAE6FD', 85);
  }

  // Header glass bar
  canvas.drawGlassPanel(28, 26, w - 56, 42, 12, '#061B2C', '#7DD3FC', 190);
  canvas.drawFontText(`MANCING MANIA  •  ${cleanAscii(username, 16).toUpperCase()}`, 46, 39, 15, '#BAE6FD', 'left');

  const rarity2 = rarity === 'MYTHIC' ? '#FBBF24' : rarity === 'LEGENDARY' ? '#FDE047' : rarityHex;
  const badgeW = 144;
  canvas.fillLinearGradientRect(w - 36 - badgeW, 33, badgeW, 28, 8, rarityHex, rarity2, 15);
  canvas.drawFontText(cleanAscii(rarity, 12).toUpperCase(), w - 36 - badgeW / 2, 40, 13, '#051322', 'center');

  // Left fish art
  drawFishIllustration(canvas, 128, 178, rarityHex);
  if (rarity === 'MYTHIC' || rarity === 'LEGENDARY' || rarity === 'EPIC') {
    canvas.drawStar(72, 122, 8, 3, 4, '#FDE047', 235);
    canvas.drawStar(184, 130, 6, 2.2, 4, '#FFFFFF', 220);
  }

  // Right details
  const rx = 230;
  const rw = 494;
  if (isNewRecord) {
    canvas.fillLinearGradientRect(rx, 84, 250, 24, 7, '#D97706', '#FBBF24', 0);
    canvas.drawFontText('REKOR TANGKAPAN TERBESAR!', rx + 125, 90, 12, '#090D16', 'center');
  } else {
    canvas.drawFontText('HASIL TANGKAPAN LAUT', rx, 88, 13, '#7DD3FC', 'left');
  }

  const titleText = cleanAscii(fishName, 26);
  canvas.drawFontText(titleText, rx, 114, titleText.length > 20 ? 24 : 29, TEXT_WHITE, 'left');

  // 3 Glassmorphic Metric Tiles with top accent stripe
  const tileY = 160;
  const tileW = 155;
  const gap = 14;
  const metrics = [
    { label: 'BERAT / UKURAN', val: `${weightKg} KG`, col: '#38BDF8' },
    { label: 'NILAI JUAL', val: `+${valueCoins} KOIN`, col: '#FBBF24' },
    { label: 'JORAN AKTIF', val: cleanAscii(rodName, 14), col: '#4ADE80', small: true },
  ];

  metrics.forEach((m, i) => {
    const tx = rx + i * (tileW + gap);
    canvas.drawGlassPanel(tx, tileY, tileW, 72, 12, '#0A2236', m.col, 200);
    canvas.fillRoundedRect(tx + 16, tileY + 2, tileW - 32, 3, 1.5, m.col);
    canvas.drawFontText(m.label, tx + tileW / 2, tileY + 14, 11, TEXT_MUTED, 'center');
    canvas.drawFontText(m.val, tx + tileW / 2, tileY + (m.small ? 38 : 35), m.small ? 15 : 20, m.col, 'center');
  });

  // Footer bag summary pill
  canvas.drawGlassPanel(rx, 248, rw, 40, 10, '#071826', '#38BDF8', 200);
  canvas.drawFontText(
    `TAS IKAN: ${bagCount} EKOR   |   TOTAL HARGA JUAL: ${bagValue.toLocaleString('en-US')} KOIN`,
    rx + rw / 2,
    261,
    14,
    TEXT_SOFT,
    'center'
  );

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'fish-card.png' });
}

// ==========================================
// 3. DRAMATIC CO-OP WORLD BOSS RAID CARD
// ==========================================
function drawBossIllustration(canvas, cx, cy, accentHex, defeated) {
  canvas.fillRadialGlow(cx, cy, 92, defeated ? '#22C55E' : accentHex, 130);
  canvas.fillCircle(cx, cy, 66, '#0E0810', 220);
  canvas.strokeCircle(cx, cy, 66, 2.5, defeated ? '#22C55E' : accentHex, 210);

  if (defeated) {
    // Golden Victory Crown!
    canvas.fillPolygon(
      [
        [cx - 36, cy + 20],
        [cx - 42, cy - 16],
        [cx - 18, cy + 2],
        [cx, cy - 28],
        [cx + 18, cy + 2],
        [cx + 42, cy - 16],
        [cx + 36, cy + 20],
      ],
      '#FBBF24'
    );
    canvas.fillRoundedRect(cx - 36, cy + 16, 72, 10, 4, '#D97706');
    canvas.fillCircle(cx, cy - 28, 5, '#FEF08A');
    canvas.fillCircle(cx - 42, cy - 16, 4.5, '#FEF08A');
    canvas.fillCircle(cx + 42, cy - 16, 4.5, '#FEF08A');
    canvas.drawStar(cx - 46, cy - 42, 7, 2.5, 4, '#FEF08A', 235);
    canvas.drawStar(cx + 48, cy - 36, 6, 2, 4, '#4ADE80', 235);
    return;
  }

  // Fierce Horned Boss Crest / Demon-Dragon Silhouette
  canvas.fillPolygon([[cx - 26, cy - 14], [cx - 48, cy - 50], [cx - 10, cy - 28]], accentHex);
  canvas.fillPolygon([[cx + 26, cy - 14], [cx + 48, cy - 50], [cx + 10, cy - 28]], accentHex);
  // Secondary side spikes
  canvas.fillPolygon([[cx - 34, cy + 4], [cx - 54, cy - 8], [cx - 28, cy - 12]], accentHex, 210);
  canvas.fillPolygon([[cx + 34, cy + 4], [cx + 54, cy - 8], [cx + 28, cy - 12]], accentHex, 210);
  // Angular armored skull / head
  canvas.fillPolygon(
    [
      [cx, cy - 34],
      [cx + 34, cy - 14],
      [cx + 28, cy + 20],
      [cx, cy + 36],
      [cx - 28, cy + 20],
      [cx - 34, cy - 14],
    ],
    '#27162B'
  );
  canvas.fillPolygon(
    [
      [cx, cy - 28],
      [cx + 27, cy - 11],
      [cx + 22, cy + 16],
      [cx, cy + 29],
      [cx - 22, cy + 16],
      [cx - 27, cy - 11],
    ],
    '#3B1D3F'
  );
  // Glowing fierce slanted eyes
  canvas.fillPolygon([[cx - 22, cy - 8], [cx - 6, cy - 1], [cx - 18, cy + 4]], '#FEF08A');
  canvas.fillPolygon([[cx + 22, cy - 8], [cx + 6, cy - 1], [cx + 18, cy + 4]], '#FEF08A');
  canvas.fillRadialGlow(cx - 14, cy - 2, 14, accentHex, 140);
  canvas.fillRadialGlow(cx + 14, cy - 2, 14, accentHex, 140);
  // Fangs
  canvas.fillPolygon([[cx - 14, cy + 15], [cx - 8, cy + 15], [cx - 11, cy + 25]], '#F8FAFC');
  canvas.fillPolygon([[cx + 14, cy + 15], [cx + 8, cy + 15], [cx + 11, cy + 25]], '#F8FAFC');
}

function renderBossCard({ bossName, bossTitle, hp, maxHp, accentHex, teamBuff, defeated, topDealers, totalHits }) {
  const w = 780;
  const h = 355;
  const canvas = new PixelCanvas(w, h, '#09060B');

  const frameCol = defeated ? '#22C55E' : accentHex || '#EF4444';
  const gradStart = defeated ? '#08261B' : '#260B17';
  canvas.fillLinearGradientRect(12, 12, w - 24, h - 24, 22, gradStart, '#0B0810', 140);

  // Ambient dramatic glow & rising volcanic embers
  canvas.fillRadialGlow(130, 175, 195, frameCol, 65);
  canvas.fillRadialGlow(w - 110, 70, 150, '#F59E0B', 30);
  for (const [ex, ey, er] of [[690, 290, 3], [720, 240, 2.5], [640, 100, 3], [240, 310, 2.5], [470, 75, 2.2]]) {
    canvas.fillCircle(ex, ey, er, defeated ? '#4ADE80' : '#FB923C', 150);
  }
  canvas.strokeRoundedRect(12, 12, w - 24, h - 24, 22, 2.2, frameCol, 200);

  // Header glass bar
  canvas.drawGlassPanel(28, 26, w - 56, 42, 12, '#120A16', frameCol, 195);
  canvas.drawFontText('SERVER CO-OP WORLD BOSS RAID', 46, 39, 16, frameCol, 'left');

  const statusText = defeated ? 'BOSS TUMBANG!' : teamBuff ? 'BUFF +50% DMG' : `TOTAL SERANGAN: ${totalHits}`;
  const statusC1 = defeated ? '#16A34A' : teamBuff ? '#D97706' : '#334155';
  const statusC2 = defeated ? '#4ADE80' : teamBuff ? '#FBBF24' : '#475569';
  canvas.fillLinearGradientRect(w - 210, 33, 174, 28, 8, statusC1, statusC2, 0);
  canvas.drawFontText(statusText, w - 123, 40, 13, defeated || teamBuff ? '#090D16' : TEXT_WHITE, 'center');

  // Left Boss Illustration
  drawBossIllustration(canvas, 124, 176, frameCol, defeated);

  // Right Raid Arena Block
  const rx = 224;
  const rw = 516;
  canvas.drawFontText(cleanAscii(bossName, 26), rx, 84, 28, TEXT_WHITE, 'left');
  canvas.drawFontText(cleanAscii(bossTitle, 44).toUpperCase(), rx, 118, 13, TEXT_MUTED, 'left');

  // Giant Segmented Raid HP Bar
  const hpY = 146;
  const hpH = 34;
  const hpPct = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  canvas.fillRoundedRect(rx, hpY, rw, hpH, 11, '#09060C', 240);
  canvas.strokeRoundedRect(rx, hpY, rw, hpH, 11, 2, frameCol, 200);
  if (hpPct > 0) {
    const fw = Math.max(22, Math.round(rw * hpPct));
    canvas.fillLinearGradientRect(rx, hpY, fw, hpH, 11, '#DC2626', '#F97316', 0);
    canvas.fillRoundedRect(rx + 4, hpY + 3, Math.max(6, fw - 8), 9, 5, '#FFFFFF', 60);
  }
  // Phase tick dividers at 25%, 50%, 75%
  for (const frac of [0.25, 0.5, 0.75]) {
    const tx = rx + Math.round(rw * frac);
    canvas.drawThickLine(tx, hpY + 4, tx, hpY + hpH - 4, 1.5, '#09060C', 110);
  }
  canvas.drawFontText(
    defeated ? `0 / ${maxHp} HP  •  VICTORY!` : `${hp} / ${maxHp} HP  (${Math.round(hpPct * 100)}%)`,
    rx + rw / 2,
    hpY + 8,
    16,
    TEXT_WHITE,
    'center'
  );

  // Top 3 Damage Dealers Podium
  const lbY = 198;
  canvas.drawGlassPanel(rx, lbY, rw, 122, 14, '#110B16', '#FFFFFF', 190);
  canvas.drawFontText('TOP DAMAGE DEALERS  •  MVP BONUS +250 KOIN', rx + 18, lbY + 14, 13, '#FBBF24', 'left');

  if (!topDealers || topDealers.length === 0) {
    canvas.drawFontText('BELUM ADA SERANGAN - KLIK TOMBOL SERANG SEKARANG!', rx + rw / 2, lbY + 62, 15, TEXT_MUTED, 'center');
  } else {
    const slotW = Math.floor((rw - 36 - 20) / 3);
    const medals = [
      { label: '#1 MVP', col: '#FBBF24', bg: '#2A1F0D' },
      { label: '#2', col: '#E2E8F0', bg: '#1A1F2B' },
      { label: '#3', col: '#FB923C', bg: '#261710' },
    ];
    topDealers.slice(0, 3).forEach((d, i) => {
      const sx = rx + 18 + i * (slotW + 10);
      const m = medals[i];
      canvas.fillRoundedRect(sx, lbY + 40, slotW, 64, 10, m.bg, 225);
      canvas.strokeRoundedRect(sx, lbY + 40, slotW, 64, 10, 1.5, m.col, 190);
      canvas.drawFontText(m.label, sx + 12, lbY + 48, 12, m.col, 'left');
      canvas.drawFontText(cleanAscii(d.username, 12), sx + 12, lbY + 66, 15, TEXT_WHITE, 'left');
      canvas.drawFontText(`${d.damage} DMG`, sx + 12, lbY + 86, 12, m.col, 'left');
    });
  }

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'boss-card.png' });
}

module.exports = {
  renderPetCard,
  renderFishingCard,
  renderBossCard,
};
