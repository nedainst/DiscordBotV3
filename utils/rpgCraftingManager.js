const crypto = require('crypto');
const { prisma } = require('./db/prismaClient.js');
const economyService = require('./economyService.js');
const { levelAchievementManager } = require('./levelAchievementManager.js');
const eventBus = require('./integrations/eventBus.js');

// Bank Kata Bahasa Indonesia untuk Mini-Game Tebak Kata (110+ kata lintas 10 kategori)
const WORD_BANK = [
  // Teknologi
  { word: 'KOMPUTER', hint: 'Perangkat elektronik untuk mengolah data dan komputasi.', category: 'Teknologi' },
  { word: 'ALGORITMA', hint: 'Langkah logis dan sistematis dalam pemecahan masalah.', category: 'Teknologi' },
  { word: 'INTERNET', hint: 'Jaringan komunikasi global yang menghubungkan miliaran perangkat.', category: 'Teknologi' },
  { word: 'DATABASE', hint: 'Kumpulan data terstruktur yang disimpan secara elektronik.', category: 'Teknologi' },
  { word: 'ENKRIPSI', hint: 'Proses mengacak data agar hanya bisa dibaca pihak berwenang.', category: 'Teknologi' },
  { word: 'FIREWALL', hint: 'Sistem keamanan jaringan yang menyaring lalu lintas berbahaya.', category: 'Teknologi' },
  { word: 'PROSESOR', hint: 'Otak utama komputer yang mengeksekusi instruksi program.', category: 'Teknologi' },
  { word: 'JARINGAN', hint: 'Sistem yang menghubungkan dua atau lebih perangkat untuk bertukar data.', category: 'Teknologi' },
  { word: 'APLIKASI', hint: 'Perangkat lunak yang dirancang untuk menjalankan tugas tertentu bagi pengguna.', category: 'Teknologi' },
  { word: 'SATELIT', hint: 'Benda buatan yang mengorbit bumi untuk komunikasi dan pemetaan.', category: 'Teknologi' },
  { word: 'SERVER', hint: 'Komputer khusus yang menyediakan layanan dan data ke klien.', category: 'Teknologi' },
  { word: 'WEBSITE', hint: 'Kumpulan halaman daring yang diakses melalui peramban.', category: 'Teknologi' },

  // Geografi
  { word: 'NUSANTARA', hint: 'Istilah sebutan kesatuan kepulauan di Indonesia.', category: 'Geografi' },
  { word: 'SAMUDERA', hint: 'Laut luas yang membentang di permukaan bumi.', category: 'Geografi' },
  { word: 'KHATULISTIWA', hint: 'Garis imajiner yang membagi bumi menjadi belahan utara dan selatan.', category: 'Geografi' },
  { word: 'PEGUNUNGAN', hint: 'Rangkaian gunung yang saling bersambungan dan memanjang.', category: 'Geografi' },
  { word: 'SAVANA', hint: 'Padang rumput luas yang diselingi beberapa pohon besar.', category: 'Geografi' },
  { word: 'ARCHIPELAGO', hint: 'Sebutan internasional untuk gugusan atau negara kepulauan.', category: 'Geografi' },
  { word: 'SEMENANJUNG', hint: 'Daratan yang menjorok ke laut dan dikelilingi air di tiga sisinya.', category: 'Geografi' },
  { word: 'LEMBAH', hint: 'Wilayah daratan rendah yang berada di antara bukit atau gunung.', category: 'Geografi' },
  { word: 'DANAU', hint: 'Cekungan luas di daratan yang terisi air tawar maupun asin.', category: 'Geografi' },
  { word: 'GURUN', hint: 'Wilayah kering dengan curah hujan sangat rendah dan hamparan pasir.', category: 'Geografi' },
  { word: 'DELTA', hint: 'Endapan tanah subur berbentuk segitiga di muara sungai.', category: 'Geografi' },

  // Sains & Astronomi
  { word: 'BINTANG', hint: 'Benda langit yang mampu memancarkan cahayanya sendiri.', category: 'Astronomi' },
  { word: 'GRAVITASI', hint: 'Gaya tarik alami yang menarik semua benda bermassa.', category: 'Sains' },
  { word: 'ROBOTIKA', hint: 'Cabang teknologi yang merancang dan membuat mesin otomatis.', category: 'Sains' },
  { word: 'GALAKSI', hint: 'Kumpulan miliaran bintang, gas, dan debu di ruang angkasa.', category: 'Astronomi' },
  { word: 'FOTOSINTESIS', hint: 'Proses tumbuhan mengubah cahaya matahari menjadi energi makanan.', category: 'Sains' },
  { word: 'ATMOSFER', hint: 'Lapisan gas yang menyelimuti planet bumi.', category: 'Sains' },
  { word: 'MOLEKUL', hint: 'Gabungan dua atom atau lebih yang terikat secara kimiawi.', category: 'Sains' },
  { word: 'GERHANA', hint: 'Fenomena terhalangnya cahaya matahari atau bulan oleh benda langit lain.', category: 'Astronomi' },
  { word: 'NEBULA', hint: 'Awan raksasa debu dan gas tempat lahirnya bintang baru.', category: 'Astronomi' },
  { word: 'EKOSISTEM', hint: 'Interaksi timbal balik antara makhluk hidup dan lingkungannya.', category: 'Sains' },
  { word: 'ELEKTRON', hint: 'Partikel subatomik bermuatan listrik negatif.', category: 'Sains' },
  { word: 'TELESKOP', hint: 'Alat optik untuk mengamati benda langit yang sangat jauh.', category: 'Astronomi' },

  // Kuliner Indonesia & Dunia
  { word: 'RENDANG', hint: 'Masakan daging bersantan dan rempah khas Minangkabau yang mendunia.', category: 'Kuliner' },
  { word: 'PEMPEK', hint: 'Olahan ikan dan sagu khas Palembang yang disantap dengan kuah cuko.', category: 'Kuliner' },
  { word: 'MARTABAK', hint: 'Jajanan malam populer di Indonesia yang tersedia versi manis dan telur.', category: 'Kuliner' },
  { word: 'GUDEG', hint: 'Hidangan nangka muda manis khas Yogyakarta.', category: 'Kuliner' },
  { word: 'RAWON', hint: 'Sup daging sapi berkuah hitam pekat dari kluwek khas Jawa Timur.', category: 'Kuliner' },
  { word: 'SOTO', hint: 'Hidangan berkuah kuning atau bening khas Nusantara dengan aneka isian.', category: 'Kuliner' },
  { word: 'KLEPON', hint: 'Kue tradisional bulat hijau berisi gula merah cair dan taburan kelapa.', category: 'Kuliner' },
  { word: 'SERABI', hint: 'Jajanan pasar dari tepung beras yang dimasak di atas tungku tanah liat.', category: 'Kuliner' },
  { word: 'ESPRESSO', hint: 'Ekstrak kopi pekat yang diseduh dengan tekanan air panas tinggi.', category: 'Kuliner' },
  { word: 'CROISSANT', hint: 'Roti berlapis renyah berbentuk bulan sabit asal Prancis.', category: 'Kuliner' },
  { word: 'RAMEN', hint: 'Mi kuah gurih khas Jepang dengan topping telur, nori, dan daging.', category: 'Kuliner' },

  // Hewan & Alam
  { word: 'KOMODO', hint: 'Kadal purba raksasa endemik asal Nusa Tenggara Timur.', category: 'Hewan' },
  { word: 'CENDERAWASIH', hint: 'Burung surga berbulu indah endemik dari Papua.', category: 'Hewan' },
  { word: 'ORANGUTAN', hint: 'Primata besar berbulu cokelat kemerahan penghuni hutan Kalimantan dan Sumatra.', category: 'Hewan' },
  { word: 'LUMBALUMBA', hint: 'Mamalia laut cerdas yang berkomunikasi dengan ekolokasi.', category: 'Hewan' },
  { word: 'BUNGLON', hint: 'Reptil yang mampu mengubah warna kulitnya untuk kamuflase.', category: 'Hewan' },
  { word: 'PINGUIN', hint: 'Burung tak bisa terbang yang jago berenang di perairan dingin.', category: 'Hewan' },
  { word: 'RAJAWALI', hint: 'Burung pemangsa besar dengan penglihatan sangat tajam.', category: 'Hewan' },
  { word: 'KOALA', hint: 'Hewan berkantung asal Australia yang gemar memakan daun eukaliptus.', category: 'Hewan' },
  { word: 'TERUMBU', hint: 'Struktur bawah laut tempat hidup ribuan spesies ikan dan karang.', category: 'Alam' },
  { word: 'PELANGI', hint: 'Lengkungan tujuh warna yang muncul setelah hujan terkena cahaya matahari.', category: 'Alam' },

  // Budaya & Sejarah
  { word: 'BOROBUDUR', hint: 'Candi Buddha terbesar di dunia yang terletak di Jawa Tengah.', category: 'Budaya' },
  { word: 'WAYANG', hint: 'Seni pertunjukan bayangan tradisional Nusantara yang diakui UNESCO.', category: 'Budaya' },
  { word: 'ANGKLUNG', hint: 'Alat musik bambu asal Jawa Barat yang dimainkan dengan cara digoyangkan.', category: 'Budaya' },
  { word: 'BATIK', hint: 'Kain bermotif khas Indonesia yang dibuat menggunakan malam dan canting.', category: 'Budaya' },
  { word: 'GAMELAN', hint: 'Ansambel musik tradisional Jawa dan Bali dengan instrumen perkusi.', category: 'Budaya' },
  { word: 'MAJAPAHIT', hint: 'Kerajaan maritim besar Nusantara yang mencapai puncak kejayaan di era Hayam Wuruk.', category: 'Sejarah' },
  { word: 'SRIWIJAYA', hint: 'Kerajaan maritim kuno berpusat di Sumatra yang menguasai jalur perdagangan.', category: 'Sejarah' },
  { word: 'PROKLAMASI', hint: 'Pernyataan resmi kemerdekaan bangsa Indonesia pada 17 Agustus 1945.', category: 'Sejarah' },
  { word: 'PENDOPO', hint: 'Bangunan terbuka luas di bagian depan rumah tradisional Jawa.', category: 'Budaya' },
  { word: 'KERIS', hint: 'Senjata tikam tradisional berbilah berkelok khas Nusantara.', category: 'Budaya' },

  // Game & Hiburan
  { word: 'MINECRAFT', hint: 'Game sandbox kotak-kotak tempat pemain bebas membangun dunia.', category: 'Game' },
  { word: 'VALORANT', hint: 'Game tembak-menembak taktis 5v5 dengan agen berkekuatan unik.', category: 'Game' },
  { word: 'ESPORTS', hint: 'Kompetisi olahraga elektronik tingkat profesional.', category: 'Game' },
  { word: 'SPEEDRUN', hint: 'Tantangan menamatkan video game dalam waktu secepat mungkin.', category: 'Game' },
  { word: 'MULTIPLAYER', hint: 'Mode permainan yang memungkinkan banyak orang bermain bersamaan.', category: 'Game' },
  { word: 'CONTROLLER', hint: 'Alat genggam dengan tombol dan analog untuk mengendalikan permainan.', category: 'Game' },
  { word: 'CHECKPOINT', hint: 'Titik penyimpanan otomatis agar pemain tidak mengulang dari awal.', category: 'Game' },
  { word: 'INVENTORY', hint: 'Tas virtual tempat menyimpan item dan perlengkapan karakter game.', category: 'Game' },
  { word: 'STREAMER', hint: 'Kreator konten yang menyiarkan permainan atau aktivitasnya secara langsung.', category: 'Media' },
  { word: 'PRAMBORS', hint: 'Siaran audio radio legendaris di Indonesia.', category: 'Media' },

  // Olahraga
  { word: 'BULUTANGKIS', hint: 'Olahraga raket dan kok yang menjadi andalan medali emas Indonesia.', category: 'Olahraga' },
  { word: 'MARATON', hint: 'Lomba lari jarak jauh dengan lintasan sepanjang 42 kilometer.', category: 'Olahraga' },
  { word: 'BASKET', hint: 'Olahraga beregu yang bertujuan memasukkan bola ke dalam ring lawan.', category: 'Olahraga' },
  { word: 'PANAHAN', hint: 'Olahraga ketepatan membidik sasaran menggunakan busur dan anak panah.', category: 'Olahraga' },
  { word: 'RENANG', hint: 'Olahraga air yang melatih seluruh otot tubuh melalui berbagai gaya.', category: 'Olahraga' },
  { word: 'FUTSAL', hint: 'Permainan sepak bola dalam ruangan dengan lima pemain per tim.', category: 'Olahraga' },
  { word: 'ATLETIK', hint: 'Induk cabang olahraga yang meliputi lari, lompat, dan lempar.', category: 'Olahraga' },
  { word: 'OLIMPIADE', hint: 'Pesta olahraga internasional terbesar yang digelar setiap empat tahun.', category: 'Olahraga' },

  // Musik & Seni
  { word: 'SIMFONI', hint: 'Komposisi musik orkestra megah yang terdiri dari beberapa bagian.', category: 'Musik' },
  { word: 'HARMONI', hint: 'Perpaduan beberapa nada yang terdengar selaras dan indah.', category: 'Musik' },
  { word: 'AKUSTIK', hint: 'Instrumen musik yang menghasilkan suara alami tanpa pengeras listrik.', category: 'Musik' },
  { word: 'MELODI', hint: 'Rangkaian nada berirama yang menjadi jiwa utama sebuah lagu.', category: 'Musik' },
  { word: 'KANVAS', hint: 'Media kain berbingkai tempat pelukis menuangkan karyanya.', category: 'Seni' },
  { word: 'KALIGRAFI', hint: 'Seni menulis huruf dengan goresan yang indah dan artistik.', category: 'Seni' },
  { word: 'ORCHESTRA', hint: 'Kelompok besar pemusik yang memainkan beragam alat musik bersama.', category: 'Musik' },
  { word: 'TEATER', hint: 'Seni pertunjukan drama yang dipentaskan secara langsung di atas panggung.', category: 'Seni' },

  // Karakter & Pengetahuan Umum
  { word: 'INTEGRITAS', hint: 'Prinsip kejujuran dan konsistensi moral yang tinggi.', category: 'Karakter' },
  { word: 'KREATIF', hint: 'Kemampuan dalam menciptakan atau melahirkan gagasan baru.', category: 'Karakter' },
  { word: 'KOLABORASI', hint: 'Kerja sama antar pihak untuk mencapai tujuan bersama.', category: 'Karakter' },
  { word: 'INOVASI', hint: 'Pembaruan atau penemuan solusi baru yang lebih efektif.', category: 'Karakter' },
  { word: 'DISIPLIN', hint: 'Sikap patuh dan konsisten terhadap aturan serta komitmen.', category: 'Karakter' },
  { word: 'RESILIENSI', hint: 'Kemampuan bangkit dan beradaptasi saat menghadapi kesulitan.', category: 'Karakter' },
  { word: 'EMPATI', hint: 'Kemampuan memahami dan merasakan kondisi perasaan orang lain.', category: 'Karakter' },
  { word: 'PERPUSTAKAAN', hint: 'Tempat penyimpanan dan peminjaman koleksi buku serta sumber ilmu.', category: 'Umum' },
  { word: 'ENSIKLOPEDIA', hint: 'Buku rujukan besar yang merangkum berbagai cabang pengetahuan.', category: 'Umum' },
  { word: 'LABORATORIUM', hint: 'Ruangan khusus untuk melakukan penelitian dan eksperimen ilmiah.', category: 'Umum' },
  { word: 'DEMOKRASI', hint: 'Sistem pemerintahan dari rakyat, oleh rakyat, dan untuk rakyat.', category: 'Umum' },
  { word: 'DIPLOMASI', hint: 'Seni bernegosiasi dan menjalin hubungan baik antar negara atau pihak.', category: 'Umum' },
  { word: 'NAVIGASI', hint: 'Ilmu menentukan arah dan posisi dalam perjalanan darat, laut, maupun udara.', category: 'Umum' },
  { word: 'ARSITEKTUR', hint: 'Seni dan ilmu merancang bangunan serta tata ruang.', category: 'Umum' },
  { word: 'INVESTASI', hint: 'Penanaman modal atau aset untuk memperoleh keuntungan di masa depan.', category: 'Umum' },
];

