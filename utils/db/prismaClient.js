/**
 * Database Singleton Client (Prisma ORM)
 * Menyediakan koneksi terpusat dengan graceful shutdown dan penanganan BigInt.
 */

require('dotenv').config();

// Fallback otomatis jika DATABASE_URL belum disetel di .env hosting
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'file:./dev.db';
}

let PrismaClient;
try {
  ({ PrismaClient } = require('@prisma/client'));
} catch (err) {
  if (err.code === 'MODULE_NOT_FOUND' && (err.message.includes('.prisma/client') || err.message.includes('@prisma/client'))) {
    console.log('[DATABASE] ⚠️ Prisma Client belum ter-generate! Mencoba auto-generate (npx prisma generate)...');
    try {
      const { execSync } = require('child_process');
      execSync('npx prisma generate', { stdio: 'inherit' });
      ({ PrismaClient } = require('@prisma/client'));
      console.log('[DATABASE] ✅ Prisma Client berhasil di-generate secara otomatis!');
    } catch (genErr) {
      console.error('[DATABASE] ❌ Gagal auto-generate Prisma Client:', genErr.message);
      throw err;
    }
  } else {
    throw err;
  }
}

// BigInt JSON serialization polyfill
if (!BigInt.prototype.toJSON) {
  BigInt.prototype.toJSON = function () {
    return this.toString();
  };
}

let prisma;

if (!global.__prismaInstance) {
  global.__prismaInstance = new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error']
  });
}

prisma = global.__prismaInstance;

/**
 * Verifikasi koneksi database
 */
async function connectDatabase() {
  try {
    await prisma.$connect();
    // Aktifkan SQLite WAL mode & tuning cache agar baca/tulis paralel jauh lebih cepat tanpa lock
    if ((process.env.DATABASE_URL || '').startsWith('file:')) {
      await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;').catch(() => {});
      await prisma.$queryRawUnsafe('PRAGMA synchronous = NORMAL;').catch(() => {});
      await prisma.$queryRawUnsafe('PRAGMA busy_timeout = 5000;').catch(() => {});
      await prisma.$queryRawUnsafe('PRAGMA cache_size = -16000;').catch(() => {});
    }
    console.log('[DATABASE] ✅ Berhasil terhubung ke database (Prisma ORM • WAL Mode).');
    return true;
  } catch (error) {
    console.error('[DATABASE] ❌ Gagal terhubung ke database:', error.message);
    return false;
  }
}

/**
 * Tutup koneksi saat aplikasi dihentikan
 */
async function disconnectDatabase() {
  try {
    await prisma.$disconnect();
    console.log('[DATABASE] ℹ️ Koneksi database ditutup dengan aman.');
  } catch (error) {
    console.error('[DATABASE] ❌ Error saat menutup database:', error.message);
  }
}

module.exports = {
  prisma,
  connectDatabase,
  disconnectDatabase
};
