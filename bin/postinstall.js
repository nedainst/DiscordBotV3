const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('🔧 [POSTINSTALL] Menyiapkan dependensi binary hosting...');

// 1. Gandakan index.js ke *.js untuk kompatibilitas Pterodactyl egg
try {
  fs.copyFileSync('index.js', '*.js');
  console.log('✅ [POSTINSTALL] File kompatibilitas *.js berhasil dibuat.');
} catch (e) {
  // Abaikan di Windows karena * bukan karakter nama file yang valid di Windows NTFS
}

// 2. Unduh binary native skia-canvas untuk arsitektur hosting Linux saat ini
const skiaPrebuild = path.join(__dirname, '..', 'node_modules', 'skia-canvas', 'lib', 'prebuild.mjs');
if (fs.existsSync(skiaPrebuild)) {
  try {
    console.log('📦 [POSTINSTALL] Mengunduh binary Linux skia-canvas...');
    execSync(`node "${skiaPrebuild}" download --or-compile`, { stdio: 'inherit' });
    console.log('✅ [POSTINSTALL] Binary native skia-canvas berhasil terpasang!');
  } catch (err) {
    console.warn('⚠️ [POSTINSTALL WARN] Gagal mengunduh binary skia-canvas:', err.message);
  }
}

// 3. Otomatis generate Prisma Client agar '.prisma/client/default' langsung tersedia
try {
  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = 'file:./dev.db';
  }
  console.log('📦 [POSTINSTALL] Menjalankan Prisma Generate...');
  execSync('npx prisma generate', { stdio: 'inherit' });
  console.log('✅ [POSTINSTALL] Prisma Client berhasil dibuat!');

  console.log('🗄️ [POSTINSTALL] Menyelaraskan tabel database SQLite (Prisma db push)...');
  execSync('npx prisma db push --skip-generate', { stdio: 'inherit' });
  console.log('✅ [POSTINSTALL] Tabel database Prisma siap digunakan!');
} catch (err) {
  console.warn('⚠️ [POSTINSTALL WARN] Prisma setup:', err.message);
}

console.log('🎉 [POSTINSTALL] Persiapan hosting selesai!\n');