// Active Word Guess Sessions: channelId -> sessionData
const activeWordGuessSessions = new Map();
// Riwayat 15 kata terakhir per channel agar tidak cepat berulang
const recentWordsByChannel = new Map();

// Default Quest Templates
const DEFAULT_QUESTS = [
  {
    questId: 'DAILY_CHAT_10',
    category: 'DAILY',
    target: 10,
    rewardCoins: 100n,
    rewardXp: 50n,
    description: 'Kirim 10 pesan obrolan di server.',
  },
  {
    questId: 'DAILY_PLAY_GAME',
    category: 'DAILY',
    target: 3,
    rewardCoins: 150n,
    rewardXp: 75n,
    description: 'Bermain mini-game tebak kata atau game lainnya sebanyak 3 kali.',
  },
  {
    questId: 'DAILY_CRAFT',
    category: 'DAILY',
    target: 1,
    rewardCoins: 200n,
    rewardXp: 100n,
    description: 'Selesaikan 1 kali pembuatan item (crafting) resep RPG.',
  },
];

class RpgCraftingManager {
  // -----------------------------------------------------------------
  // 1. MINI-GAME TEBAK KATA (WORD GUESS)
  // -----------------------------------------------------------------

  /**
   * Mengacak huruf dari kata untuk anagram
   */
  scrambleWord(word) {
    const chars = word.split('');
    for (let i = chars.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    // Pastikan tidak sama persis dengan kata asli jika panjang > 3
    const scrambled = chars.join('');
    if (scrambled === word && word.length > 3) {
      return this.scrambleWord(word);
    }
    return scrambled;
  }

  /**
   * Memulai sesi permainan tebak kata di sebuah channel
   */
  startWordGuess(channelId, { guildId, startedBy }) {
    if (activeWordGuessSessions.has(channelId)) {
      return { success: false, reason: 'ALREADY_ACTIVE', message: 'Masih ada permainan tebak kata yang sedang berlangsung di saluran ini!' };
    }

    // Hindari pengulangan kata dari 15 sesi terakhir di channel yang sama
    const recent = recentWordsByChannel.get(channelId) || [];
    const pool = WORD_BANK.filter((w) => !recent.includes(w.word));
    const candidates = pool.length > 0 ? pool : WORD_BANK;
    const item = candidates[crypto.randomInt(0, candidates.length)];

    const nextRecent = [...recent, item.word].slice(-15);
    recentWordsByChannel.set(channelId, nextRecent);

    const scrambled = this.scrambleWord(item.word);

    // Hadiah dinamis berdasarkan panjang/tingkat kesulitan kata
    const isHard = item.word.length >= 10;
    const isMedium = item.word.length >= 8;
    const rewardCoins = isHard ? 100 : isMedium ? 75 : 50;
    const rewardXp = isHard ? 60 : isMedium ? 45 : 30;

    const session = {
      guildId,
      channelId,
      startedBy,
      word: item.word,
      hint: item.hint,
      category: item.category,
      scrambled,
      rewardCoins,
      rewardXp,
      startedAt: Date.now(),
      attemptsCount: 0,
    };

    activeWordGuessSessions.set(channelId, session);

    return {
      success: true,
      scrambled,
      hint: item.hint,
      category: item.category,
      wordLength: item.word.length,
      rewardCoins: session.rewardCoins,
      rewardXp: session.rewardXp,
    };
  }

  /**
   * Mengambil sesi aktif di sebuah channel
   */
  getWordGuessSession(channelId) {
    return activeWordGuessSessions.get(channelId) || null;
  }

  /**
   * Mengirim tebakan kata dari pemain
   */
  async submitGuess(channelId, userId, rawGuess) {
    const session = activeWordGuessSessions.get(channelId);
    if (!session) {
      return { success: false, reason: 'NO_SESSION', message: 'Tidak ada permainan aktif.' };
    }

    const cleanGuess = (rawGuess || '').trim().toUpperCase();
    session.attemptsCount++;

    if (cleanGuess === session.word) {
      // TEBAKAN BENAR!
      activeWordGuessSessions.delete(channelId);

      // Berikan koin ekonomi & XP secara atomik
      await economyService.modifyBalance({
        guildId: session.guildId,
        userId,
        amount: session.rewardCoins,
        type: 'GAME_REWARD',
        description: `Hadiah Menang Tebak Kata (${session.word})`,
        idempotencyKey: `wordguess_${session.startedAt}_${userId}`,
      });

      await levelAchievementManager.awardXp({
        guildId: session.guildId,
        userId,
        amount: session.rewardXp,
        source: 'admin',
        cooldownMs: 0,
      });

      // Catat progress quest
      await this.recordQuestActivity(session.guildId, userId, 'PLAY_GAME', 1);

      eventBus.emitDomainEvent('GAME_WIN', {
        guildId: session.guildId,
        userId,
        game: 'TEBAK_KATA',
        word: session.word,
        rewardCoins: session.rewardCoins,
      });

      return {
        correct: true,
        word: session.word,
        rewardCoins: session.rewardCoins,
        rewardXp: session.rewardXp,
        attemptsCount: session.attemptsCount,
      };
    }

    return {
      correct: false,
      attemptsCount: session.attemptsCount,
    };
  }

  /**
   * Menghentikan paksa sesi permainan di channel
   */
  endWordGuess(channelId) {
    const session = activeWordGuessSessions.get(channelId);
    activeWordGuessSessions.delete(channelId);
    return session;
  }

  // -----------------------------------------------------------------
  // 2. SISTEM CRAFTING RESEP RPG (ACID TRANSACTION)
  // -----------------------------------------------------------------

  /**
   * Mendaftarkan resep crafting baru
   */
  async createRecipe(guildId, {
    resultItem,
    resultCount = 1,
    requiredItems = [], // [{ name: 'Batu Besi', count: 2 }, { name: 'Kayu Ek', count: 1 }]
    costKoin = 0,
  }) {
    if (!resultItem || !Array.isArray(requiredItems) || requiredItems.length === 0) {
      throw new Error('resultItem dan requiredItems wajib diisi!');
    }

    return prisma.craftingRecipe.upsert({
      where: { guildId_resultItem: { guildId, resultItem: resultItem.trim() } },
      update: {
        resultCount: Math.max(1, Number(resultCount) || 1),
        requiredItemsJson: JSON.stringify(requiredItems),
        costKoin: BigInt(Math.max(0, costKoin)),
        active: true,
      },
      create: {
        guildId,
        resultItem: resultItem.trim(),
        resultCount: Math.max(1, Number(resultCount) || 1),
        requiredItemsJson: JSON.stringify(requiredItems),
        costKoin: BigInt(Math.max(0, costKoin)),
        active: true,
      },
    });
  }

  /**
   * Mengambil seluruh daftar resep crafting server
   */
  async getRecipes(guildId) {
    const list = await prisma.craftingRecipe.findMany({
      where: { guildId, active: true },
      orderBy: { resultItem: 'asc' },
    });

    return list.map((r) => ({
      ...r,
      costKoin: Number(r.costKoin),
      requiredItems: JSON.parse(r.requiredItemsJson || '[]'),
    }));
  }

  /**
   * Menghapus resep crafting
   */
  async deleteRecipe(guildId, resultItem) {
    await prisma.craftingRecipe.delete({
      where: { guildId_resultItem: { guildId, resultItem: resultItem.trim() } },
    });
    return true;
  }

  /**
   * Membuat item dari resep menggunakan transaksi atomik (Anti Double-Spending)
   */
  async craftItem(guildId, userId, resultItemName) {
    const recipe = await prisma.craftingRecipe.findUnique({
      where: { guildId_resultItem: { guildId, resultItem: resultItemName.trim() } },
    });

    if (!recipe || !recipe.active) {
      throw new Error(`Resep untuk '${resultItemName}' tidak ditemukan atau tidak aktif.`);
    }

    const requiredItems = JSON.parse(recipe.requiredItemsJson || '[]');
    const costKoin = recipe.costKoin;

    // Transaksi Atomik Database Prisma (ACID)
    const result = await prisma.$transaction(async (tx) => {
      // 1. Ambil akun pengguna
      let account = await tx.economyAccount.findUnique({
        where: { guildId_userId: { guildId, userId } },
      });

      if (!account) {
        account = await tx.economyAccount.create({
          data: { guildId, userId, wallet: 0n, bank: 0n, inventoryJson: '{}' },
        });
      }

      // 2. Validasi saldo koin
      if (account.wallet < costKoin) {
        throw new Error(`Saldo koin tidak mencukupi untuk biaya crafting (Dibutuhkan: ${Number(costKoin)} koin, Saldo: ${Number(account.wallet)} koin).`);
      }

      // 3. Validasi bahan-bahan dalam inventaris
      let inventory = {};
      try {
        inventory = JSON.parse(account.inventoryJson || '{}');
      } catch (_) {}

      for (const req of requiredItems) {
        const userHasCount = inventory[req.name] || 0;
        if (userHasCount < req.count) {
          throw new Error(`Bahan crafting tidak cukup: Anda memerlukan ${req.count}x '${req.name}' (Hanya memiliki ${userHasCount}x).`);
        }
      }

      // 4. Kurangi bahan-bahan dari inventaris
      for (const req of requiredItems) {
        inventory[req.name] -= req.count;
        if (inventory[req.name] <= 0) {
          delete inventory[req.name];
        }
      }

      // 5. Tambahkan item hasil crafting ke inventaris
      inventory[recipe.resultItem] = (inventory[recipe.resultItem] || 0) + recipe.resultCount;

      // 6. Potong koin wallet
      const newWallet = account.wallet - costKoin;

      const updatedAccount = await tx.economyAccount.update({
        where: { guildId_userId: { guildId, userId } },
        data: {
          wallet: newWallet,
          inventoryJson: JSON.stringify(inventory),
        },
      });

      // 7. Catat audit ledger transaksi
      const idemKey = `craft_${Date.now()}_${userId}_${recipe.resultItem}_${crypto.randomBytes(4).toString('hex')}`;
      await tx.economyTransaction.create({
        data: {
          idempotencyKey: idemKey,
          guildId,
          senderId: userId,
          amount: costKoin,
          type: 'CRAFT_COST',
          description: `Biaya pembuatan ${recipe.resultCount}x '${recipe.resultItem}'`,
        },
      });

      return {
        success: true,
        craftedItem: recipe.resultItem,
        count: recipe.resultCount,
        costKoin: Number(costKoin),
        remainingWallet: Number(newWallet),
        inventory,
      };
    });

    // Catat progress quest crafting (di luar transaksi)
    await this.recordQuestActivity(guildId, userId, 'CRAFT', 1).catch(() => {});

    eventBus.emitDomainEvent('ITEM_CRAFTED', {
      guildId,
      userId,
      item: recipe.resultItem,
      count: recipe.resultCount,
      cost: Number(costKoin),
    });

    return result;
  }

  // -----------------------------------------------------------------
  // 3. SISTEM QUEST PENGGUNA
  // -----------------------------------------------------------------

  /**
   * Mengambil seluruh quest aktif pengguna, menginisialisasi default jika belum ada
   */
  async getUserQuests(guildId, userId) {
    let quests = await prisma.userQuest.findMany({
      where: { guildId, userId },
      orderBy: { questId: 'asc' },
    });

    // Pastikan seluruh default quest terdaftar untuk user
    const existingQuestIds = new Set(quests.map((q) => q.questId));
    let hasCreated = false;

    for (const q of DEFAULT_QUESTS) {
      if (!existingQuestIds.has(q.questId)) {
        await prisma.userQuest.create({
          data: {
            guildId,
            userId,
            questId: q.questId,
            category: q.category,
            target: q.target,
            rewardCoins: q.rewardCoins,
            rewardXp: q.rewardXp,
          },
        }).catch(() => {});
        hasCreated = true;
      }
    }

    if (hasCreated) {
      quests = await prisma.userQuest.findMany({
        where: { guildId, userId },
        orderBy: { questId: 'asc' },
      });
    }

    const templateMap = new Map(DEFAULT_QUESTS.map((t) => [t.questId, t.description]));

    return quests.map((q) => ({
      ...q,
      rewardCoins: Number(q.rewardCoins),
      rewardXp: Number(q.rewardXp),
      description: templateMap.get(q.questId) || 'Quest komunitas server',
    }));
  }

  /**
   * Menambahkan progres aktivitas quest pengguna
   */
  async recordQuestActivity(guildId, userId, actionType, amount = 1) {
    const actionToQuestMap = {
      CHAT: 'DAILY_CHAT_10',
      PLAY_GAME: 'DAILY_PLAY_GAME',
      CRAFT: 'DAILY_CRAFT',
    };

    const targetQuestId = actionToQuestMap[actionType];
    if (!targetQuestId) return;

    let quest = await prisma.userQuest.findUnique({
      where: { guildId_userId_questId: { guildId, userId, questId: targetQuestId } },
    });

    if (!quest) {
      // Inisialisasi quest template jika belum ada
      const tmpl = DEFAULT_QUESTS.find((t) => t.questId === targetQuestId);
      if (!tmpl) return;

      quest = await prisma.userQuest.create({
        data: {
          guildId,
          userId,
          questId: tmpl.questId,
          category: tmpl.category,
          target: tmpl.target,
          rewardCoins: tmpl.rewardCoins,
          rewardXp: tmpl.rewardXp,
        },
      });
    }

    if (quest.completed) return; // Sudah selesai

    const newProg = quest.progress + amount;
    const completed = newProg >= quest.target;

    await prisma.userQuest.update({
      where: { guildId_userId_questId: { guildId, userId, questId: targetQuestId } },
      data: {
        progress: newProg,
        completed,
      },
    });

    if (completed) {
      eventBus.emitDomainEvent('QUEST_COMPLETED', {
        guildId,
        userId,
        questId: targetQuestId,
      });
    }
  }

  /**
   * Mengklaim hadiah koin dan XP dari quest yang telah selesai
   */
  async claimQuestReward(guildId, userId, questId) {
    const quest = await prisma.userQuest.findUnique({
      where: { guildId_userId_questId: { guildId, userId, questId } },
    });

    if (!quest) {
      throw new Error('Quest tidak ditemukan.');
    }

    if (!quest.completed) {
      throw new Error(`Quest belum selesai (Progres: ${quest.progress}/${quest.target}).`);
    }

    if (quest.claimedAt !== null) {
      throw new Error('Hadiah quest ini sudah pernah diklaim sebelumnya.');
    }

    // Tandai sudah diklaim
    await prisma.userQuest.update({
      where: { guildId_userId_questId: { guildId, userId, questId } },
      data: { claimedAt: new Date() },
    });

    // Berikan koin reward
    const coinsReward = Number(quest.rewardCoins);
    if (coinsReward > 0) {
      await economyService.modifyBalance({
        guildId,
        userId,
        amount: coinsReward,
        type: 'QUEST_REWARD',
        description: `Hadiah Quest Selesai (${quest.questId})`,
        idempotencyKey: `quest_claim_${quest.id}_${Date.now()}`,
      });
    }

    // Berikan XP reward
    const xpReward = Number(quest.rewardXp);
    if (xpReward > 0) {
      await levelAchievementManager.awardXp({
        guildId,
        userId,
        amount: xpReward,
        source: 'admin',
        cooldownMs: 0,
      });
    }

    return {
      success: true,
      questId,
      rewardCoins: coinsReward,
      rewardXp: xpReward,
    };
  }

  /**
   * Render pengumuman awal tantangan tebak kata
   */
  async renderWordGuessStart(guildId, session) {
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      const rendered = await messageRenderer.render(guildId, 'GAME_WORDGUESS_START', {
        scrambled: session.scrambled,
        hint: session.hint,
        category: session.category,
      });
      if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
        return rendered;
      }
    } catch (_) {}

