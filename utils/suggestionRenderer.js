const { AttachmentBuilder } = require('discord.js');
const { PixelCanvas } = require('./games/pixelCanvas.js');

const TEXT_WHITE = '#F8FAFC';
const TEXT_SOFT = '#CBD5E1';
const TEXT_MUTED = '#94A3B8';

function cleanAscii(str, maxLen = 28) {
  const s = String(str || '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
  if (!s) return '-';
  return s.length > maxLen ? `${s.slice(0, maxLen - 2)}..` : s;
}

function renderSuggestionRoadmapCard(guildName, stats) {
  const w = 760;
  const h = 340;
  const canvas = new PixelCanvas(w, h, '#070B14');

  // Modern deep indigo-to-slate gradient background with soft ambient glows
  canvas.fillLinearGradientRect(12, 12, w - 24, h - 24, 22, '#131C38', '#090F1E', 140);
  canvas.fillRadialGlow(130, 175, 175, '#6366F1', 55);
  canvas.fillRadialGlow(w - 110, 80, 165, '#10B981', 42);
  canvas.strokeRoundedRect(12, 12, w - 24, h - 24, 22, 2, '#6366F1', 180);

  // Header glass bar
  canvas.drawGlassPanel(28, 26, w - 56, 42, 12, '#0D152B', '#818CF8', 190);
  canvas.drawFontText(`ROADMAP & ASPIRASI  •  ${cleanAscii(guildName, 18).toUpperCase()}`, 46, 39, 15, TEXT_WHITE, 'left');

  canvas.fillLinearGradientRect(w - 186, 33, 150, 28, 8, '#4F46E5', '#06B6D4', 0);
  canvas.drawFontText(`${stats.total} TOTAL IDE`, w - 111, 40, 13, TEXT_WHITE, 'center');

  // Left: Circular Approval/Implementation Rate Gauge
  const decided = (stats.acceptedCount || 0) + (stats.implementedCount || 0) + (stats.rejectedCount || 0);
  const positive = (stats.acceptedCount || 0) + (stats.implementedCount || 0);
  const acceptPct = decided > 0 ? Math.round((positive / decided) * 100) : 0;

  const cx = 128;
  const cy = 186;
  const gaugeCol = acceptPct >= 60 ? '#34D399' : acceptPct >= 30 ? '#FBBF24' : '#38BDF8';
  canvas.fillCircle(cx, cy, 70, '#0B1224', 225);
  canvas.strokeCircle(cx, cy, 58, 10, '#1E293B', 220);
  if (acceptPct > 0) {
    canvas.strokeArc(cx, cy, 58, 10, -90, -90 + Math.max(14, Math.round((acceptPct / 100) * 360)), gaugeCol, 255);
  }
  canvas.drawFontText(`${acceptPct}%`, cx, cy - 20, 32, TEXT_WHITE, 'center');
  canvas.drawFontText('DISETUJUI', cx, cy + 16, 11, gaugeCol, 'center');
  canvas.drawFontText(`${positive} DITERIMA / RILIS`, cx, cy + 84, 12, TEXT_MUTED, 'center');

  // Right Top: 4 Compact Glass KPI Tiles
  const rx = 228;
  const rw = 500;
  const tileW = 116;
  const gap = 12;
  const kpis = [
    { label: 'VOTING', val: stats.votingCount || 0, col: '#38BDF8' },
    { label: 'REVIEW', val: stats.reviewCount || 0, col: '#A855F7' },
    { label: 'DISETUJUI', val: stats.acceptedCount || 0, col: '#22C55E' },
    { label: 'DIRILIS', val: stats.implementedCount || 0, col: '#06B6D4' },
  ];

  kpis.forEach((k, i) => {
    const tx = rx + i * (tileW + gap);
    canvas.drawGlassPanel(tx, 84, tileW, 74, 12, '#101830', k.col, 200);
    canvas.fillRoundedRect(tx + 16, 86, tileW - 32, 3, 1.5, k.col);
    canvas.drawFontText(k.label, tx + tileW / 2, 98, 11, TEXT_MUTED, 'center');
    canvas.drawFontText(String(k.val), tx + tileW / 2, 118, 26, k.col, 'center');
  });

  // Right Bottom: Top 3 Most-Supported Ideas
  const listY = 172;
  canvas.drawGlassPanel(rx, listY, rw, 138, 14, '#0F162B', '#FFFFFF', 195);
  canvas.drawFontText('TOP 3 USULAN PALING DIDUKUNG KOMUNITAS', rx + 18, listY + 13, 12, '#FBBF24', 'left');

  const top3 = (stats.topUpvoted || []).slice(0, 3);
  if (top3.length === 0) {
    canvas.drawFontText('BELUM ADA USULAN MASUK - JADILAH YANG PERTAMA!', rx + rw / 2, listY + 70, 14, TEXT_MUTED, 'center');
  } else {
    const rankColors = ['#FBBF24', '#E2E8F0', '#FB923C'];
    top3.forEach((s, i) => {
      const iy = listY + 38 + i * 31;
      const up = Array.isArray(s.upvotes) ? s.upvotes.length : 0;
      const down = Array.isArray(s.downvotes) ? s.downvotes.length : 0;
      const net = up - down;
      const netStr = net >= 0 ? `+${net}` : `${net}`;

      canvas.fillRoundedRect(rx + 14, iy, rw - 28, 25, 7, '#16203B', 200);
      canvas.drawFontText(`#${i + 1}`, rx + 26, iy + 6, 13, rankColors[i], 'left');
      canvas.drawFontText(cleanAscii(s.title, 32), rx + 58, iy + 6, 13, TEXT_WHITE, 'left');
      canvas.drawFontText(`${netStr} (${up} UP)`, rx + rw - 24, iy + 6, 12, '#34D399', 'right');
    });
  }

  return new AttachmentBuilder(canvas.toPngBuffer(), { name: 'sug-roadmap.png' });
}

module.exports = {
  renderSuggestionRoadmapCard,
};
