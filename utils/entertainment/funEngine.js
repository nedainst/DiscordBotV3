const crypto = require('crypto');
const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');
const { recordWin, formatCoins } = require('../gameManager.js');
const { renderShipCard, renderKhodamCard, renderFortuneCard } = require('./funRenderer.js');

// ==========================================
// 1. TRUTH OR DARE (3 LEVELS)
// ==========================================
const TOD_LEVELS = {
  santai: { label: 'Santai', emoji: '🟢', color: '#22C55E' },
  seru: { label: 'Seru', emoji: '🟡', color: '#F59E0B' },
  spicy: { label: 'Deep / Spicy', emoji: '🔥', color: '#EF4444' },
};

const TRUTHS = {
  santai: [
    'Makanan aneh apa yang menurutmu enak tapi orang lain anggap aneh?',
    'Siapa orang terakhir yang kamu chat sebelum buka Discord hari ini?',
    'Lagu guilty pleasure apa yang sering kamu putar diam-diam?',
    'Kebiasaan kecil paling random apa yang selalu kamu lakukan sebelum tidur?',
    'Kalau bisa teleport ke 1 tempat sekarang juga, kamu mau ke mana?',
    'Pernah pura-pura sibuk biar nggak usah keluar rumah? Ceritain!',
    'Aplikasi HP apa yang screen time-nya paling memalukan minggu ini?',
    'Kartun atau game masa kecil apa yang masih bikin kamu kangen sampai sekarang?',
    'Kalau saldo rekeningmu tiba-tiba 1 Miliar besok pagi, hal pertama apa yang kamu beli?',
    'Siapa di server ini yang menurutmu paling sering bikin ketawa?',
  ],
  seru: [
    'Momen paling memalukan apa yang masih bikin kamu cringe kalau ingat tengah malam?',
    'Pernah naksir seseorang di Discord atau game online? Sebut inisialnya!',
    'Kebohongan kecil apa yang paling sering kamu pakai kalau telat?',
    'Siapa di server ini yang pertama kali bikin kamu mikir "wah orang ini asik"?',
    'Hal paling impulsif apa yang pernah kamu beli dan sekarang kamu sesali?',
    'Pernah stalking akun mantan atau crush sampai kepencet like? Ceritain kronologinya!',
    'Kalau harus tukar akun Discord sama 1 orang di server ini selama 24 jam, pilih siapa?',
    'Chat terakhir apa yang bikin kamu senyum-senyum sendiri?',
    'Nilai diri kamu sendiri dari 1–10 dalam hal jaga rahasia!',
    'Siapa di server ini yang paling cocok jadi partner bertahan hidup di kiamat zombie?',
  ],
  spicy: [
    'Apa penyesalan terbesar kamu dalam 1 tahun terakhir yang belum banyak orang tahu?',
    'Siapa orang yang paling kamu rindukan sekarang tapi gengsi untuk chat duluan?',
    'Pernah pura-pura baik-baik saja padahal lagi capek banget? Ceritain sedikit.',
    'Kalau kamu bisa mengulang 1 keputusan di masa lalu, keputusan mana yang kamu ubah?',
    'Red flag terbesar dari diri kamu sendiri yang kamu sadari apa?',
    'Ada nggak seseorang di server ini yang pengen kamu kenal lebih dekat?',
    'Kapan terakhir kali kamu benar-benar merasa bangga sama diri sendiri?',
    'Apa ketakutan terbesar kamu tentang masa depan?',
    'Kalimat apa yang paling ingin kamu dengar dari seseorang saat ini?',
    'Pernah memendam perasaan ke teman dekat sampai akhirnya hilang sendiri?',
  ],
};

const DARES = {
  santai: [
    'Kirim emoji paling sering dipakai di keyboard HP-mu 5 kali berturut-turut di chat!',
    'Tulis pujian tulus 1 kalimat untuk orang yang chat tepat di atas pesan ini.',
    'Ketik kalimat "Aku adalah penguasa mie instan" pakai mata tertutup sekarang!',
    'Ganti nickname server-mu (atau tulis di chat) jadi nama makanan favoritmu selama 10 menit.',
    'Bagikan 1 rekomendasi lagu wajib dengar untuk anak-anak server sekarang!',
    'Ceritakan jokes bapak-bapak paling garing yang kamu tahu di chat ini.',
    'Tulis pantun 2 baris dadakan tentang server ini!',
    'Ketik 3 hal yang bikin kamu bersyukur hari ini.',
  ],
  seru: [
    'Mention 1 orang random di server dan bilang "Terima kasih sudah lahir ke dunia ini 🌟"!',
    'Kirim pesan di chat pakai BAHASA BAKU SUPER FORMAL selama 3 menit ke depan.',
    'Akui 1 kebiasaan malas kamu di depan semua orang di channel ini sekarang!',
    'Tulis review bintang 5 tentang member terakhir yang aktif di chat ini seperti review Shopee.',
    'Kirim 1 meme atau stiker terbaik yang kamu punya sekarang juga!',
    'Buat kalimat gombalan paling receh untuk bot atau orang di atasmu!',
    'Ketik kalimat tanpa huruf "A" untuk 3 pesan berikutnya di channel ini!',
    'Beri rating 1–10 untuk suasana server hari ini beserta alasan kocaknya.',
  ],
  spicy: [
    'Kirim 1 pesan apresiasi tulus ke seseorang di server ini lewat `/confess` atau langsung di chat!',
    'Sebutkan 1 inisial orang yang sedang sering terlintas di pikiranmu belakangan ini.',
    'Tulis 1 hal jujur yang selama ini kamu tahan ke komunitas / teman-teman di sini.',
    'Tantang 1 member lain di channel ini untuk menekan tombol Dare berikutnya!',
    'Ceritakan 1 pelajaran hidup paling ngena yang kamu dapat tahun ini.',
    'Ketik pesan penyemangat untuk versi dirimu sendiri 1 tahun dari sekarang.',
  ],
};

