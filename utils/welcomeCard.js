let Canvas = null;
let loadImage = null;
let isSkiaAvailable = false;

try {
  const skia = require('skia-canvas');
  Canvas = skia.Canvas;
  loadImage = skia.loadImage;
  isSkiaAvailable = true;
} catch (e) {
  console.warn('⚠️ [CANVAS WARN] skia-canvas native binary tidak cocok dengan arsitektur OS host:', e.message);
  console.warn('💡 [INFO] Sistem pesan sambutan akan otomatis menggunakan Rich Discord Embed & GIF.');
}

const { AttachmentBuilder } = require('discord.js');
const path = require('path');
const fs = require('fs');

/**
 * Pilihan Font Keren Bawaan dengan Fallback Andal
 */
const FONT_PRESETS = {
  modern: "'Segoe UI', 'Inter', -apple-system, BlinkMacSystemFont, Roboto, sans-serif",
  futuristic: "'Bahnschrift', 'Impact', 'Segoe UI', sans-serif",
  cyber: "'Cascadia Code', 'Cascadia Mono', 'Courier New', monospace",
  elegant: "'Century Gothic', 'Georgia', 'Cambria', serif",
  gaming: "'Impact', 'Trebuchet MS', 'Arial Black', sans-serif",
  casual: "'Comic Sans MS', 'Segoe UI', cursive, sans-serif",
};

/**
 * Palet Warna & Konfigurasi Preset Background Bawaan
 */
const BG_PRESETS = {
  galaxy: {
    name: 'Cosmic Galaxy',
    gradient: ['#0f0c29', '#302b63', '#24243e'],
    accent: '#a855f7',
    stars: true,
  },
  cyberpunk: {
    name: 'Cyberpunk Neon',
    gradient: ['#05051a', '#1a0b2e', '#2c0b47'],
    accent: '#06b6d4',
    grid: true,
  },
  sunset: {
    name: 'Sunset Horizon',
    gradient: ['#1a0826', '#4a154b', '#7b1e58', '#b83b5e'],
    accent: '#f59e0b',
  },
  midnight: {
    name: 'Midnight Obsidian',
    gradient: ['#0b0d14', '#121622', '#1a1f30'],
    accent: '#5865f2',
    circles: true,
  },
  emerald: {
    name: 'Mystic Emerald',
    gradient: ['#061a14', '#0d3829', '#14533d'],
    accent: '#10b981',
  },
  anime_sky: {
    name: 'Anime Twilight',
    gradient: ['#1e1b4b', '#312e81', '#4c1d95', '#831843'],
    accent: '#38bdf8',
    stars: true,
  },
  crystal: {
    name: 'Dark Crystal',
    gradient: ['#180828', '#2d0a4e', '#4c0b6b'],
    accent: '#e879f9',
    grid: true,
  },
};

/**
 * Menggambar gambar ke Canvas dengan mode cover proporsional (seperti CSS object-fit: cover)
 * Memastikan gambar TIDAK melar / gepeng / terdistorsi apapun rasio aslinya (16:9, 1:1, 9:16, dsb.)
 * Pemotongan dilakukan simetris tepat di tengah (center-cropped).
 */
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
    // Gambar lebih lebar dari rasio kanvas: potong sisi kiri dan kanan (center horizontal)
    sHeight = imgHeight;
    sWidth = imgHeight * targetRatio;
    sx = (imgWidth - sWidth) / 2;
    sy = 0;
  } else {
    // Gambar lebih tinggi dari rasio kanvas: potong sisi atas dan bawah (center vertical)
    sWidth = imgWidth;
    sHeight = imgWidth / targetRatio;
    sx = 0;
    sy = (imgHeight - sHeight) / 2;
  }

  ctx.drawImage(img, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight);
}

// In-memory cache untuk gambar remote/lokal dengan TTL & batas ukuran (Anti-Leak)
const imageMemoryCache = new Map();

