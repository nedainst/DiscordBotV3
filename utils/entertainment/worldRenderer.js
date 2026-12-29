const { AttachmentBuilder } = require('discord.js');
const { PixelCanvas } = require('../games/pixelCanvas.js');

const BG_DARK = '#0B101C';
const CARD_BG = '#131B2E';
const PANEL_BG = '#1A243B';
const BORDER_SUBTLE = '#263554';
const TEXT_WHITE = '#F8FAFC';
const TEXT_MUTED = '#94A3B8';

function cleanAscii(str, maxLen = 24) {
  const s = String(str || '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
  if (!s) return 'Player';
  return s.length > maxLen ? `${s.slice(0, maxLen - 2)}..` : s;
}

function drawStatBar(canvas, x, y, w, label, value, maxVal, colorHex) {
  const pct = Math.max(0, Math.min(1, value / Math.max(1, maxVal)));
  canvas.drawFontText(label, x, y, 13, TEXT_MUTED, 'left');
  canvas.drawFontText(`${Math.round(value)}/${maxVal}`, x + w, y, 13, TEXT_WHITE, 'right');
  canvas.fillRoundedRect(x, y + 18, w, 12, 6, '#0C1322');
  canvas.strokeRoundedRect(x, y + 18, w, 12, 6, 1, BORDER_SUBTLE);
  if (pct > 0) {
    canvas.fillRoundedRect(x, y + 18, Math.max(12, Math.round(w * pct)), 12, 6, colorHex);
  }
}

function renderPetCard({ petName, speciesLabel, stageLabel, level, xp, xpNeeded, hunger, mood, energy, power, accentHex, ownerName }) {
  const w = 680;
  const h = 305;
  const canvas = new PixelCanvas(w, h, BG_DARK);

  canvas.fillRoundedRect(14, 14, w - 28, h - 28, 18, CARD_BG);
  canvas.strokeRoundedRect(14, 14, w - 28, h - 28, 18, 2.5, accentHex);

  // Header strip
  canvas.fillRoundedRect(28, 26, w - 56, 38, 10, '#0D1424');
  canvas.drawFontText(`COMPANION PET: ${cleanAscii(ownerName, 16).toUpperCase()}`, 44, 37, 15, TEXT_MUTED, 'left');

  const stageW = 152;
  canvas.fillRoundedRect(w - 36 - stageW, 31, stageW, 28, 7, accentHex);
  canvas.drawFontText(cleanAscii(stageLabel, 15).toUpperCase(), w - 36 - stageW / 2, 38, 13, '#090D16', 'center');

  // Left Pet Crest Emblem
  const cx = 114;
  const cy = 156;
  canvas.fillCircle(cx, cy, 64, accentHex, 32);
  canvas.strokeCircle(cx, cy, 58, 3, accentHex, 210);
  canvas.strokeCircle(cx, cy, 44, 1.5, '#F8FAFC', 90);
  // Stylized geometric pet silhouette (ears + glowing face)
  canvas.fillDiamond(cx - 22, cy - 28, 14, 20, accentHex);
  canvas.fillDiamond(cx + 22, cy - 28, 14, 20, accentHex);
  canvas.fillCircle(cx, cy - 2, 30, accentHex);
  canvas.fillCircle(cx - 11, cy - 6, 5, '#090D16');
  canvas.fillCircle(cx + 11, cy - 6, 5, '#090D16');
  canvas.fillCircle(cx - 12, cy - 8, 2, '#FFFFFF');
  canvas.fillCircle(cx + 10, cy - 8, 2, '#FFFFFF');
  canvas.fillDiamond(cx, cy + 5, 5, 4, '#FFFFFF');

  // Level pill below emblem
  canvas.fillRoundedRect(cx - 46, cy + 52, 92, 26, 8, '#0D1424');
  canvas.strokeRoundedRect(cx - 46, cy + 52, 92, 26, 8, 1.5, accentHex);
  canvas.drawFontText(`LV. ${level}`, cx, cy + 58, 15, accentHex, 'center');

  // Right Info Block
  const rx = 204;
  const rw = 436;
  canvas.drawFontText(cleanAscii(petName, 20), rx, 80, 26, TEXT_WHITE, 'left');
  canvas.drawFontText(`${cleanAscii(speciesLabel, 20).toUpperCase()}  |  PWR ${power}`, rx, 114, 13, accentHex, 'left');

  // XP bar
  drawStatBar(canvas, rx, 136, rw, 'EXPERIENCE (XP)', xp, xpNeeded, '#38BDF8');

  // 3 Companion Stat Bars
  const subW = 136;
  const gap = 14;
  drawStatBar(canvas, rx, 182, subW, 'KENYANG', hunger, 100, hunger < 30 ? '#EF4444' : '#22C55E');
  drawStatBar(canvas, rx + subW + gap, 182, subW, 'MOOD', mood, 100, mood < 30 ? '#EF4444' : '#F59E0B');
  drawStatBar(canvas, rx + (subW + gap) * 2, 182, subW, 'ENERGI', energy, 100, energy < 30 ? '#EF4444' : '#A855F7');

  // Bottom tip bar
  canvas.fillRoundedRect(rx, 232, rw, 36, 9, PANEL_BG);
  canvas.strokeRoundedRect(rx, 232, rw, 36, 9, 1, BORDER_SUBTLE);
  canvas.drawFontText('BONUS RAID: +35% DAMAGE SAAT LAWAN WORLD BOSS!', rx + rw / 2, 243, 13, '#FDE047', 'center');

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'pet-card.png' });
}