function pickRandom(arr) {
  return arr[crypto.randomInt(0, arr.length)];
}

function buildTodPayload(type = 'truth', level = 'seru', user = null) {
  const cleanLevel = TOD_LEVELS[level] ? level : 'seru';
  const actualType = type === 'random' ? (crypto.randomInt(0, 2) === 0 ? 'truth' : 'dare') : type;
  const lvl = TOD_LEVELS[cleanLevel];
  const prompt = actualType === 'dare' ? pickRandom(DARES[cleanLevel]) : pickRandom(TRUTHS[cleanLevel]);

  const embed = new EmbedBuilder()
    .setColor(actualType === 'dare' ? '#F43F5E' : '#38BDF8')
    .setAuthor({
      name: `${actualType === 'dare' ? '🔥 DARE (TANTANGAN)' : '🎲 TRUTH (JUJUR)'} • Level ${lvl.emoji} ${lvl.label}`,
    })
    .setDescription(`>>> **${prompt}**`)
    .setFooter({
      text: `${user ? `Diminta oleh ${user.displayName || user.username} • ` : ''}Klik tombol di bawah untuk giliran berikutnya!`,
    })
    .setTimestamp();

  const nextLevel = cleanLevel === 'santai' ? 'seru' : cleanLevel === 'seru' ? 'spicy' : 'santai';
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`fun_tod|truth|${cleanLevel}`).setLabel('Truth').setStyle(ButtonStyle.Primary).setEmoji('🎲'),
    new ButtonBuilder().setCustomId(`fun_tod|dare|${cleanLevel}`).setLabel('Dare').setStyle(ButtonStyle.Danger).setEmoji('🔥'),
    new ButtonBuilder().setCustomId(`fun_tod|random|${cleanLevel}`).setLabel('Acak').setStyle(ButtonStyle.Success).setEmoji('🎯'),
    new ButtonBuilder()
      .setCustomId(`fun_tod|${actualType}|${nextLevel}`)
      .setLabel(`Level: ${TOD_LEVELS[nextLevel].label}`)
      .setStyle(ButtonStyle.Secondary)
      .setEmoji(TOD_LEVELS[nextLevel].emoji)
  );

  return { embeds: [embed], components: [row] };
}

// ==========================================
// 2. WOULD YOU RATHER (LIVE VOTING)
// ==========================================
const WYR_QUESTIONS = [
  ['Bisa membaca pikiran orang lain tapi tidak bisa dimatikan', 'Bisa melihat masa depan 10 menit ke depan saja'],
  ['Hidup tanpa musik seumur hidup', 'Hidup tanpa film & game seumur hidup'],
  ['Selalu punya kuota internet super cepat gratis seumur hidup', 'Selalu dapat makanan enak gratis tiap hari'],
  ['Punya gaji Rp 50 juta/bulan tapi kerja 14 jam sehari', 'Punya gaji Rp 10 juta/bulan tapi cuma kerja 2 jam sehari'],
  ['Bisa berbicara dengan semua hewan', 'Fasih berbicara semua bahasa manusia di dunia'],
  ['Kembali ke masa lalu umur 10 tahun dengan ingatan sekarang', 'Langsung dapat Rp 5 Miliar sekarang juga'],
  ['Tidak perlu tidur lagi tanpa merasa lelah', 'Makan sebanyak apa pun tanpa pernah naik berat badan'],
  ['Selalu jujur 100% dan tidak bisa berbohong', 'Tahu setiap kali ada orang lain yang berbohong padamu'],
  ['Tinggal di puncak gunung bersalju yang super sepi', 'Tinggal di pulau tropis pribadi tanpa sinyal HP'],
  ['Punya 1 sahabat super setia seumur hidup', 'Punya 100 teman kenalan yang semua berpengaruh'],
  ['Selalu tahu kapan orang sedang membicarakanmu', 'Selalu tahu siapa yang diam-diam naksir kamu'],
  ['Bisa menghentikan waktu selama 10 detik kapan saja', 'Bisa memundurkan waktu 10 detik kapan saja'],
  ['HP selalu 100% baterai tapi layarnya kecil', 'Layar HP super lega tapi baterai cuma tahan 2 jam'],
  ['Minum kopi pahit tiap pagi selamanya', 'Tidak boleh minum minuman manis seumur hidup'],
  ['Menjadi terkenal di seluruh dunia tapi tidak punya privasi', 'Kaya raya diam-diam tanpa ada yang tahu siapa kamu'],
  ['Bisa terbang tapi cuma setinggi 2 meter di atas tanah', 'Bisa menghilang tapi cuma selama 30 detik sekali pakai'],
  ['Nonton semua anime/film tanpa pernah kena spoiler', 'Main semua game selalu menang tanpa lag'],
  ['Makan Indomie goreng tiap hari selama setahun', 'Makan nasi padang tiap hari selama setahun'],
];