async function loadSafeImage(source, timeoutMs = 3000) {
  if (!source || typeof source !== 'string' || !loadImage) return null;
  const clean = source.trim();
  if (!clean) return null;

  const cached = imageMemoryCache.get(clean);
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
    } else if (fs.existsSync(clean)) {
      img = await loadImage(clean);
    }

    if (img) {
      // Jaga ukuran cache agar tidak melebihi 50 item
      if (imageMemoryCache.size >= 50) {
        const oldestKey = imageMemoryCache.keys().next().value;
        imageMemoryCache.delete(oldestKey);
      }
      imageMemoryCache.set(clean, { img, expiresAt: Date.now() + 15 * 60 * 1000 });
      return img;
    }
  } catch (err) {
    console.warn(`[WELCOME CARD IMAGE] Gagal memuat gambar (${clean.substring(0, 40)}...):`, err.message);
  }
  return null;
}

/**
 * Menggambar Latar Belakang Procedural atau Custom Uploaded Image
 */
async function drawBackground(ctx, width, height, preset = 'galaxy', customBgUrl = null) {
  // Cek apakah ada custom background (URL web atau file upload lokal)
  if (customBgUrl) {
    try {
      let imageSource = customBgUrl;
      // Jika merupakan file upload lokal di folder public/uploads
      if (customBgUrl.startsWith('/uploads/') || customBgUrl.startsWith('uploads/')) {
        const cleanPath = customBgUrl.startsWith('/') ? customBgUrl.substring(1) : customBgUrl;
        const localPath = path.join(__dirname, '../dashboard/public', cleanPath);
        if (fs.existsSync(localPath)) {
          imageSource = localPath;
        }
      }

      const customImg = await loadSafeImage(imageSource, 3500);
      if (customImg) {
        // Render dengan mode Cover proporsional (Cegah gambar melar / stretch)
        drawImageCover(ctx, customImg, 0, 0, width, height);

        // 1. Lapisan Base Dark Overlay untuk kontras teks
        ctx.fillStyle = 'rgba(10, 14, 23, 0.45)';
        ctx.fillRect(0, 0, width, height);

        // 2. Cinematic Gradient Overlay (memberi kesan mewah dan kontras elegan)
        const overlayGrad = ctx.createLinearGradient(0, 0, width, height);
        overlayGrad.addColorStop(0, 'rgba(15, 23, 42, 0.65)');
        overlayGrad.addColorStop(0.45, 'rgba(15, 23, 42, 0.2)');
        overlayGrad.addColorStop(1, 'rgba(15, 23, 42, 0.7)');
        ctx.fillStyle = overlayGrad;
        ctx.fillRect(0, 0, width, height);

        // 3. Subtle Vignette Effect di sudut-sudut gambar
        const vignette = ctx.createRadialGradient(
          width / 2,
          height / 2,
          height * 0.35,
          width / 2,
          height / 2,
          width * 0.75
        );
        vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vignette.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, width, height);

        // 4. Subtle Border
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, width - 2, height - 2);
        ctx.restore();

        return;
      }
    } catch (err) {
      console.warn('[WELCOME CARD] Gagal memuat custom background, beralih ke preset:', err.message);
    }
  }

  const p = BG_PRESETS[preset] || BG_PRESETS.galaxy;

  // 1. Base Gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  const stops = p.gradient;
  stops.forEach((c, idx) => {
    grad.addColorStop(idx / (stops.length - 1), c);
  });
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 2. Efek Bintang / Kosmik
  if (p.stars) {
    ctx.save();
    for (let i = 0; i < 75; i++) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      const r = Math.random() * 2;
      const a = Math.random() * 0.8 + 0.2;
      ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Nebula glow
    const glowGrad = ctx.createRadialGradient(width * 0.75, height * 0.25, 20, width * 0.75, height * 0.25, 300);
    glowGrad.addColorStop(0, 'rgba(168, 85, 247, 0.35)');
    glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glowGrad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 3. Efek Grid Cyber
  if (p.grid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.1)';
    ctx.lineWidth = 1;
    const step = 32;
    for (let x = 0; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Efek Geometris
  if (p.circles) {
    ctx.save();
    const aura = ctx.createRadialGradient(width * 0.2, height * 0.8, 20, width * 0.2, height * 0.8, 300);
    aura.addColorStop(0, 'rgba(88, 101, 242, 0.28)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Vignette halus di tepi kartu
  const vig = ctx.createRadialGradient(width / 2, height / 2, width * 0.35, width / 2, height / 2, width * 0.72);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(0, 0, 0, 0.65)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  // Border kartu luar
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, width - 3, height - 3);
}

/**
 * Membuat Gambar Banner Kartu Welcome / Leave yang Keren
 */
async function generateWelcomeCard({
  type = 'welcome',
  username = 'Pengguna',
  avatarUrl = '',
  serverName = 'Server Komunitas',
  memberCount = 1,
  title = '',
  subtitle = '',
  layout = 'modern_left',
  fontPreset = 'modern',
  bgPreset = 'galaxy',
  customBgUrl = null,
  accentColor = null,
}) {
  if (!isSkiaAvailable || !Canvas) {
    return null;
  }

  const width = 850;
  const height = 340;
  const canvas = new Canvas(width, height);
  const ctx = canvas.getContext('2d');

  const defaultAccent = type === 'welcome' ? '#5865f2' : '#f43f5e';
  const accent = accentColor || defaultAccent;
  const mainTitle = title || (type === 'welcome' ? 'SELAMAT DATANG!' : 'SAMPAI JUMPA!');
  const fontFam = FONT_PRESETS[fontPreset] || FONT_PRESETS.modern;

  // 1. Gambar Background
  await drawBackground(ctx, width, height, bgPreset, customBgUrl);

  // 2. Muat Avatar Pengguna (Dengan timeout 2.5s & anti-freeze)
  let avatarImg = null;
  if (avatarUrl) {
    avatarImg = await loadSafeImage(avatarUrl, 2500);
  }

  // 3. Render Berdasarkan Template Layout
  if (layout === 'classic_center') {
    // ==========================================
    // LAYOUT 1: CLASSIC CENTER
    // ==========================================
    const centerX = width / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 20, 32, 0.55)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 40, 25, width - 80, height - 50, 20);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const avatarY = 115;
    const avatarRadius = 58;

    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 24;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(centerX, avatarY, avatarRadius + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, avatarY, avatarRadius, 0, Math.PI * 2);
    ctx.clip();
    if (avatarImg) {
      drawImageCover(ctx, avatarImg, centerX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(centerX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
    }
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `bold 22px ${fontFam}`;
    ctx.fillStyle = accent;
    ctx.fillText(mainTitle, centerX, 215);

    ctx.font = `bold 32px ${fontFam}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(truncateText(username, 24), centerX, 255);

    ctx.font = `500 16px ${fontFam}`;
    ctx.fillStyle = '#cbd5e1';
    const sub = subtitle || (type === 'welcome'
      ? `Selamat datang di ${truncateText(serverName, 26)} • Member #${memberCount}`
      : `Meninggalkan ${truncateText(serverName, 26)} • Sisa ${memberCount} Anggota`);
    ctx.fillText(sub, centerX, 288);
    ctx.restore();

  } else if (layout === 'cyberpunk_hud') {
    // ==========================================
    // LAYOUT 2: CYBERPUNK HUD (SCI-FI CORNERS & NEON)
    // ==========================================
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 10;

    // Corner HUD Brackets
    const bLen = 30;
    // Top-left
    ctx.beginPath(); ctx.moveTo(25, 25 + bLen); ctx.lineTo(25, 25); ctx.lineTo(25 + bLen, 25); ctx.stroke();
    // Top-right
    ctx.beginPath(); ctx.moveTo(width - 25 - bLen, 25); ctx.lineTo(width - 25, 25); ctx.lineTo(width - 25, 25 + bLen); ctx.stroke();
    // Bottom-left
    ctx.beginPath(); ctx.moveTo(25, height - 25 - bLen); ctx.lineTo(25, height - 25); ctx.lineTo(25 + bLen, height - 25); ctx.stroke();
    // Bottom-right
    ctx.beginPath(); ctx.moveTo(width - 25 - bLen, height - 25); ctx.lineTo(width - 25, height - 25); ctx.lineTo(width - 25, height - 25 - bLen); ctx.stroke();
    ctx.restore();

    // Dark Semi-transparent Card
    ctx.save();
    ctx.fillStyle = 'rgba(5, 10, 20, 0.75)';
    ctx.fillRect(40, 40, width - 80, height - 80);
    ctx.restore();

    // Hexagonal / Square Avatar Frame
    const avatarX = 145;
    const avatarY = height / 2;
    const avatarRadius = 68;

    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarRadius + 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarRadius, 0, Math.PI * 2);
    ctx.clip();
    if (avatarImg) {
      drawImageCover(ctx, avatarImg, avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
    }
    ctx.restore();

    // Tech HUD Text
    ctx.save();
    ctx.textAlign = 'left';

    ctx.font = `bold 14px ${fontFam}`;
    ctx.fillStyle = accent;
    ctx.fillText(`// SYSTEM NOTICE // ${mainTitle}`, 250, 105);

    ctx.font = `800 36px ${fontFam}`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = accent;
    ctx.shadowBlur = 8;
    ctx.fillText(truncateText(username, 20), 250, 155);

    ctx.font = `500 17px ${fontFam}`;
    ctx.fillStyle = '#a5f3fc';
    const sub = subtitle || (type === 'welcome'
      ? `ACCESS GRANTED: ${truncateText(serverName, 26)}`
      : `CONNECTION TERMINATED: ${truncateText(serverName, 26)}`);
    ctx.fillText(sub, 250, 195);

    // Member Pill
    ctx.fillStyle = 'rgba(6, 182, 212, 0.15)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    roundRect(ctx, 250, 218, 230, 36, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#22d3ee';
    ctx.font = `bold 14px ${fontFam}`;
    ctx.fillText(`STATUS: ID #${memberCount} ACTIVE`, 268, 241);
    ctx.restore();

  } else if (layout === 'cosmic_orbit') {
    // ==========================================
    // LAYOUT 3: COSMIC ORBIT (PLANETARY AURA & RINGS)
    // ==========================================
    const avatarX = 155;
    const avatarY = height / 2;
    const avatarRadius = 66;

    // Orbital Ellipse Ring around Avatar
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(avatarX, avatarY, avatarRadius + 30, avatarRadius + 10, Math.PI / 4, 0, Math.PI * 2);
    ctx.stroke();

    // Small Satellite Dot on Orbit
    const satX = avatarX + (avatarRadius + 26) * Math.cos(Math.PI / 4);
    const satY = avatarY + (avatarRadius + 26) * Math.sin(Math.PI / 4);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(satX, satY, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Avatar Circle
    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 20;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarRadius + 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarRadius, 0, Math.PI * 2);
    ctx.clip();
    if (avatarImg) {
      drawImageCover(ctx, avatarImg, avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
    }
    ctx.restore();

    // Celestial Typography
    ctx.save();
    ctx.textAlign = 'left';

    ctx.font = `bold 16px ${fontFam}`;
    ctx.fillStyle = accent;
    ctx.fillText(`✨ ${mainTitle}`, 270, 105);

    ctx.font = `bold 38px ${fontFam}`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 10;
    ctx.fillText(truncateText(username, 18), 270, 155);

    ctx.font = `500 17px ${fontFam}`;
    ctx.fillStyle = '#e2e8f0';
    const sub = subtitle || (type === 'welcome'
      ? `Selamat mendarat di ${truncateText(serverName, 26)}!`
      : `Meninggalkan orbit ${truncateText(serverName, 26)}.`);
    ctx.fillText(sub, 270, 195);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    roundRect(ctx, 270, 218, 220, 38, 19);
    ctx.fill();

    ctx.fillStyle = '#a855f7';
    ctx.font = `bold 15px ${fontFam}`;
    ctx.fillText(`🪐 Penjelajah #${memberCount}`, 292, 242);
    ctx.restore();

  } else if (layout === 'vip_badge') {
    // ==========================================
    // LAYOUT 4: VIP LUXURY BADGE (GOLD & ACCENT ELEGANCE)
    // ==========================================
    // Outer Gold/Accent Double Border Card
    ctx.save();
    ctx.fillStyle = 'rgba(15, 12, 24, 0.8)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    roundRect(ctx, 35, 25, width - 70, height - 50, 18);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 1;
    roundRect(ctx, 42, 32, width - 84, height - 64, 12);
    ctx.stroke();
    ctx.restore();

    // Avatar
    const avatarX = 145;
    const avatarY = height / 2;
    const avatarRadius = 66;

    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarRadius + 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarRadius, 0, Math.PI * 2);
    ctx.clip();
    if (avatarImg) {
      drawImageCover(ctx, avatarImg, avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
    }
    ctx.restore();

    // VIP Texts
    ctx.save();
    ctx.textAlign = 'left';

    ctx.font = `bold 16px ${fontFam}`;
    ctx.fillStyle = accent;
    ctx.fillText(`👑 ${mainTitle}`, 255, 105);

    ctx.font = `bold 38px ${fontFam}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(truncateText(username, 18), 255, 155);

    ctx.font = `500 17px ${fontFam}`;
    ctx.fillStyle = '#e2e8f0';
    const sub = subtitle || (type === 'welcome'
      ? `Selamat bergabung di ${truncateText(serverName, 26)}`
      : `Telah meninggalkan ${truncateText(serverName, 26)}`);
    ctx.fillText(sub, 255, 195);

    ctx.fillStyle = accent;
    roundRect(ctx, 255, 220, 200, 36, 18);
    ctx.fill();

    ctx.fillStyle = '#0a0d14';
    ctx.font = `800 14px ${fontFam}`;
    ctx.fillText(`⭐ MEMBER #${memberCount}`, 280, 243);
    ctx.restore();

  } else if (layout === 'minimalist_glass') {
    // ==========================================
    // LAYOUT 5: MINIMALIST GLASS
    // ==========================================
    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 24, 0.7)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    roundRect(ctx, 35, 30, width - 70, height - 60, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 15;
    roundRect(ctx, 35, 30, 8, height - 60, 4);
    ctx.fill();
    ctx.restore();

    const avatarX = 135;
    const avatarY = height / 2;
    const avatarRadius = 65;

    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarRadius + 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarRadius, 0, Math.PI * 2);
    ctx.clip();
    if (avatarImg) {
      drawImageCover(ctx, avatarImg, avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
    }
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'left';
    ctx.font = `bold 15px ${fontFam}`;
    ctx.fillStyle = accent;
    ctx.fillText(mainTitle, 240, 115);

    ctx.font = `bold 36px ${fontFam}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(truncateText(username, 20), 240, 165);

    ctx.font = `500 18px ${fontFam}`;
    ctx.fillStyle = '#94a3b8';
    const sub = subtitle || truncateText(serverName, 32);
    ctx.fillText(sub, 240, 205);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    roundRect(ctx, 240, 225, 200, 36, 18);
    ctx.fill();

    ctx.fillStyle = '#38bdf8';
    ctx.font = `bold 14px ${fontFam}`;
    ctx.fillText(`👥 Member #${memberCount}`, 260, 248);
    ctx.restore();

  } else {
    // ==========================================
    // LAYOUT 6: MODERN LEFT (DEFAULT)
    // ==========================================
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 30, 25, width - 60, height - 50, 22);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const avatarX = 145;
    const avatarY = height / 2;
    const avatarRadius = 72;

    ctx.save();
    ctx.shadowColor = accent;
    ctx.shadowBlur = 28;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarRadius + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(avatarX, avatarY, avatarRadius, 0, Math.PI * 2);
    ctx.clip();
    if (avatarImg) {
      drawImageCover(ctx, avatarImg, avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(avatarX - avatarRadius, avatarY - avatarRadius, avatarRadius * 2, avatarRadius * 2);
    }
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'left';

    ctx.font = `800 17px ${fontFam}`;
    ctx.fillStyle = accent;
    ctx.fillText(mainTitle, 260, 105);

    ctx.font = `800 38px ${fontFam}`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 12;
    ctx.fillText(truncateText(username, 18), 260, 155);

    ctx.font = `500 17px ${fontFam}`;
    ctx.fillStyle = '#cbd5e1';
    const descText = subtitle || (type === 'welcome'
      ? `Selamat bergabung di ${truncateText(serverName, 26)}!`
      : `Telah meninggalkan ${truncateText(serverName, 26)}.`);
    ctx.fillText(descText, 260, 195);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 1;
    roundRect(ctx, 260, 220, 220, 40, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = `bold 15px ${fontFam}`;
    ctx.fillText(`🎉 Anggota ke-${memberCount}`, 280, 245);
    ctx.restore();
  }

  const buffer = await canvas.toBuffer('png');
  const filename = `${type}-card-${Date.now()}.png`;

  return new AttachmentBuilder(buffer, { name: filename });
}

// Helper: Round Rectangle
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

// Helper: Truncate Text
function truncateText(text, maxLen) {
  if (!text) return '';
  return text.length > maxLen ? text.substring(0, maxLen - 1) + '…' : text;
}

module.exports = {
  generateWelcomeCard,
  BG_PRESETS,
  FONT_PRESETS,
};
