const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');
const config = require('../config.json');

// In-memory sessions storage untuk pagination GIF
const gifSessions = new Map();

// Bersihkan sesi lama (> 30 menit) secara berkala
setInterval(() => {
  const now = Date.now();
  for (const [id, session] of gifSessions.entries()) {
    if (now - session.createdAt > 30 * 60 * 1000) {
      gifSessions.delete(id);
    }
  }
}, 5 * 60 * 1000).unref();

// Peta Reaksi Interaktif Sosial
const REACTION_MAP = {
  hug: {
    query: 'anime hug',
    emoji: '🤗',
    label: 'Pelukan (Hug)',
    desc: 'Berikan pelukan hangat',
    text: (u, t) => (t ? `🤗 ${u} memberikan pelukan hangat kepada ${t}!` : `🤗 ${u} butuh pelukan hangat!`),
  },
  pat: {
    query: 'anime pat head',
    emoji: '👋',
    label: 'Puk-Puk Kepala (Pat)',
    desc: 'Tepuk lembut kepala',
    text: (u, t) => (t ? `👋 ${u} menepuk-nepuk lembut kepala ${t}!` : `👋 ${u} menepuk kepalanya sendiri.`),
  },
  slap: {
    query: 'anime slap',
    emoji: '💥',
    label: 'Tampar (Slap)',
    desc: 'Tamparan keras dramatis',
    text: (u, t) => (t ? `💥 **PLAK!** ${u} menampar keras ${t}!` : `💥 ${u} menampar angin dengan dramatis!`),
  },
  bonk: {
    query: 'anime bonk',
    emoji: '🔨',
    label: 'Bonk Hammer',
    desc: 'Pukul dengan palu bonk',
    text: (u, t) => (t ? `🔨 **BONK!** ${u} mem-bonk ${t}! Masuk ke Horni Jail!` : `🔨 **BONK!**`),
  },
  kiss: {
    query: 'anime kiss',
    emoji: '😘',
    label: 'Cium (Kiss)',
    desc: 'Ciuman manis',
    text: (u, t) => (t ? `😘 ${u} memberikan ciuman manis kepada ${t}!` : `😘 ${u} meniupkan ciuman ke udara!`),
  },
  cuddle: {
    query: 'anime cuddle',
    emoji: '🥰',
    label: 'Manja / Dekap (Cuddle)',
    desc: 'Dekap erat manja',
    text: (u, t) => (t ? `🥰 ${u} mendekap erat dan bermanja-manja dengan ${t}!` : `🥰 ${u} ingin bermanja!`),
  },
  cry: {
    query: 'anime cry',
    emoji: '😭',
    label: 'Menangis (Cry)',
    desc: 'Menangis tersedu-sedu',
    text: (u, t) => (t ? `😭 ${u} menangis tersedu-sedu di depan ${t}!` : `😭 ${u} sedang bersedih dan menangis!`),
  },
  laugh: {
    query: 'anime laugh',
    emoji: '😂',
    label: 'Tertawa (Laugh)',
    desc: 'Tertawa terbahak-bahak',
    text: (u, t) => (t ? `😂 ${u} menertawakan ${t} sampai terbahak-bahak!` : `😂 ${u} tertawa terbahak-bahak!`),
  },
  dance: {
    query: 'anime dance',
    emoji: '💃',
    label: 'Menari (Dance)',
    desc: 'Menari gembira',
    text: (u, t) => (t ? `💃 ${u} mengajak ${t} menari bersama dengan ceria!` : `💃 ${u} sedang asyik menari!`),
  },
  blush: {
    query: 'anime blush',
    emoji: '😳',
    label: 'Tersipu (Blush)',
    desc: 'Wajah memerah malu',
    text: (u, t) => (t ? `😳 Wajah ${u} memerah tersipu karena ${t}!` : `😳 ${u} tersipu malu!`),
  },
  bite: {
    query: 'anime bite',
    emoji: '😬',
    label: 'Gigit (Bite)',
    desc: 'Gigit gemas',
    text: (u, t) => (t ? `😬 **Nyam!** ${u} menggigit gemas ${t}!` : `😬 ${u} menggigit sesuatu!`),
  },
  punch: {
    query: 'anime punch',
    emoji: '🥊',
    label: 'Tonjok (Punch)',
    desc: 'Pukulan telak',
    text: (u, t) => (t ? `🥊 **BAM!** ${u} mendaratkan pukulan telak ke ${t}!` : `🥊 ${u} melempar pukulan ke udara!`),
  },
  highfive: {
    query: 'anime highfive',
    emoji: '🤝',
    label: 'Tos (High Five)',
    desc: 'Tos bareng teman',
    text: (u, t) => (t ? `🤝 **TOS!** ${u} melakukan high five keren bersama ${t}!` : `🤝 ${u} mencari teman untuk tos!`),
  },
  cheer: {
    query: 'anime cheer',
    emoji: '🎉',
    label: 'Semangat (Cheer)',
    desc: 'Beri sorakan semangat',
    text: (u, t) => (t ? `🎉 ${u} memberikan semangat penuh untuk ${t}! Kamu pasti bisa!` : `🎉 ${u} bersorak gembira!`),
  },
  wave: {
    query: 'anime wave',
    emoji: '👋',
    label: 'Melambai (Wave)',
    desc: 'Sapaan ramah',
    text: (u, t) => (t ? `👋 ${u} melambaikan tangan ramah kepada ${t}! Halo!` : `👋 ${u} melambaikan tangan! Halo semuanya!`),
  },
};

