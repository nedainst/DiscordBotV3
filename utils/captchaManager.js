let Captcha = null;
try {
  ({ Captcha } = require('captcha-canvas'));
} catch (err) {
  console.warn('⚠️ [CAPTCHA WARN] captcha-canvas/skia-canvas tidak tersedia di OS host:', err.message);
}

/**
 * Kumpulan Simbol Emoji Ramah Pengguna & Mudah Dikenali
 * Cocok untuk verifikasi cepat di Mobile / Desktop
 */
const EMOJI_POOL = [
  { key: 'apple', emoji: '🍎', label: 'Apel Merah' },
  { key: 'pizza', emoji: '🍕', label: 'Potongan Pizza' },
  { key: 'rocket', emoji: '🚀', label: 'Roket Angkasa' },
  { key: 'cat', emoji: '🐱', label: 'Kucing Lucu' },
  { key: 'diamond', emoji: '💎', label: 'Berlian Permata' },
  { key: 'car', emoji: '🚗', label: 'Mobil Merah' },
  { key: 'coffee', emoji: '☕', label: 'Cangkir Kopi' },
  { key: 'game', emoji: '🎮', label: 'Stik Game' },
  { key: 'crown', emoji: '👑', label: 'Mahkota Emas' },
  { key: 'burger', emoji: '🍔', label: 'Burger Lezat' },
  { key: 'dog', emoji: '🐶', label: 'Anjing Setia' },
  { key: 'icecream', emoji: '🍦', label: 'Es Krim Cone' },
  { key: 'lightning', emoji: '⚡', label: 'Kilat Petir' },
  { key: 'headphones', emoji: '🎧', label: 'Headphone' },
  { key: 'gift', emoji: '🎁', label: 'Kotak Hadiah' },
  { key: 'balloon', emoji: '🎈', label: 'Balon Merah' },
  { key: 'bell', emoji: '🔔', label: 'Lonceng Emas' },
  { key: 'fire', emoji: '🔥', label: 'Kobaran Api' },
  { key: 'star', emoji: '⭐', label: 'Bintang Emas' },
  { key: 'heart', emoji: '❤️', label: 'Hati Merah' },
];

/**
 * Captcha & Challenge Session Manager Mutakhir
 * Dilengkapi dengan Canvas Image Generator, Emoji Matcher, Smart Math, Anti-Brute-Force Lockout, dan TTL Cleanup
 */
class CaptchaManager {
  constructor() {
    this.sessions = new Map();
    this.lockouts = new Map();
    this.attemptsTracker = new Map();
    // Karakter alfanumerik tanpa ambigu (menghindari 0, O, 1, I, l)
    this.charset = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

    // Pembersihan sesi berkala setiap 5 menit
    setInterval(() => this.cleanupExpired(), 5 * 60 * 1000).unref();
  }

  /**
   * Cek apakah user sedang terkunci akibat terlalu banyak percobaan salah
   */
  isLocked(userId) {
    const lockUntil = this.lockouts.get(userId);
    if (!lockUntil) return { locked: false, remainingSec: 0 };

    if (Date.now() < lockUntil) {
      const remainingSec = Math.ceil((lockUntil - Date.now()) / 1000);
      return { locked: true, remainingSec };
    }

    this.lockouts.delete(userId);
    this.attemptsTracker.delete(userId);
    return { locked: false, remainingSec: 0 };
  }

  /**
   * Catat percobaan salah dan kunci user jika melampaui batas percobaan
   */
  recordFailedAttempt(userId, maxAttempts = 3, lockMinutes = 5) {
    const currentAttempts = (this.attemptsTracker.get(userId) || 0) + 1;
    this.attemptsTracker.set(userId, currentAttempts);

    const session = this.sessions.get(userId);
    if (session) {
      session.attempts = currentAttempts;
    }

    if (currentAttempts >= maxAttempts) {
      const lockUntil = Date.now() + lockMinutes * 60 * 1000;
      this.lockouts.set(userId, lockUntil);
      this.sessions.delete(userId);
      this.attemptsTracker.delete(userId);
      return {
        locked: true,
        attempts: currentAttempts,
        maxAttempts,
        remainingAttempts: 0,
        lockMinutes,
      };
    }

    return {
      locked: false,
      attempts: currentAttempts,
      maxAttempts,
      remainingAttempts: Math.max(0, maxAttempts - currentAttempts),
    };
  }

  /**
   * Reset lockout user
   */
  clearLockout(userId) {
    this.lockouts.delete(userId);
    this.attemptsTracker.delete(userId);
  }

  /**
   * Hasilkan kode alfanumerik acak
   */
  generateCode(length = 6) {
    let result = '';
    for (let i = 0; i < length; i++) {
      const randomIndex = Math.floor(Math.random() * this.charset.length);
      result += this.charset[randomIndex];
    }
    return result;
  }

  /**
   * 1. Mode Mutakhir: Canvas Image Captcha
   * Menghasilkan gambar Captcha nyata dengan distorsi, jejak garis (trace), dan decoy noise
   */
  createImageSession(userId, maxAttempts = 3, ttlMs = 5 * 60 * 1000) {
    try {
      const captcha = new Captcha(320, 110);
      captcha.async = false;
      captcha.drawTrace();
      captcha.drawCaptcha();
      captcha.addDecoy();

      const buffer = captcha.png;
      const code = captcha.text;
      const expiresAt = Date.now() + ttlMs;

      this.sessions.set(userId, {
        type: 'image',
        code,
        buffer,
        attempts: 0,
        maxAttempts,
        expiresAt,
      });

      return { buffer, code };
    } catch (err) {
      console.error('[CAPTCHA IMAGE GENERATION ERROR]', err);
      // Fallback ke string jika canvas gagal
      const fallbackCode = this.generateCode(6);
      this.sessions.set(userId, {
        type: 'text',
        code: fallbackCode,
        attempts: 0,
        maxAttempts,
        expiresAt: Date.now() + ttlMs,
      });
      return { buffer: null, code: fallbackCode };
    }
  }