const WYR_SESSIONS = new Map();

function createWyrSession() {
  const id = crypto.randomBytes(4).toString('hex');
  const [optA, optB] = pickRandom(WYR_QUESTIONS);
  const session = { id, optA, optB, votesA: new Set(), votesB: new Set(), createdAt: Date.now() };
  WYR_SESSIONS.set(id, session);
  if (WYR_SESSIONS.size > 300) {
    const oldest = WYR_SESSIONS.keys().next().value;
    WYR_SESSIONS.delete(oldest);
  }
  return session;
}

function getWyrSession(id) {
  return WYR_SESSIONS.get(id) || null;
}

function voteWyr(session, userId, side) {
  if (side === 'a') {
    session.votesB.delete(userId);
    session.votesA.add(userId);
  } else {
    session.votesA.delete(userId);
    session.votesB.add(userId);
  }
}

function makeBar(pct, fillChar) {
  const filled = Math.round((pct / 100) * 10);
  return fillChar.repeat(filled) + '⬜'.repeat(10 - filled);
}

function buildWyrPayload(session) {
  const countA = session.votesA.size;
  const countB = session.votesB.size;
  const total = countA + countB;
  const pctA = total > 0 ? Math.round((countA / total) * 100) : 0;
  const pctB = total > 0 ? 100 - pctA : 0;

  const embed = new EmbedBuilder()
    .setColor('#8B5CF6')
    .setTitle('⚖️ Pilih Mana? (Would You Rather)')
    .setDescription(
      `🅰️ **Opsi A:**\n> ${session.optA}\n` +
      `${makeBar(pctA, '🟦')} **${pctA}%** (\`${countA} suara\`)\n\n` +
      `🅱️ **Opsi B:**\n> ${session.optB}\n` +
      `${makeBar(pctB, '🟥')} **${pctB}%** (\`${countB} suara\`)`
    )
    .setFooter({ text: `Total pemilih: ${total} orang • Klik tombol di bawah untuk memilih!` })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`fun_wyr|a|${session.id}`).setLabel(`Pilih A (${countA})`).setStyle(ButtonStyle.Primary).setEmoji('🅰️'),
    new ButtonBuilder().setCustomId(`fun_wyr|b|${session.id}`).setLabel(`Pilih B (${countB})`).setStyle(ButtonStyle.Danger).setEmoji('🅱️'),
    new ButtonBuilder().setCustomId('fun_wyr|next|new').setLabel('Soal Baru').setStyle(ButtonStyle.Secondary).setEmoji('⏭️')
  );

  return { embeds: [embed], components: [row] };
}

// ==========================================
// 3. SHIP COMPATIBILITY CALCULATOR (PNG)
// ==========================================
function hashNumber(seedStr, mod) {
  const digest = crypto.createHash('sha256').update(seedStr).digest();
  return digest.readUInt32BE(0) % mod;
}

function fuseNames(n1, n2) {
  const a = String(n1 || 'User').replace(/[^a-zA-Z0-9]/g, '') || 'Star';
  const b = String(n2 || 'User').replace(/[^a-zA-Z0-9]/g, '') || 'Moon';
  const left = a.slice(0, Math.max(2, Math.ceil(a.length / 2)));
  const right = b.slice(Math.floor(b.length / 2));
  return left + right;
}