// Kategori Explorer untuk Panel Tenor
const PANEL_CATEGORIES = [
  { value: 'cat_trending', label: 'Trending Hari Ini', emoji: '🔥', description: 'GIF terpopuler dan paling banyak dibagikan saat ini' },
  { value: 'cat_cats', label: 'Kucing Lucu', emoji: '🐱', description: 'Kumpulan GIF anak kucing menggemaskan & kocak' },
  { value: 'cat_dogs', label: 'Anjing Imut', emoji: '🐶', description: 'GIF anjing lucu, pintar, dan bertingkah konyol' },
  { value: 'cat_memes', label: 'Meme & Reaksi Kocak', emoji: '🧠', description: 'Meme viral terbaik untuk membalas obrolan' },
  { value: 'cat_anime', label: 'Anime Aesthetic', emoji: '🌸', description: 'Momen ikonik, sakuga, dan estetika anime favorit' },
  { value: 'cat_dance', label: 'Goyang & Joget', emoji: '💃', description: 'Kumpulan tarian seru dan ekspresif' },
  { value: 'cat_gaming', label: 'Gaming & Gamers', emoji: '🎮', description: 'Momen epic clutch, rage, dan kemenangan game' },
  { value: 'cat_popcorn', label: 'Nonton Drama / Popcorn', emoji: '🍿', description: 'Ekspresi menyimak drama & obrolan panas' },
  { value: 'cat_shocked', label: 'Kaget & Terkejut', emoji: '😱', description: 'Reaksi syok, kaget, dan tidak percaya' },
  { value: 'cat_congrats', label: 'Selamat & Apresiasi', emoji: '🎊', description: 'Ucapan selamat, tepuk tangan, dan perayaan' },
];

/**
 * Mengambil GIF dari Tenor via Web Scraper berkualitas tinggi (Tanpa perlu API key)
 */
