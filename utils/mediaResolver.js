const { searchTenor } = require('./tenorManager.js');
const SafeLRUCache = require('./safeLRUCache.js');

// Bounded LRU Cache: maks 300 entri, TTL 30 menit (Anti Memory Leak)
const verifiedUrlCache = new SafeLRUCache({ maxSize: 300, ttlMs: 30 * 60 * 1000 });

/**
 * Cek apakah sebuah URL benar-benar menghasilkan file gambar valid (bukan error JSON/HTML)
 */
async function verifyImageUrl(url) {
  if (!url || typeof url !== 'string' || !url.startsWith('http')) return false;

  const cached = verifiedUrlCache.get(url);
  if (cached !== null) {
    return cached.valid;
  }

  try {
    // 1. Coba HEAD request terlebih dahulu (hanya ambil response headers, sangat cepat ~100ms)
    let res = await fetch(url, {
      method: 'HEAD',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(3000),
    }).catch(() => null);

    // 2. Jika HEAD ditolak server (405/403/dll), fallback ke GET dengan header Range hemat bandwidth
    if (!res || !res.ok) {
      res = await fetch(url, {
        method: 'GET',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Range: 'bytes=0-512',
        },
        signal: AbortSignal.timeout(4000),
      }).catch(() => null);
    }

    if (!res || !res.ok) {
      verifiedUrlCache.set(url, { valid: false, time: Date.now() });
      return false;
    }

    const ctype = res.headers.get('content-type') || '';
    const isValid = ctype.startsWith('image/');
    verifiedUrlCache.set(url, { valid: isValid, time: Date.now() });
    return isValid;
  } catch (e) {
    return false;
  }
}

/**
 * Ekstrak kata kunci dari URL Tenor (misal /view/server-rules-gif-22002360 -> "server rules")
 */
function extractKeywordFromTenorUrl(url) {
  try {
    const match =
      url.match(/\/view\/([a-zA-Z0-9-]+)-gif-[0-9]+/i) || url.match(/\/view\/([a-zA-Z0-9-]+)/i);
    if (match && match[1]) {
      return match[1].replace(/-gif$/i, '').replace(/-/g, ' ').trim();
    }
  } catch (e) {}
  return null;
}

/**
 * Universal Media & GIF Resolver
 * Mengonversi link Tenor, Giphy, Imgur, maupun query kata kunci teks
 * menjadi Direct Media File URL (.gif/.png/.jpg) beresolusi tinggi yang
 * diverifikasi 100% valid dan didukung Discord.
 */
async function resolveDirectMediaUrl(input) {
  if (!input || typeof input !== 'string') return null;
  const clean = input.trim();
  if (!clean) return null;

  // 1. Jika pengguna mengetik kata kunci biasa (bukan URL berawalan http/https)
  if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
    try {
      const results = await searchTenor(clean, 1);
      if (results && results.length > 0 && (await verifyImageUrl(results[0].url))) {
        return results[0].url;
      }
    } catch (err) {
      console.warn('[MEDIA RESOLVER KEYWORD ERROR]', err.message);
    }
    return null;
  }

  // 2. Direct Tenor CDN Media File (media.tenor.com, media1.tenor.com, c.tenor.com)
  if (/^(https?:\/\/)?([a-z0-9]+\.)?(media[0-9]*|c)\.tenor\.com\//i.test(clean)) {
    const hq = clean.replace(/AAAA[a-zA-Z0-9]+/, 'AAAAC').replace(/\.webp$/, '.gif');
    if (await verifyImageUrl(hq)) return hq;
    if (await verifyImageUrl(clean)) return clean;
  }

  // 3. SEMUA link Tenor lainnya (tenor.com/view/..., tenor.com/xxx.gif, tenor.com/xxx, tenor.co/...)
  if (/tenor\.(com|co)/i.test(clean)) {
    try {
      const res = await fetch(clean, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(5000),
      });

      if (res.ok) {
        const html = await res.text();

        // Cek og:image
        const ogMatch =
          html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
          html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
        if (ogMatch && ogMatch[1]) {
          const candHq = ogMatch[1].replace(/AAAA[a-zA-Z0-9]+/, 'AAAAC').replace(/\.webp$/, '.gif');
          if (await verifyImageUrl(candHq)) return candHq;
          if (await verifyImageUrl(ogMatch[1])) return ogMatch[1];
        }

        // Cek twitter:image
        const twMatch =
          html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i) ||
          html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i);
        if (twMatch && twMatch[1]) {
          const candHq = twMatch[1].replace(/AAAA[a-zA-Z0-9]+/, 'AAAAC').replace(/\.webp$/, '.gif');
          if (await verifyImageUrl(candHq)) return candHq;
          if (await verifyImageUrl(twMatch[1])) return twMatch[1];
        }

        // Cek regex media.tenor.com dari HTML
        const mediaGifs = html.match(/https:\/\/media[0-9]*\.tenor\.com\/[^"']+\.gif/gi);
        if (mediaGifs && mediaGifs.length > 0) {
          for (const mg of mediaGifs.slice(0, 3)) {
            const candHq = mg.replace(/AAAA[a-zA-Z0-9]+/, 'AAAAC');
            if (await verifyImageUrl(candHq)) return candHq;
            if (await verifyImageUrl(mg)) return mg;
          }
        }
      }
    } catch (e) {
      console.warn('[MEDIA RESOLVER TENOR ERROR]', e.message);
    }

    // Fallback Cerdas: Jika tautan Tenor kedaluwarsa/404, ambil kata kuncinya dari URL dan cari di Tenor!
    const kw = extractKeywordFromTenorUrl(clean);
    if (kw) {
      try {
        const results = await searchTenor(kw, 1);
        if (results && results.length > 0 && (await verifyImageUrl(results[0].url))) {
          return results[0].url;
        }
      } catch (err) {}
    }
  }

  // 4. Giphy Link (gph.is atau giphy.com/gifs/...)
  if (/giphy\.com|gph\.is/i.test(clean)) {
    const idMatch = clean.match(/-([a-zA-Z0-9]+)$/) || clean.match(/gifs\/([a-zA-Z0-9]+)/);
    if (idMatch && idMatch[1]) {
      const gUrl = `https://i.giphy.com/media/${idMatch[1]}/giphy.gif`;
      if (await verifyImageUrl(gUrl)) return gUrl;
    }
  }

  // 5. Imgur Link (imgur.com/abc)
  if (/imgur\.com\/([a-zA-Z0-9]+)$/i.test(clean)) {
    const id = clean.match(/imgur\.com\/([a-zA-Z0-9]+)$/i)[1];
    const iUrl = `https://i.imgur.com/${id}.gif`;
    if (await verifyImageUrl(iUrl)) return iUrl;
  }

  // 6. Direct media file URL untuk domain lain (.gif, .png, .jpg, .jpeg, .webp)
  if (/\.(gif|png|jpe?g|webp)(\?.*)?$/i.test(clean)) {
    if (await verifyImageUrl(clean)) return clean;
  }

  // 7. Generic Webpage URL (ekstrak OpenGraph image jika tersedia)
  try {
    const res = await fetch(clean, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/*;q=0.8,*/*;q=0.5',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(3500),
    });
    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.startsWith('image/')) {
        return clean;
      }
      const html = await res.text();
      const ogMatch =
        html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
        html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
      if (ogMatch && ogMatch[1] && (await verifyImageUrl(ogMatch[1]))) {
        return ogMatch[1];
      }
    }
  } catch (e) {}

  return null;
}

module.exports = {
  verifyImageUrl,
  extractKeywordFromTenorUrl,
  resolveDirectMediaUrl,
};