function buildShipPayload(user1, user2) {
  const sortedIds = [user1.id, user2.id].sort().join(':');
  const percent = user1.id === user2.id ? 100 : hashNumber(`ship:${sortedIds}`, 101);
  const name1 = user1.displayName || user1.username;
  const name2 = user2.displayName || user2.username;
  const shipName = fuseNames(name1, name2);

  let tierLabel = 'Musuh Bebuyutan';
  let quote = 'Mungkin lebih aman jadi teman mabar daripada pasangan... 💥';
  let colorHex = '#EF4444';

  if (percent >= 90) {
    tierLabel = 'Soulmate Abadi!';
    quote = 'Takdir sudah menulis nama kalian berdua! Langsung undang seluruh server ke kondangan! 💍✨';
    colorHex = '#EC4899';
  } else if (percent >= 75) {
    tierLabel = 'Cocok Banget!';
    quote = 'Chemistry kalian gila banget! Tinggal nunggu siapa yang berani chat duluan nih 💕';
    colorHex = '#F43F5E';
  } else if (percent >= 55) {
    tierLabel = 'Ada Potensi Nih';
    quote = 'Lumayan nyambung! Sering-sering mabar atau nongkrong di voice biar makin dekat ✨';
    colorHex = '#A855F7';
  } else if (percent >= 35) {
    tierLabel = 'Friendzone Tipis';
    quote = 'Cocok jadi bestie curhat jam 2 pagi, tapi kalau lebih dari itu butuh usaha ekstra 🤝';
    colorHex = '#3B82F6';
  } else if (percent >= 15) {
    tierLabel = 'Butuh Mukjizat';
    quote = 'Sinyal agak putus-putus... coba cek khodam masing-masing dulu deh 😅';
    colorHex = '#F59E0B';
  }

  const file = renderShipCard({ name1, name2, shipName, percent, tierLabel, colorHex });

  const embed = new EmbedBuilder()
    .setColor(colorHex)
    .setTitle(`💘 Ship Calculator — ${shipName}`)
    .setDescription(
      `<@${user1.id}> ❤️ <@${user2.id}>\n` +
      `**Skor Kecocokan:** \`${percent}%\` — **${tierLabel}**\n> *${quote}*`
    )
    .setImage('attachment://ship-card.png')
    .setFooter({ text: 'Hasil 100% hiburan komunitas • Klik tombol bawah untuk cek pasangan acak!' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('fun_ship_random').setLabel('Cek Ship Acak').setStyle(ButtonStyle.Primary).setEmoji('🎲')
  );

  return { embeds: [embed], components: [row], files: [file], attachments: [] };
}

// ==========================================
// 4. CEK KHODAM VIRAL (PNG)
// ==========================================
const KHODAM_POOL = [
  { name: 'Naga Indosiar Emas', rarity: 'MYTHIC', element: 'Api Suci', color: '#F59E0B', desc: 'Terbang rendah sambil mengiringi sinetron jam 7 malam dengan efek CGI maksimal.' },
  { name: 'Kucing Oren Pemilik Bumi', rarity: 'MYTHIC', element: 'Chaos', color: '#F97316', desc: 'Tidak kenal rasa takut. Bahkan malaikat dan admin server pun menghormatinya.' },
  { name: 'Raja Lele Kayangan', rarity: 'MYTHIC', element: 'Air Keruh', color: '#06B6D4', desc: 'Memiliki kumis petir yang mampu membelah antrean pecel lele.' },
  { name: 'Macan Cisewu Bersayap', rarity: 'LEGENDARY', element: 'Senyum', color: '#EAB308', desc: 'Senyumnya ramah, tapi auranya mampu menenangkan badai drama Discord.' },
  { name: 'Garuda WiFi 5G Full Bar', rarity: 'LEGENDARY', element: 'Sinyal', color: '#38BDF8', desc: 'Ping 1ms anti lag saat war game maupun rebutan giveaway.' },
  { name: 'Harimau Putih Begadang', rarity: 'LEGENDARY', element: 'Kafein', color: '#E2E8F0', desc: 'Aktif penuh dari jam 12 malam sampai jam 5 pagi, tidur pas matahari terbit.' },
  { name: 'Kulkas 2 Pintu Berjalan', rarity: 'EPIC', element: 'Es Batu', color: '#60A5FA', desc: 'Tampak dingin di luar, tapi selalu menyimpan stok minuman dingin buat teman.' },
  { name: 'Tuyul Magang Bersertifikat', rarity: 'EPIC', element: 'Koin', color: '#A855F7', desc: 'Rajin kumpulin koin daily, tapi sering lupa nabung di bank.' },
  { name: 'Mio Mirza Turbo', rarity: 'EPIC', element: 'Kecepatan', color: '#EC4899', desc: 'Melaju secepat kilat setiap ada notif Chat Drop muncul di channel.' },
  { name: 'Kipas Angin Cosmos Wadesta', rarity: 'EPIC', element: 'Angin', color: '#14B8A6', desc: 'Bisa nempel di dinding, berdiri di meja, dan mendinginkan kepala yang panas.' },
  { name: 'Martabak Manis Keju Susu', rarity: 'RARE', element: 'Manis', color: '#FBBF24', desc: 'Hadirnya selalu bikin suasana tongkrongan jadi hangat dan dirindukan.' },
  { name: 'Sandal Swallow Kiri', rarity: 'RARE', element: 'Misteri', color: '#22C55E', desc: 'Sering menghilang misterius di depan masjid, tapi selalu kembali dengan tak terduga.' },
  { name: 'Biawak Sunda Santai', rarity: 'RARE', element: 'Tanah', color: '#84CC16', desc: 'Santai menghadapi deadline hidup tanpa panik sedikit pun.' },
  { name: 'Rice Cooker Mode Warm', rarity: 'RARE', element: 'Uap', color: '#38BDF8', desc: 'Tidak terlalu panas, tapi selalu siap menghangatkan hati yang dingin.' },
  { name: 'Pecel Lele Mas Eko', rarity: 'RARE', element: 'Sambal', color: '#EF4444', desc: 'Level pedasnya sesuai mood hari ini. Hati-hati kalau lagi badmood.' },
  { name: 'Tutup Tupperware Hilang', rarity: 'COMMON', element: 'Gaib', color: '#94A3B8', desc: 'Wujudnya sulit dicari pas dibutuhkan, bikin panik satu rumah.' },
  { name: 'Kecoa Terbang Malam', rarity: 'COMMON', element: 'Teror', color: '#A16207', desc: 'Sekali mengepakkan sayap, seluruh penghuni voice chat langsung teriak.' },
  { name: 'Gelas Kopi Sachet', rarity: 'COMMON', element: 'Begadang', color: '#D97706', desc: 'Sumber tenaga utama menghadapi tugas, kerjaan, dan push rank.' },
  { name: 'Bantal Guling Legendaris', rarity: 'COMMON', element: 'Mimpi', color: '#818CF8', desc: 'Memiliki daya tarik gravitasi 10x lipat di pagi hari Senin.' },
  { name: 'Lontong Sayur Subuh', rarity: 'COMMON', element: 'Kenyang', color: '#10B981', desc: 'Sederhana, menenangkan, dan selalu bisa diandalkan di saat lapar.' },
];

function buildKhodamPayload(targetUser, isReroll = false) {
  const picked = isReroll
    ? pickRandom(KHODAM_POOL)
    : KHODAM_POOL[hashNumber(`khodam:${targetUser.id}:${new Date().toISOString().slice(0, 10)}`, KHODAM_POOL.length)];

  const powerBase = { MYTHIC: 8800, LEGENDARY: 7200, EPIC: 5200, RARE: 3200, COMMON: 1200 }[picked.rarity] || 2000;
  const power = Math.min(9999, powerBase + crypto.randomInt(100, 1199));
  const username = targetUser.displayName || targetUser.username;

  const file = renderKhodamCard({
    username,
    khodamName: picked.name,
    rarity: picked.rarity,
    power,
    element: picked.element,
    auraColor: picked.color,
  });

  const embed = new EmbedBuilder()
    .setColor(picked.color)
    .setTitle(`👻 Hasil Cek Khodam — ${username}`)
    .setDescription(
      `Khodam yang bersemayam di dalam <@${targetUser.id}>:\n` +
      `### ✨ ${picked.name} \`[${picked.rarity}]\`\n` +
      `> *${picked.desc}*`
    )
    .setImage('attachment://khodam-card.png')
    .setFooter({ text: 'Klik Gacha Ulang untuk mencari khodam tersembunyi lainnya!' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`fun_khodam_reroll|${targetUser.id}`).setLabel('Gacha Ulang Khodam').setStyle(ButtonStyle.Primary).setEmoji('🔄')
  );

  return { embeds: [embed], components: [row], files: [file], attachments: [] };
}

// ==========================================
// 5. RAMALAN HOKI HARIAN (PNG) & MAGIC 8-BALL
// ==========================================
const LUCKY_COLORS = [
  { name: 'Merah Crimson', hex: '#EF4444' },
  { name: 'Biru Langit', hex: '#38BDF8' },
  { name: 'Hijau Zamrud', hex: '#22C55E' },
  { name: 'Emas Amber', hex: '#F59E0B' },
  { name: 'Ungu Neon', hex: '#A855F7' },
  { name: 'Pink Sakura', hex: '#EC4899' },
  { name: 'Toska Mint', hex: '#14B8A6' },
];

const FORTUNE_MOODS = [
  { mood: 'Mode Sultan Hoki!', advice: 'Hari ini peluang hokimu gila-gilaan! Coba main /game slot atau sapa crush duluan!' },
  { mood: 'Santai & Produktif', advice: 'Energi stabil dan tenang. Waktu yang pas buat beresin target atau nongkrong santai di voice.' },
  { mood: 'Penuh Kejutan Manis', advice: 'Ada kabar baik tak terduga yang bisa datang dari chat atau teman dekatmu hari ini.' },
  { mood: 'Waspada Mager Akut', advice: 'Gravitasi kasur hari ini agak kuat, tapi kalau kamu lawan, hasilnya bakal memuaskan!' },
  { mood: 'Magnet Perhatian', advice: 'Auramu hari ini cerah banget — orang-orang gampang ketularan vibe positif darimu.' },
  { mood: 'Butuh Es Kopi Susu', advice: 'Jangan ambil keputusan berat sebelum perut terisi. Self-reward kecil bakal bikin mood naik drastis!' },
];

function buildFortunePayload(user) {
  const today = new Date().toISOString().slice(0, 10);
  const seed = `fortune:${user.id}:${today}`;
  const luckPercent = 15 + hashNumber(`${seed}:luck`, 86); // 15..100
  const luckyNumber = 1 + hashNumber(`${seed}:num`, 99);
  const luckyColor = LUCKY_COLORS[hashNumber(`${seed}:col`, LUCKY_COLORS.length)];
  const moodObj = FORTUNE_MOODS[hashNumber(`${seed}:mood`, FORTUNE_MOODS.length)];
  const username = user.displayName || user.username;

  const file = renderFortuneCard({
    username,
    luckPercent,
    luckyNumber,
    luckyColorName: luckyColor.name,
    luckyColorHex: luckyColor.hex,
    moodLabel: moodObj.mood,
    dateStr: today,
  });

  const embed = new EmbedBuilder()
    .setColor(luckyColor.hex)
    .setTitle(`🔮 Ramalan Hoki Harian — ${username}`)
    .setDescription(`**✨ Pesan Semesta Hari Ini:**\n> *${moodObj.advice}*`)
    .setImage('attachment://fortune-card.png')
    .setFooter({ text: 'Ramalan di-reset otomatis setiap pergantian hari!' });

  return { embeds: [embed], files: [file], attachments: [] };
}

const EIGHT_BALL_ANSWERS = [
  { text: 'Pasti banget! Gas pol tanpa ragu! 🚀', color: '#22C55E' },
  { text: 'Tanda-tanda semesta mengarah ke YA besar! ✨', color: '#22C55E' },
  { text: 'Besar kemungkinan berhasil, percaya diri aja!', color: '#22C55E' },
  { text: 'Menurut khodam saya sih... IYA BANGET! 🔥', color: '#22C55E' },
  { text: 'Hmm, masih 50:50. Coba pikirin sekali lagi sambil minum es teh 🧊', color: '#F59E0B' },
  { text: 'Kabut takdir agak tebal, tanya lagi 5 menit kemudian 🌫️', color: '#F59E0B' },
  { text: 'Mungkin iya, mungkin nggak — tergantung seberapa niat kamu!', color: '#F59E0B' },
  { text: 'Waduh... kayaknya jangan dulu deh 😬', color: '#EF4444' },
  { text: 'Sinyal semesta bilang TIDAK untuk saat ini 🛑', color: '#EF4444' },
  { text: 'Mending mundur teratur daripada nyesel belakangan 😅', color: '#EF4444' },
];

function buildEightBallPayload(question, user) {
  const ans = pickRandom(EIGHT_BALL_ANSWERS);
  const embed = new EmbedBuilder()
    .setColor(ans.color)
    .setTitle('🎱 Bola Ajaib 8-Ball')
    .setDescription(`**❓ Pertanyaan:**\n> ${question}\n\n**🔮 Jawaban Bola Ajaib:**\n### ${ans.text}`)
    .setFooter({ text: `Ditanyakan oleh ${user.displayName || user.username}` })
    .setTimestamp();
  return { embeds: [embed] };
}

// ==========================================
// 6. IMPOSTOR PARTY (UNDERCOVER 3-8 PEMAIN!)
// ==========================================
const IMPOSTOR_WORD_PAIRS = [
  ['Kopi', 'Teh'],
  ['Nasi Goreng', 'Mie Goreng'],
  ['Kucing', 'Harimau'],
  ['Minecraft', 'Roblox'],
  ['Indomie', 'Pop Mie'],
  ['Gojek', 'Grab'],
  ['Pantai', 'Kolam Renang'],
  ['Bioskop', 'Netflix'],
  ['Sepeda', 'Motor'],
  ['Pizza', 'Burger'],
  ['WhatsApp', 'Discord'],
  ['Gitar', 'Ukulele'],
  ['Es Krim', 'Yogurt'],
  ['Hujan', 'Badai'],
  ['Laptop', 'Tablet'],
  ['Sate', 'Bakso'],
  ['Dokter', 'Perawat'],
  ['Pesawat', 'Helikopter'],
  ['Matahari', 'Bulan'],
  ['Cokelat', 'Karamel'],
  ['Youtube', 'TikTok'],
  ['Sepatu', 'Sandal'],
  ['Martabak', 'Terang Bulan'],
  ['Sushi', 'Ramen'],
];

const IMPOSTOR_GAMES = new Map();

function createImpostorLobby(guildId, hostUser) {
  const id = crypto.randomBytes(4).toString('hex');
  const game = {
    id,
    guildId,
    hostId: hostUser.id,
    status: 'lobby', // lobby | playing | finished
    players: [{ id: hostUser.id, username: hostUser.displayName || hostUser.username }],
    citizenWord: '',
    impostorWord: '',
    impostorId: null,
    votes: new Map(), // voterId -> suspectId
    updatedAt: Date.now(),
  };
  IMPOSTOR_GAMES.set(id, game);
  return game;
}

function getImpostorGame(id) {
  return IMPOSTOR_GAMES.get(id) || null;
}

function joinImpostorLobby(game, user) {
  if (game.status !== 'lobby') return { ok: false, reason: 'Ronde sudah dimulai.' };
  if (game.players.some((p) => p.id === user.id)) return { ok: false, reason: 'Kamu sudah masuk di lobi ini.' };
  if (game.players.length >= 8) return { ok: false, reason: 'Lobi sudah penuh (maksimal 8 pemain).' };
  game.players.push({ id: user.id, username: user.displayName || user.username });
  game.updatedAt = Date.now();
  return { ok: true };
}

function startImpostorGame(game) {
  if (game.players.length < 3) return { ok: false, reason: 'Minimal butuh **3 pemain** untuk memulai Tebak Impostor!' };
  const pair = pickRandom(IMPOSTOR_WORD_PAIRS);
  const flip = crypto.randomInt(0, 2) === 1;
  game.citizenWord = flip ? pair[1] : pair[0];
  game.impostorWord = flip ? pair[0] : pair[1];
  game.impostorId = game.players[crypto.randomInt(0, game.players.length)].id;
  game.votes = new Map();
  game.status = 'playing';
  game.updatedAt = Date.now();
  return { ok: true };
}

function voteImpostor(game, voterId, suspectId) {
  if (game.status !== 'playing') return { ok: false, reason: 'Sesi sudah selesai.' };
  if (!game.players.some((p) => p.id === voterId)) return { ok: false, reason: 'Kamu bukan peserta ronde ini.' };
  if (!game.players.some((p) => p.id === suspectId)) return { ok: false, reason: 'Target tidak valid.' };
  game.votes.set(voterId, suspectId);
  game.updatedAt = Date.now();
  return { ok: true, allVoted: game.votes.size >= game.players.length };
}

function resolveImpostorGame(game) {
  game.status = 'finished';
  const tally = new Map();
  for (const suspectId of game.votes.values()) {
    tally.set(suspectId, (tally.get(suspectId) || 0) + 1);
  }
  let topSuspectId = null;
  let topVotes = 0;
  let tied = false;
  for (const [sid, cnt] of tally.entries()) {
    if (cnt > topVotes) {
      topVotes = cnt;
      topSuspectId = sid;
      tied = false;
    } else if (cnt === topVotes) {
      tied = true;
    }
  }

  const citizensWon = !tied && topSuspectId === game.impostorId;
  const reward = 150;
  if (citizensWon) {
    for (const p of game.players) {
      if (p.id !== game.impostorId) recordWin(game.guildId, p.id, 'impostor', reward);
    }
  } else if (game.impostorId) {
    recordWin(game.guildId, game.impostorId, 'impostor', reward * 2);
  }

  return { citizensWon, topSuspectId, topVotes, tied, tally, reward };
}

function buildImpostorPayload(game, resolution = null) {
  if (game.status === 'lobby') {
    const list = game.players.map((p, i) => `**${i + 1}.** <@${p.id}>${i === 0 ? ' *(Host)*' : ''}`).join('\n');
    const embed = new EmbedBuilder()
      .setColor('#6366F1')
      .setTitle('🕵️ Tebak Siapa Impostor? (Undercover Party • 3–8 Pemain)')
      .setDescription(
        'Semua pemain akan mendapat **Kata Rahasia** yang sama, KECUALI **1 Impostor** yang mendapat kata mirip!\n' +
        'Deskripsikan kata kalian bergantian di chat/voice tanpa menyebut katanya, lalu **voting siapa Impostornya!**\n\n' +
        `**👥 Pemain di Lobi (${game.players.length}/8):**\n${list}`
      )
      .setFooter({ text: 'Minimal 3 pemain • Pemenang mendapat bonus +150 / +300 Koin!' });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`fun_imp_join|${game.id}`).setLabel(`Gabung (${game.players.length}/8)`).setStyle(ButtonStyle.Success).setEmoji('👥').setDisabled(game.players.length >= 8),
      new ButtonBuilder().setCustomId(`fun_imp_start|${game.id}`).setLabel('Mulai Ronde').setStyle(ButtonStyle.Primary).setEmoji('▶️').setDisabled(game.players.length < 3),
      new ButtonBuilder().setCustomId(`fun_imp_cancel|${game.id}`).setLabel('Batalkan').setStyle(ButtonStyle.Danger).setEmoji('❌')
    );
    return { embeds: [embed], components: [row] };
  }

  if (game.status === 'playing') {
    const votedCount = game.votes.size;
    const playerStatus = game.players
      .map((p) => `• <@${p.id}> — ${game.votes.has(p.id) ? '✅ Sudah voting' : '⏳ Belum voting'}`)
      .join('\n');

    const embed = new EmbedBuilder()
      .setColor('#F59E0B')
      .setTitle('🕵️ Ronde Dimulai! Cek Kata Rahasia & Diskusikan!')
      .setDescription(
        '1. Klik **🔑 Lihat Kata Rahasiaku** (pesan rahasia, cuma kamu yang bisa lihat).\n' +
        '2. Jelaskan 1 petunjuk tentang katamu di chat/voice — **jangan sampai terlalu gamblang!**\n' +
        '3. Pilih siapa yang paling mencurigakan di dropdown **Voting Impostor**!\n\n' +
        `**📊 Status Voting (${votedCount}/${game.players.length}):**\n${playerStatus}`
      )
      .setFooter({ text: 'Host bisa klik "Ungkap Hasil" kapan saja, atau hasil otomatis terbuka saat semua sudah voting!' });

    const voteSelect = new StringSelectMenuBuilder()
      .setCustomId(`fun_imp_vote|${game.id}`)
      .setPlaceholder('🗳️ Pilih siapa yang kamu curigai sebagai Impostor...')
      .addOptions(
        game.players.map((p) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(p.username.slice(0, 90))
            .setValue(p.id)
            .setDescription('Tuduh pemain ini sebagai Impostor')
            .setEmoji('🎯')
        )
      );

    const rowBtns = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`fun_imp_word|${game.id}`).setLabel('Lihat Kata Rahasiaku').setStyle(ButtonStyle.Primary).setEmoji('🔑'),
      new ButtonBuilder().setCustomId(`fun_imp_reveal|${game.id}`).setLabel('Ungkap Hasil (Host)').setStyle(ButtonStyle.Danger).setEmoji('⚖️')
    );

    return { embeds: [embed], components: [new ActionRowBuilder().addComponents(voteSelect), rowBtns] };
  }

  // Finished
  const res = resolution || resolveImpostorGame(game);
  const embed = new EmbedBuilder()
    .setColor(res.citizensWon ? '#22C55E' : '#EF4444')
    .setTitle(res.citizensWon ? '🎉 Warga Menang! Impostor Tertangkap!' : '😈 Impostor Menang! Berhasil Menyamar!')
    .setDescription(
      `🕵️ **Impostor Asli:** <@${game.impostorId}>\n` +
      `👥 **Kata Warga:** \`${game.citizenWord}\`\n` +
      `🎭 **Kata Impostor:** \`${game.impostorWord}\`\n\n` +
      (res.citizensWon
        ? `🏆 Semua Warga meraih **+${formatCoins(res.reward)}**!`
        : `🏆 Impostor <@${game.impostorId}> meraih **+${formatCoins(res.reward * 2)}**!`)
    )
    .setFooter({ text: 'Main lagi yuk dengan kata baru!' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('fun_imp_new').setLabel('Buat Lobi Baru').setStyle(ButtonStyle.Success).setEmoji('🔄')
  );
  return { embeds: [embed], components: [row] };
}