async function searchTenorWeb(query, limit = 30) {
  try {
    const clean = query.trim().replace(/\s+/g, '-');
    const url = `https://tenor.com/search/${encodeURIComponent(clean)}-gifs`;
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9,id;q=0.8',
      },
    });

    if (!res.ok) return [];
    const html = await res.text();
    const results = [];
    const regex = /<img[^>]+src="(https:\/\/media[0-9]*\.tenor\.com\/[^"]+)"[^>]*alt="([^"]*)"/gi;
    let m;

    while ((m = regex.exec(html)) !== null) {
      let gifUrl = m[1];
      // Naikkan resolusi ke kualitas gambar penuh (Full HD GIF)
      gifUrl = gifUrl.replace(/AAAA[a-zA-Z0-9]+/, 'AAAAC').replace(/\.webp$/, '.gif');
      const alt = m[2]
        ? m[2].replace(/&#039;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
        : query;

      if (!results.find((r) => r.url === gifUrl)) {
        results.push({
          url: gifUrl,
          title: alt || query,
          tenorUrl: `https://tenor.com/search/${encodeURIComponent(clean)}-gifs`,
        });
      }
      if (results.length >= limit) break;
    }

    return results;
  } catch (err) {
    console.warn('[TENOR WEB ERROR]', err.message);
    return [];
  }
}

/**
 * Mengambil GIF Trending dari Tenor Web
 */
async function getTrendingTenorWeb(limit = 30) {
  try {
    const res = await fetch('https://tenor.com', {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });

    if (!res.ok) return [];
    const html = await res.text();
    const results = [];
    const regex = /<img[^>]+src="(https:\/\/media[0-9]*\.tenor\.com\/[^"]+)"[^>]*alt="([^"]*)"/gi;
    let m;

    while ((m = regex.exec(html)) !== null) {
      let gifUrl = m[1].replace(/AAAA[a-zA-Z0-9]+/, 'AAAAC').replace(/\.webp$/, '.gif');
      const alt = m[2] ? m[2].replace(/&#039;/g, "'").replace(/&quot;/g, '"') : 'Trending GIF';
      if (!results.find((r) => r.url === gifUrl)) {
        results.push({
          url: gifUrl,
          title: alt,
          tenorUrl: 'https://tenor.com',
        });
      }
      if (results.length >= limit) break;
    }

    return results;
  } catch (err) {
    console.warn('[TENOR TRENDING ERROR]', err.message);
    return [];
  }
}

/**
 * Mengambil GIF resmi via Tenor v2 API jika kredensial TENOR_API_KEY tersedia
 */
async function searchTenorOfficial(query, limit = 30) {
  const apiKey = process.env.TENOR_API_KEY;
  if (!apiKey) return null;

  try {
    const apiUrl = `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(query)}&key=${apiKey}&client_key=discord_bot&limit=${limit}&media_filter=gif`;
    const res = await fetch(apiUrl);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.results || data.results.length === 0) return null;

    return data.results.map((item) => ({
      url: item.media_formats?.gif?.url || item.media_formats?.mediumgif?.url || item.url,
      title: item.content_description || item.title || query,
      tenorUrl: item.itemurl || 'https://tenor.com',
    }));
  } catch {
    return null;
  }
}

/**
 * Fungsi Utama: Mencari Tenor GIF (Auto-Switch: Official API -> High-res Web Scraper)
 */
async function searchTenor(query, limit = 30) {
  // 1. Coba Official API jika API Key dikonfigurasi
  const official = await searchTenorOfficial(query, limit);
  if (official && official.length > 0) return official;

  // 2. Gunakan Web Scraper bertenaga tinggi
  const webResults = await searchTenorWeb(query, limit);
  return webResults;
}

/**
 * Fungsi Utama: Mengambil GIF Trending
 */
async function getTrendingTenor(limit = 30) {
  const apiKey = process.env.TENOR_API_KEY;
  if (apiKey) {
    try {
      const res = await fetch(
        `https://tenor.googleapis.com/v2/featured?key=${apiKey}&client_key=discord_bot&limit=${limit}&media_filter=gif`
      );
      if (res.ok) {
        const data = await res.json();
        if (data.results && data.results.length > 0) {
          return data.results.map((item) => ({
            url: item.media_formats?.gif?.url || item.url,
            title: item.content_description || 'Trending GIF',
            tenorUrl: item.itemurl || 'https://tenor.com',
          }));
        }
      }
    } catch {}
  }

  return await getTrendingTenorWeb(limit);
}

/**
 * Membuat Sesi GIF baru untuk navigasi interaktif
 */
function createGifSession(gifs, query, user, options = {}) {
  const sessionId = Math.random().toString(36).substring(2, 10);
  const session = {
    id: sessionId,
    userId: user.id,
    userTag: user.tag || user.username,
    userAvatar: user.displayAvatarURL?.({ dynamic: true }) || null,
    query,
    reactionKey: options.reactionKey || null,
    targetUser: options.targetUser || null,
    gifs,
    currentIndex: 0,
    createdAt: Date.now(),
  };

  gifSessions.set(sessionId, session);
  return session;
}

/**
 * Mengambil Sesi GIF berdasarkan ID
 */
function getGifSession(sessionId) {
  return gifSessions.get(sessionId) || null;
}

/**
 * Membuat Embed dan Komponen Tombol untuk sesi GIF
 */
function buildGifPayload(session) {
  const currentGif = session.gifs[session.currentIndex] || session.gifs[0];
  const total = session.gifs.length;
  const currentNum = session.currentIndex + 1;

  let title = `🔍 Tenor GIF: "${session.query}"`;
  let description = currentGif?.title ? `*${currentGif.title}*` : '';

  if (session.reactionKey && REACTION_MAP[session.reactionKey]) {
    const r = REACTION_MAP[session.reactionKey];
    title = `${r.emoji} Reaksi: ${r.label}`;
    const authorMention = `<@${session.userId}>`;
    const targetMention = session.targetUser ? `<@${session.targetUser.id}>` : null;
    description = `### ${r.text(authorMention, targetMention)}`;
  }

  const embed = new EmbedBuilder()
    .setColor(config.colors.primary || '#5865F2')
    .setTitle(title)
    .setImage(currentGif.url)
    .setFooter({
      text: `Tenor GIF • Hasil ${currentNum} dari ${total} • Diminta oleh ${session.userTag}`,
      iconURL: session.userAvatar || undefined,
    })
    .setTimestamp();

  if (description) {
    embed.setDescription(description);
  }

  // Tombol Kontrol Navigasi
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`tenor_prev|${session.id}`)
      .setLabel('Sebelumnya')
      .setEmoji('⬅️')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(session.currentIndex === 0),
    new ButtonBuilder()
      .setCustomId(`tenor_next|${session.id}`)
      .setLabel('Selanjutnya')
      .setEmoji('➡️')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(session.currentIndex >= total - 1),
    new ButtonBuilder()
      .setCustomId(`tenor_random|${session.id}`)
      .setLabel('Acak')
      .setEmoji('🎲')
      .setStyle(ButtonStyle.Success)
      .setDisabled(total <= 1),
    new ButtonBuilder()
      .setLabel('Buka di Tenor')
      .setEmoji('🔗')
      .setStyle(ButtonStyle.Link)
      .setURL(currentGif.tenorUrl || 'https://tenor.com'),
    new ButtonBuilder()
      .setCustomId(`tenor_delete|${session.id}`)
      .setEmoji('🗑️')
      .setStyle(ButtonStyle.Danger)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('tenor_open_search')
      .setLabel('Cari GIF Lain')
      .setEmoji('🔍')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [embed],
    components: [row1, row2],
  };
}