  /**
   * 2. Mode Mutakhir: Emoji Match Challenge
   * Memilih 1 target emoji dan 3 decoy acak dalam urutan teracak
   */
  createEmojiSession(userId, maxAttempts = 3, ttlMs = 5 * 60 * 1000) {
    // Acak kolam emoji
    const shuffledPool = [...EMOJI_POOL].sort(() => 0.5 - Math.random());
    const target = shuffledPool[0];
    const distractors = shuffledPool.slice(1, 4);

    // Gabungkan dan acak ulang 4 opsi tombol
    const options = [target, ...distractors].sort(() => 0.5 - Math.random());

    const expiresAt = Date.now() + ttlMs;
    this.sessions.set(userId, {
      type: 'emoji',
      targetKey: target.key,
      targetEmoji: target.emoji,
      targetLabel: target.label,
      options,
      attempts: 0,
      maxAttempts,
      expiresAt,
    });

    return {
      targetKey: target.key,
      targetEmoji: target.emoji,
      targetLabel: target.label,
      options,
    };
  }

  /**
   * 3. Mode Matematika Cerdas (Penjumlahan, Pengurangan Positif, Perkalian Ringan)
   */
  createMathSession(userId, maxAttempts = 3, ttlMs = 5 * 60 * 1000) {
    const types = ['add', 'sub', 'mul'];
    const chosenType = types[Math.floor(Math.random() * types.length)];
    let question = '';
    let code = '';

    if (chosenType === 'mul') {
      const a = Math.floor(Math.random() * 8) + 2; // 2..9
      const b = Math.floor(Math.random() * 8) + 2; // 2..9
      question = `${a} × ${b}`;
      code = String(a * b);
    } else if (chosenType === 'sub') {
      const a = Math.floor(Math.random() * 50) + 30; // 30..79
      const b = Math.floor(Math.random() * 25) + 5; // 5..29
      question = `${a} − ${b}`;
      code = String(a - b);
    } else {
      const a = Math.floor(Math.random() * 45) + 12;
      const b = Math.floor(Math.random() * 45) + 12;
      question = `${a} + ${b}`;
      code = String(a + b);
    }

    const expiresAt = Date.now() + ttlMs;
    this.sessions.set(userId, {
      type: 'math',
      question,
      code,
      attempts: 0,
      maxAttempts,
      expiresAt,
    });

    return { question, code };
  }

  /**
   * 4. Mode Teks Alfanumerik Acak
   */
  createSession(userId, maxAttempts = 3, ttlMs = 5 * 60 * 1000) {
    const code = this.generateCode(6);
    const expiresAt = Date.now() + ttlMs;

    this.sessions.set(userId, {
      type: 'text',
      code,
      attempts: 0,
      maxAttempts,
      expiresAt,
    });

    return code;
  }

  /**
   * Ambil data sesi aktif user
   */
  getSession(userId) {
    const session = this.sessions.get(userId);
    if (!session) return null;

    if (Date.now() > session.expiresAt) {
      this.sessions.delete(userId);
      return null;
    }

    return session;
  }

  /**
   * Validasi jawaban Emoji Match
   */
  validateEmoji(userId, chosenKey) {
    const session = this.getSession(userId);
    if (!session || session.type !== 'emoji') {
      return { valid: false, reason: 'EXPIRED' };
    }

    const isMatch = chosenKey === session.targetKey;
    if (isMatch) {
      this.sessions.delete(userId);
      this.attemptsTracker.delete(userId);
      return { valid: true };
    }

    return {
      valid: false,
      reason: 'MISMATCH',
      expected: session.targetLabel,
      targetEmoji: session.targetEmoji,
    };
  }

  /**
   * Validasi jawaban Teks / Math / Image Captcha
   */
  validate(userId, inputCode) {
    const session = this.getSession(userId);
    if (!session) {
      return { valid: false, reason: 'EXPIRED' };
    }

    const actualCode = session.code;
    const isValid = (inputCode || '').trim().toUpperCase() === actualCode.toUpperCase();
    if (isValid) {
      this.sessions.delete(userId);
      this.attemptsTracker.delete(userId);
      return { valid: true };
    }

    return { valid: false, reason: 'MISMATCH', expected: actualCode };
  }

  /**
   * Hapus sesi user secara manual
   */
  deleteSession(userId) {
    this.sessions.delete(userId);
    this.attemptsTracker.delete(userId);
  }

  /**
   * Membersihkan sesi yang sudah lewat batas kadaluarsa
   */
  cleanupExpired() {
    const now = Date.now();
    for (const [userId, session] of this.sessions.entries()) {
      if (now > session.expiresAt) {
        this.sessions.delete(userId);
      }
    }
    for (const [userId, lockUntil] of this.lockouts.entries()) {
      if (now > lockUntil) {
        this.lockouts.delete(userId);
      }
    }
  }
}

module.exports = new CaptchaManager();