function renderFishingCard({ username, fishName, rarity, rarityHex, weightKg, valueCoins, rodName, bagCount, bagValue, isNewRecord }) {
  const w = 680;
  const h = 278;
  const canvas = new PixelCanvas(w, h, '#07131E');

  canvas.fillRoundedRect(14, 14, w - 28, h - 28, 18, '#0D1E2E');
  canvas.strokeRoundedRect(14, 14, w - 28, h - 28, 18, 2.5, rarityHex);

  // Header
  canvas.fillRoundedRect(28, 26, w - 56, 38, 10, '#081522');
  canvas.drawFontText(`MANCING MANIA: ${cleanAscii(username, 16).toUpperCase()}`, 44, 37, 15, '#7DD3FC', 'left');

  const badgeW = 132;
  canvas.fillRoundedRect(w - 36 - badgeW, 31, badgeW, 28, 7, rarityHex);
  canvas.drawFontText(cleanAscii(rarity, 12).toUpperCase(), w - 36 - badgeW / 2, 38, 13, '#07131E', 'center');

  // Stylized Aquatic Fish Emblem (left)
  const fx = 114;
  const fy = 152;
  canvas.fillCircle(fx, fy, 58, rarityHex, 28);
  canvas.strokeCircle(fx, fy, 54, 2, rarityHex, 170);
  // Tail fin + sleek fish body + eye
  canvas.fillDiamond(fx - 30, fy, 16, 22, rarityHex, 220);
  canvas.fillDiamond(fx + 6, fy, 34, 20, rarityHex);
  canvas.fillCircle(fx + 22, fy - 4, 4, '#07131E');
  canvas.fillCircle(fx + 23, fy - 5, 1.5, '#FFFFFF');

  // Catch Details (right)
  const rx = 198;
  canvas.drawFontText(isNewRecord ? 'TANGKAPAN BARU + REKOR TERBESAR!' : 'HASIL TANGKAPAN', rx, 82, 13, isNewRecord ? '#FBBF24' : '#7DD3FC', 'left');
  const titleText = cleanAscii(fishName, 25);
  canvas.drawFontText(titleText, rx, 104, titleText.length > 19 ? 22 : 27, TEXT_WHITE, 'left');

  // 3 Metric Tiles
  const tileY = 148;
  canvas.fillRoundedRect(rx, tileY, 136, 56, 10, '#12283D');
  canvas.strokeRoundedRect(rx, tileY, 136, 56, 10, 1.2, BORDER_SUBTLE);
  canvas.drawFontText('BERAT / UKURAN', rx + 68, tileY + 10, 11, TEXT_MUTED, 'center');
  canvas.drawFontText(`${weightKg} KG`, rx + 68, tileY + 28, 19, '#38BDF8', 'center');

  canvas.fillRoundedRect(rx + 148, tileY, 138, 56, 10, '#12283D');
  canvas.strokeRoundedRect(rx + 148, tileY, 138, 56, 10, 1.2, BORDER_SUBTLE);
  canvas.drawFontText('HARGA JUAL', rx + 217, tileY + 10, 11, TEXT_MUTED, 'center');
  canvas.drawFontText(`+${valueCoins} KOIN`, rx + 217, tileY + 28, 18, '#FBBF24', 'center');

  canvas.fillRoundedRect(rx + 298, tileY, 144, 56, 10, '#12283D');
  canvas.strokeRoundedRect(rx + 298, tileY, 144, 56, 10, 1.2, BORDER_SUBTLE);
  canvas.drawFontText('JORAN AKTIF', rx + 370, tileY + 10, 11, TEXT_MUTED, 'center');
  canvas.drawFontText(cleanAscii(rodName, 14), rx + 370, tileY + 30, 14, '#22C55E', 'center');

  // Footer bag summary
  canvas.fillRoundedRect(rx, 218, 442, 30, 8, '#0A1826');
  canvas.drawFontText(
    `TAS IKAN: ${bagCount} EKOR  |  TOTAL NILAI JUAL: ${bagValue.toLocaleString('en-US')} KOIN`,
    rx + 221,
    227,
    13,
    TEXT_MUTED,
    'center'
  );

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'fish-card.png' });
}