/**
 * Membuat Tampilan Dashboard Panel Explorer Tenor
 */
function buildTenorPanel() {
  const embed = new EmbedBuilder()
    .setColor(config.colors.primary || '#5865F2')
    .setTitle('🎞️ Tenor GIF Hub & Explorer')
    .setDescription(
      'Selamat datang di **Tenor GIF Explorer**!\n' +
      'Temukan animasi GIF terpopuler, meme viral, dan ekspresi sosial interaktif langsung di server Discord Anda.\n\n' +
      '### 💡 Cara Menjelajahi GIF:\n' +
      '• **Pilih Kategori Cepat:** Gunakan menu drop-down di bawah untuk melihat kategori populer.\n' +
      '• **Cari Kata Kunci Kustom:** Klik tombol **🔍 Cari GIF** untuk memasukkan query apa saja!\n' +
      '• **Reaksi Sosial:** Gunakan slash command `/gif reaksi` untuk interaksi seru bersama teman!'
    )
    .setImage('https://media.tenor.com/aNKgtdT5ymEAAAAC/cat-dance-cat.gif')
    .setFooter({ text: 'Tenor GIF Hub • Powered by Google Tenor' })
    .setTimestamp();

  const selectOptions = PANEL_CATEGORIES.map((cat) =>
    new StringSelectMenuOptionBuilder()
      .setValue(cat.value)
      .setLabel(cat.label)
      .setEmoji(cat.emoji)
      .setDescription(cat.description)
  );

  const selectRow = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('tenor_category_select')
      .setPlaceholder('📂 Pilih Kategori Tenor GIF yang Ingin Dilihat...')
      .addOptions(selectOptions)
  );

  const buttonRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('tenor_open_search')
      .setLabel('🔍 Cari GIF Kustom')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('tenor_panel_trending')
      .setLabel('🔥 Lihat Trending')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setLabel('Kunjungi Tenor.com')
      .setEmoji('🌐')
      .setStyle(ButtonStyle.Link)
      .setURL('https://tenor.com')
  );

  return {
    embeds: [embed],
    components: [selectRow, buttonRow],
  };
}

module.exports = {
  REACTION_MAP,
  PANEL_CATEGORIES,
  searchTenor,
  getTrendingTenor,
  createGifSession,
  getGifSession,
  buildGifPayload,
  buildTenorPanel,
};