// ==========================================
// FUN HUB LAUNCHER
// ==========================================
function buildFunHubPayload(user) {
  const embed = new EmbedBuilder()
    .setColor('#EC4899')
    .setTitle('🎉 Silhouette Entertainment, Pet & Party Hub')
    .setDescription(
      `Halo **${user.displayName || user.username}**! Pilih aktivitas seru di bawah biar server selalu hidup & anti bosan!\n\n` +
      '**🌟 Aktivitas Harian & Co-Op Server (Baru!):**\n' +
      '• 🐾 **Virtual Pet (`/fun pet`)** — Adopsi, rawat, kirim petualangan cari koin & evolusi sampai Mythic!\n' +
      '• 🎣 **Mancing Mania (`/fun mancing`)** — Koleksi 16 ikan sampai Mythic, jual koin & upgrade joran!\n' +
      '• 🐉 **World Boss Raid (`/fun boss`)** — Lawan Boss raksasa bareng seluruh channel & rebutan MVP Bonus!\n' +
      '• 📜 **Misi Harian (`/fun quests`)** — Selesaikan 3 misi harian untuk streak, lencana & bonus XP/koin!\n\n' +
      '**🎭 Hiburan Sosial & Party Chat:**\n' +
      '🎭 Truth or Dare • ⚖️ Pilih Mana (Live Vote) • 👻 Cek Khodam PNG • 💘 Ship Meter • 🔮 Ramalan Hoki • 🕵️ Tebak Impostor'
    )
    .setFooter({ text: 'Klik tombol di bawah untuk langsung mulai bermain!' })
    .setTimestamp();

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('world_pet_open').setLabel('Pet Companion').setStyle(ButtonStyle.Success).setEmoji('🐾'),
    new ButtonBuilder().setCustomId('world_fish_open').setLabel('Mancing Mania').setStyle(ButtonStyle.Primary).setEmoji('🎣'),
    new ButtonBuilder().setCustomId('world_boss_spawn').setLabel('World Boss Raid').setStyle(ButtonStyle.Danger).setEmoji('🐉'),
    new ButtonBuilder().setCustomId('world_quests_open').setLabel('Misi Harian').setStyle(ButtonStyle.Secondary).setEmoji('📜')
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('fun_tod|random|seru').setLabel('Truth or Dare').setStyle(ButtonStyle.Primary).setEmoji('🎭'),
    new ButtonBuilder().setCustomId('fun_wyr|next|new').setLabel('Pilih Mana?').setStyle(ButtonStyle.Primary).setEmoji('⚖️'),
    new ButtonBuilder().setCustomId(`fun_khodam_reroll|${user.id}`).setLabel('Cek Khodam').setStyle(ButtonStyle.Secondary).setEmoji('👻'),
    new ButtonBuilder().setCustomId('fun_ship_random').setLabel('Ship Acak').setStyle(ButtonStyle.Danger).setEmoji('💘'),
    new ButtonBuilder().setCustomId('fun_imp_new').setLabel('Tebak Impostor').setStyle(ButtonStyle.Success).setEmoji('🕵️')
  );

  return { embeds: [embed], components: [row1, row2] };
}

module.exports = {
  buildFunHubPayload,
  buildTodPayload,
  createWyrSession,
  getWyrSession,
  voteWyr,
  buildWyrPayload,
  buildShipPayload,
  buildKhodamPayload,
  buildFortunePayload,
  buildEightBallPayload,
  createImpostorLobby,
  getImpostorGame,
  joinImpostorLobby,
  startImpostorGame,
  voteImpostor,
  resolveImpostorGame,
  buildImpostorPayload,
};
