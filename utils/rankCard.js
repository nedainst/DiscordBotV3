let Canvas = null;
let loadImage = null;
let isSkiaAvailable = false;

try {
  const skia = require('skia-canvas');
  Canvas = skia.Canvas;
  loadImage = skia.loadImage;
  isSkiaAvailable = true;
} catch (e) {
  console.warn('⚠️ [CANVAS WARN] skia-canvas tidak tersedia untuk rank card:', e.message);
}

const { AttachmentBuilder } = require('discord.js');
const { getRankTier } = require('./levelManager.js');

// In-memory cache gambar avatar & background dengan TTL
const imageCache = new Map();

async function loadSafeImage(source, timeoutMs = 2500) {
  if (!source || typeof source !== 'string' || !loadImage) return null;
  const clean = source.trim();
  if (!clean) return null;

  const cached = imageCache.get(clean);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.img;
  }

  try {
    let img = null;
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      const res = await fetch(clean, { signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) return null;
      const arrayBuffer = await res.arrayBuffer();
      img = await loadImage(Buffer.from(arrayBuffer));
    }

    if (img) {
      if (imageCache.size >= 50) {
        const oldest = imageCache.keys().next().value;
        imageCache.delete(oldest);
      }
      imageCache.set(clean, { img, expiresAt: Date.now() + 15 * 60 * 1000 });
      return img;
    }
  } catch (err) {
    console.warn(`[RANK CARD IMAGE] Gagal memuat (${clean.substring(0, 35)}...):`, err.message);
  }
  return null;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawImageCover(ctx, img, dx, dy, dWidth, dHeight) {
  const imgWidth = img.naturalWidth || img.width;
  const imgHeight = img.naturalHeight || img.height;
  if (!imgWidth || !imgHeight) {
    ctx.drawImage(img, dx, dy, dWidth, dHeight);
    return;
  }
  const imgRatio = imgWidth / imgHeight;
  const targetRatio = dWidth / dHeight;
  let sx, sy, sWidth, sHeight;
  if (imgRatio > targetRatio) {
    sHeight = imgHeight;
    sWidth = imgHeight * targetRatio;
    sx = (imgWidth - sWidth) / 2;
    sy = 0;
  } else {
    sWidth = imgWidth;
    sHeight = imgWidth / targetRatio;
    sx = 0;
    sy = (imgHeight - sHeight) / 2;
  }
  ctx.drawImage(img, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight);
}

function truncateText(text, maxLen) {
  if (!text) return '';
  return text.length > maxLen ? text.substring(0, maxLen - 1) + '…' : text;
}