function renderBossCard({ bossName, bossTitle, hp, maxHp, accentHex, teamBuff, defeated, topDealers, totalHits }) {
  const w = 720;
  const h = 320;
  const canvas = new PixelCanvas(w, h, '#0C090D');

  const frameCol = defeated ? '#22C55E' : accentHex || '#EF4444';
  canvas.fillRoundedRect(14, 14, w - 28, h - 28, 18, '#171019');
  canvas.strokeRoundedRect(14, 14, w - 28, h - 28, 18, 2.5, frameCol);

  // Top Header
  canvas.fillRoundedRect(28, 26, w - 56, 38, 10, '#0F0A11');
  canvas.drawFontText('SERVER CO-OP WORLD BOSS RAID', 44, 37, 16, frameCol, 'left');

  const statusText = defeated ? 'DEFEATED!' : teamBuff ? 'BUFF +50% DMG' : `SERANGAN: ${totalHits}`;
  const statusCol = defeated ? '#22C55E' : teamBuff ? '#F59E0B' : '#334155';
  canvas.fillRoundedRect(w - 190, 31, 154, 28, 7, statusCol);
  canvas.drawFontText(statusText, w - 113, 38, 13, defeated || teamBuff ? '#090D16' : TEXT_WHITE, 'center');

  // Boss Name & Title
  canvas.drawFontText(cleanAscii(bossName, 30), 40, 82, 28, TEXT_WHITE, 'left');
  canvas.drawFontText(cleanAscii(bossTitle, 44).toUpperCase(), 40, 116, 13, TEXT_MUTED, 'left');

  // Giant Boss HP Bar
  const hpBarX = 40;
  const hpBarY = 142;
  const hpBarW = w - 80;
  const hpBarH = 30;
  const hpPct = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));

  canvas.fillRoundedRect(hpBarX, hpBarY, hpBarW, hpBarH, 10, '#0D080E');
  canvas.strokeRoundedRect(hpBarX, hpBarY, hpBarW, hpBarH, 10, 2, frameCol);
  if (hpPct > 0) {
    canvas.fillRoundedRect(hpBarX, hpBarY, Math.max(20, Math.round(hpBarW * hpPct)), hpBarH, 10, frameCol);
  }
  canvas.drawFontText(
    defeated ? '0 / ' + maxHp + ' HP  (BOSS TUMBANG!)' : `${hp} / ${maxHp} HP  (${Math.round(hpPct * 100)}%)`,
    w / 2,
    hpBarY + 7,
    16,
    TEXT_WHITE,
    'center'
  );

  // Top 3 Damage Dealers Panel
  const lbY = 190;
  canvas.fillRoundedRect(40, lbY, w - 80, 98, 12, '#110C14');
  canvas.strokeRoundedRect(40, lbY, w - 80, 98, 12, 1.5, '#2E1F33');
  canvas.drawFontText('TOP DAMAGE DEALERS (MVP BONUS +250 KOIN)', 56, lbY + 12, 13, '#FBBF24', 'left');

  if (!topDealers || topDealers.length === 0) {
    canvas.drawFontText('BELUM ADA SERANGAN - KLIK TOMBOL SERANG SEKARANG!', w / 2, lbY + 52, 15, TEXT_MUTED, 'center');
  } else {
    const slotW = Math.floor((w - 112 - 20) / 3);
    topDealers.slice(0, 3).forEach((d, i) => {
      const sx = 56 + i * (slotW + 10);
      const rankCol = i === 0 ? '#FBBF24' : i === 1 ? '#E2E8F0' : '#D97706';
      canvas.fillRoundedRect(sx, lbY + 38, slotW, 46, 8, '#1B1320');
      canvas.strokeRoundedRect(sx, lbY + 38, slotW, 46, 8, 1.2, rankCol);
      canvas.drawFontText(`#${i + 1} ${cleanAscii(d.username, 11)}`, sx + 12, lbY + 46, 14, rankCol, 'left');
      canvas.drawFontText(`${d.damage} DMG`, sx + 12, lbY + 66, 13, TEXT_WHITE, 'left');
    });
  }

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'boss-card.png' });
}

module.exports = {
  renderPetCard,
  renderFishingCard,
  renderBossCard,
};