    const { EmbedBuilder } = require('discord.js');
    const embed = new EmbedBuilder()
      .setColor('#38BDF8')
      .setTitle('🔤 Tantangan Tebak Kata Komunitas')
      .setDescription(`Susun huruf acak di bawah ini menjadi kata yang tepat!\n\n🧩 **Huruf Acak:** \`${session.scrambled}\`\n💡 **Petunjuk:** *${session.hint}*\n\nKetik jawaban Anda langsung di saluran ini!`)
      .addFields({ name: '🎁 Hadiah Pemenang', value: '🪙 50 Koin • ⚡ 30 XP', inline: true })
      .setFooter({ text: 'Tebak kata terbuka untuk seluruh member server' });

    return { content: '🔤 **TANTANGAN TEBAK KATA DIMULAI!**', embeds: [embed] };
  }

  /**
   * Render pengumuman pemenang tebak kata
   */
  async renderWordGuessWin(guildId, session, user, attempts) {
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      const rendered = await messageRenderer.render(guildId, 'GAME_WORDGUESS_WIN', {
        user,
        winner: user ? `<@${user.id}>` : 'Pemain',
        word: session.word,
        attempts: String(attempts || 1),
      });
      if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
        return rendered;
      }
    } catch (_) {}

    const { EmbedBuilder } = require('discord.js');
    const embed = new EmbedBuilder()
      .setColor('#10B981')
      .setTitle('🎉 TEBAKAN TEPAT!')
      .setDescription(`Selamat kepada ${user ? `<@${user.id}>` : 'Pemain'} yang berhasil menebak kata **${session.word}** setelah **${attempts || 1}** percobaan!\n\n🎁 **Hadiah Diterima:** 🪙 +50 Koin • ⚡ +30 XP`)
      .setFooter({ text: 'Tantangan tebak kata selesai • Nantikan putaran berikutnya!' });

    return { content: '🎉 Selamat kepada pemenang tebak kata!', embeds: [embed] };
  }

  /**
   * Render bukti keberhasilan crafting resep RPG
   */
  async renderCraftSuccess(guildId, userId, resultItem, resultCount = 1, costKoin = 0) {
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      const rendered = await messageRenderer.render(guildId, 'RPG_CRAFT_SUCCESS', {
        user: { id: userId },
        recipe: `${resultCount}x ${resultItem}`,
        cost: String(costKoin),
      });
      if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
        return rendered;
      }
    } catch (_) {}

    const { EmbedBuilder } = require('discord.js');
    const embed = new EmbedBuilder()
      .setColor('#F59E0B')
      .setTitle('🔨 Pembuatan Item (Crafting) Berhasil!')
      .setDescription(`Selamat! Anda telah berhasil menempa **${resultCount}x ${resultItem}** melalui meja tempa RPG.`)
      .addFields(
        { name: 'Item Diperoleh', value: `📦 **${resultCount}x ${resultItem}**`, inline: true },
        { name: 'Biaya Koin', value: `🪙 ${costKoin} Koin`, inline: true }
      )
      .setFooter({ text: 'RPG Crafting Workshop' });

    return { embeds: [embed] };
  }
}

const rpgCraftingManager = new RpgCraftingManager();

module.exports = {
  rpgCraftingManager,
};