function formatDurationShort(seconds) {
  if (!seconds || seconds <= 0) return '0m';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}j ${minutes}m`;
  return `${minutes}m`;
}

/**
 * Membuat Kartu Peringkat (Rank Card) Ultra Modern & Futuristik
 */
async function generateRankCard({
  username = 'Pengguna',
  displayName = 'Pengguna',
  avatarUrl = '',
  rank = 1,
  level = 0,
  totalXp = 0,
  currentLevelXp = 0,
  nextLevelXp = 100,
  progressPercent = 0,
  messages = 0,
  voiceSeconds = 0,
  serverName = 'Server Komunitas',
}) {
  if (!isSkiaAvailable || !Canvas) return null;

  const width = 900;
  const height = 300;
  const canvas = new Canvas(width, height);
  const ctx = canvas.getContext('2d');

  const tier = getRankTier(level);
  const fontFam = "'Segoe UI', 'Inter', -apple-system, BlinkMacSystemFont, Roboto, sans-serif";

  // 1. Background Luar Dinamis (Cosmic Obsidian Mesh)
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#0a0d16');
  bgGrad.addColorStop(0.5, '#0f172a');
  bgGrad.addColorStop(1, '#080b12');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Efek Nebula / Glow Aksen di Pojok Kanan Atas & Kiri Bawah
  ctx.save();
  const auraTop = ctx.createRadialGradient(width * 0.85, 40, 10, width * 0.85, 40, 260);
  auraTop.addColorStop(0, `${tier.color}35`);
  auraTop.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = auraTop;
  ctx.fillRect(0, 0, width, height);

  const auraBottom = ctx.createRadialGradient(80, height * 0.85, 10, 80, height * 0.85, 240);
  auraBottom.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
  auraBottom.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = auraBottom;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // Partikel Bintang / Cyber Mesh Halus
  ctx.save();
  for (let i = 0; i < 45; i++) {
    const px = (i * 197) % width;
    const py = (i * 131) % height;
    ctx.fillStyle = `rgba(255, 255, 255, ${(i % 5) * 0.12 + 0.15})`;
    ctx.beginPath();
    ctx.arc(px, py, (i % 2) + 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2. Glassmorphism Card Frame Utama
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 22, 18, width - 44, height - 36, 20);
  ctx.fill();
  ctx.stroke();

  // Border Garis Atas Menyala (Accent Glow)
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(50, 18);
  ctx.lineTo(width - 50, 18);
  ctx.stroke();
  ctx.restore();

  // 3. Avatar Pengguna
  const avatarX = 125;
  const avatarY = height / 2;
  const avatarRadius = 66;

  // Glow Ring Avatar
  ctx.save();
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 4.5;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 20;
  ctx.beginPath();
  ctx.arc(avatarX, avatarY, avatarRadius + 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Muat Avatar Aman
  const avatarImg = await loadSafeImage(avatarUrl, 2500);

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarX, avatarY, avatarRadius, 0, Math.PI * 2);
  ctx.clip();
  if (avatarImg) {
    drawImageCover(ctx, avatarImg, avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
  } else {
    ctx.fillStyle = tier.color;
    ctx.fillRect(avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
  }
  ctx.restore();

  // Status Indicator Dot di Bawah Avatar
  ctx.save();
  ctx.fillStyle = '#22c55e';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(avatarX + 46, avatarY + 46, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 4. Informasi Nama & Peringkat Pengguna
  const contentX = 225;

  // Tier Badge Pill
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.strokeStyle = `${tier.color}70`;
  ctx.lineWidth = 1;
  roundRect(ctx, contentX, 42, 175, 28, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = tier.color;
  ctx.font = `bold 13px ${fontFam}`;
  ctx.fillText(`${tier.emoji} ${tier.name}`, contentX + 14, 61);
  ctx.restore();

  // Nama Pengguna (Display Name & Username Tag)
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 28px ${fontFam}`;
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 8;
  const nameStr = truncateText(displayName, 16);
  ctx.fillText(nameStr, contentX, 104);

  const nameWidth = ctx.measureText(nameStr).width;
  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 16px ${fontFam}`;
  ctx.fillText(`@${truncateText(username, 14)}`, contentX + nameWidth + 10, 104);
  ctx.restore();

  // 5. Statistik Peringkat & Level (Kanan Atas)
  ctx.save();
  ctx.textAlign = 'right';

  // Badges Level & Rank
  // LEVEL Badge
  ctx.fillStyle = '#38bdf8';
  ctx.font = `bold 14px ${fontFam}`;
  ctx.fillText('LEVEL', width - 50, 58);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 36px ${fontFam}`;
  ctx.shadowColor = '#38bdf8';
  ctx.shadowBlur = 10;
  ctx.fillText(String(level), width - 50, 96);

  // RANK Badge
  const levelTextWidth = ctx.measureText(String(level)).width;
  const rankRightX = width - 50 - levelTextWidth - 36;

  ctx.fillStyle = '#94a3b8';
  ctx.font = `bold 14px ${fontFam}`;
  ctx.shadowBlur = 0;
  ctx.fillText('RANK', rankRightX, 58);

  ctx.fillStyle = tier.color;
  ctx.font = `800 36px ${fontFam}`;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 12;
  ctx.fillText(`#${rank}`, rankRightX, 96);
  ctx.restore();

  // 6. Progress Bar XP Modern
  const barX = contentX;
  const barY = 145;
  const barWidth = width - contentX - 52;
  const barHeight = 26;

  // Latar Bar
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, barX, barY, barWidth, barHeight, 13);
  ctx.fill();
  ctx.stroke();

  // Bar Terisi (Gradient Terang)
  const fillWidth = Math.max(14, Math.min(barWidth, (barWidth * progressPercent) / 100));
  const fillGrad = ctx.createLinearGradient(barX, 0, barX + fillWidth, 0);
  fillGrad.addColorStop(0, '#06b6d4');
  fillGrad.addColorStop(0.5, '#3b82f6');
  fillGrad.addColorStop(1, tier.color);

  ctx.fillStyle = fillGrad;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 10;
  roundRect(ctx, barX, barY, fillWidth, barHeight, 13);
  ctx.fill();
  ctx.restore();

  // Teks XP di Atas/Samping Bar
  ctx.save();
  ctx.font = `bold 13px ${fontFam}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(
    `${Number(currentLevelXp).toLocaleString('id-ID')} / ${Number(nextLevelXp).toLocaleString('id-ID')} XP`,
    barX + 10,
    barY - 8
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(
    `${progressPercent}% Menuju Level ${level + 1}`,
    barX + barWidth - 4,
    barY - 8
  );
  ctx.restore();

  // 7. Footer Activity Badges (Pesan & Voice Time)
  ctx.save();
  const badgeY = 202;
  const badgeHeight = 32;

  // Badge 1: Total XP
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  roundRect(ctx, contentX, badgeY, 170, badgeHeight, 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 13px ${fontFam}`;
  ctx.fillText(`⭐ ${Number(totalXp).toLocaleString('id-ID')} Total XP`, contentX + 14, badgeY + 21);

  // Badge 2: Pesan Chat
  const b2X = contentX + 182;
  roundRect(ctx, b2X, badgeY, 140, badgeHeight, 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillText(`💬 ${Number(messages).toLocaleString('id-ID')} Pesan`, b2X + 14, badgeY + 21);

  // Badge 3: Voice Duration
  const b3X = b2X + 152;
  roundRect(ctx, b3X, badgeY, 145, badgeHeight, 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillText(`🎙️ ${formatDurationShort(voiceSeconds)} Suara`, b3X + 14, badgeY + 21);

  // Watermark Server di Pojok Kanan Bawah
  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748b';
  ctx.font = `500 12px ${fontFam}`;
  ctx.fillText(`${truncateText(serverName, 26)} • Sistem Leveling`, width - 52, badgeY + 21);
  ctx.restore();

  const buffer = await canvas.toBuffer('png');
  return new AttachmentBuilder(buffer, { name: `rank-${username}-${Date.now()}.png` });
}

/**
 * Membuat Kartu Gambar Notifikasi Level Up yang Mewah
 */
async function generateLevelUpCard({
  username = 'Pengguna',
  displayName = 'Pengguna',
  avatarUrl = '',
  level = 1,
  serverName = 'Server Komunitas',
  roleName = null,
}) {
  if (!isSkiaAvailable || !Canvas) return null;

  const width = 800;
  const height = 250;
  const canvas = new Canvas(width, height);
  const ctx = canvas.getContext('2d');

  const tier = getRankTier(level);
  const fontFam = "'Segoe UI', 'Inter', -apple-system, BlinkMacSystemFont, Roboto, sans-serif";

  // Latar Belakang Gradien Mewah
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#090d16');
  bg.addColorStop(0.5, '#131b2e');
  bg.addColorStop(1, '#0b0f19');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Glowing Aura
  ctx.save();
  const aura = ctx.createRadialGradient(width * 0.75, height * 0.3, 10, width * 0.75, height * 0.3, 260);
  aura.addColorStop(0, `${tier.color}45`);
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // Kartu Luar
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 2;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 14;
  roundRect(ctx, 16, 16, width - 32, height - 32, 18);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Avatar
  const avatarX = 110;
  const avatarY = height / 2;
  const avatarRadius = 58;

  ctx.save();
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 4;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(avatarX, avatarY, avatarRadius + 3, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(avatarX, avatarY, avatarRadius, 0, Math.PI * 2);
  ctx.clip();
  const avatarImg = await loadSafeImage(avatarUrl, 2500);
  if (avatarImg) {
    drawImageCover(ctx, avatarImg, avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
  } else {
    ctx.fillStyle = tier.color;
    ctx.fillRect(avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
  }
  ctx.restore();

  // Teks Header & Ucapan
  const contentX = 205;

  ctx.save();
  ctx.font = `bold 16px ${fontFam}`;
  ctx.fillStyle = tier.color;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 10;
  ctx.fillText('🎉 CONGRATULATIONS! • NAIK LEVEL', contentX, 68);

  ctx.font = `800 36px ${fontFam}`;
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#000000';
  ctx.shadowBlur = 8;
  ctx.fillText(truncateText(displayName, 18), contentX, 116);

  ctx.font = `600 18px ${fontFam}`;
  ctx.fillStyle = '#93c5fd';
  ctx.fillText(`Berhasil mencapai ${tier.emoji} Level ${level} di ${truncateText(serverName, 22)}!`, contentX, 152);

  // Jika dapat role reward
  if (roleName) {
    ctx.fillStyle = 'rgba(234, 179, 8, 0.15)';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1;
    roundRect(ctx, contentX, 172, 380, 36, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.font = `bold 14px ${fontFam}`;
    ctx.fillText(`🎁 Hadiah Role Terbuka: @${truncateText(roleName, 24)}`, contentX + 16, 195);
  }
  ctx.restore();

  const buffer = await canvas.toBuffer('png');
  return new AttachmentBuilder(buffer, { name: `levelup-${username}-${Date.now()}.png` });
}

module.exports = {
  generateRankCard,
  generateLevelUpCard,
};
