/**
 * SSRF-Safe HTTP Client for Social Media Resolvers
 * Memastikan setiap outbound request aman dari SSRF, DNS Rebinding, loop redirect,
 * timeout tanpa batas, dan payload response raksasa.
 */

const { validateSafeUrl } = require('../security/ssrfGuard.js');

const DEFAULT_TIMEOUT_MS = 6000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MB limit
const MAX_REDIRECTS = 3;

/**
 * Melakukan HTTP request dengan perlindungan SSRF, timeout, dan batas ukuran
 * @param {string} url
 * @param {Object} [options]
 * @param {string} [options.method='GET']
 * @param {Object} [options.headers={}]
 * @param {number} [options.timeoutMs=6000]
 * @param {number} [options.maxRedirects=3]
 * @param {boolean} [options.allowLoopback=false]
 * @returns {Promise<{ ok: boolean, status: number, data: string, json: () => any, headers: Headers, finalUrl: string }>}
 */
async function safeFetch(url, options = {}) {
  let currentUrl = url;
  let redirectCount = 0;
  const maxRedirects = options.maxRedirects !== undefined ? options.maxRedirects : MAX_REDIRECTS;
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;

  while (redirectCount <= maxRedirects) {
    // 1. Validasi SSRF terhadap URL
    const ssrfCheck = await validateSafeUrl(currentUrl, {
      allowLoopback: options.allowLoopback || false,
    });

    if (!ssrfCheck.safe) {
      throw new Error(`SSRF Blocked: ${ssrfCheck.reason}`);
    }

    const controller = new AbortController();
    const timeoutTimer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const fetchHeaders = {
        'User-Agent':
          'Mozilla/5.0 (compatible; DiscordSocialEmbedBot/1.0; +https://discord.com)',
        Accept: 'application/json, text/html, application/xhtml+xml, */*',
        ...(options.headers || {}),
      };

      const res = await fetch(currentUrl, {
        method: options.method || 'GET',
        headers: fetchHeaders,
        redirect: 'manual', // Kontrol redirect manual untuk validasi SSRF di setiap hop
        signal: controller.signal,
      });

      clearTimeout(timeoutTimer);

      // 2. Tangani Redirect (301, 302, 303, 307, 308)
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          throw new Error(`Redirect tanpa header Location dari ${currentUrl}`);
        }

        const nextUrl = new URL(location, currentUrl).toString();
        redirectCount++;
        if (redirectCount > maxRedirects) {
          throw new Error(`Terlalu banyak pengalihan (max ${maxRedirects})`);
        }

        currentUrl = nextUrl;
        continue;
      }

      // 3. Periksa Content-Length jika tersedia
      const contentLengthHeader = res.headers.get('content-length');
      if (contentLengthHeader && parseInt(contentLengthHeader, 10) > MAX_RESPONSE_BYTES) {
        throw new Error(`Ukuran respon (${contentLengthHeader} bytes) melebihi batas 2MB.`);
      }

      // 4. Baca teks respon dengan batas ukuran aman
      const text = await res.text();
      if (text.length > MAX_RESPONSE_BYTES) {
        throw new Error('Ukuran teks respon melebihi batas 2MB.');
      }

      return {
        ok: res.ok,
        status: res.status,
        data: text,
        json: () => JSON.parse(text),
        headers: res.headers,
        finalUrl: currentUrl,
      };
    } catch (err) {
      clearTimeout(timeoutTimer);
      if (err.name === 'AbortError') {
        throw new Error(`Koneksi batas waktu (${timeoutMs}ms) terlampaui saat memuat ${currentUrl}`);
      }
      throw err;
    }
  }

  throw new Error(`Redirect melebihi batas maksimum (${maxRedirects})`);
}

module.exports = {
  safeFetch,
  DEFAULT_TIMEOUT_MS,
  MAX_RESPONSE_BYTES,
};
