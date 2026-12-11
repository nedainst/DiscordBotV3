/**
 * SSRF Protection Guard (Server-Side Request Forgery)
 * Memvalidasi URL tujuan eksternal (Webhook, avatar, Tenor, media, RSS) untuk mencegah
 * serangan ke localhost, jaringan privat lokal (LAN), port internal berbahaya, dan cloud metadata endpoint.
 */

const dns = require('dns').promises;
const { URL } = require('url');

// IP Ranges terlarang (CIDR / Regex)
const PRIVATE_IP_PATTERNS = [
  /^127\./,                         // Loopback (127.0.0.0/8)
  /^10\./,                          // Private class A (10.0.0.0/8)
  /^192\.168\./,                    // Private class C (192.168.0.0/16)
  /^172\.(1[6-9]|2[0-9]|3[0-1])\./, // Private class B (172.16.0.0/12)
  /^169\.254\./,                    // Link-local / AWS / GCP / Azure Metadata (169.254.0.0/16)
  /^100\.(6[4-9]|[7-9][0-9]|1[0-1][0-9]|12[0-7])\./, // Shared address space (CGNAT RFC 6598)
  /^0\./,                           // Current network
  /^0\.0\.0\.0$/,                   // Zero network
  /^::1$/,                          // IPv6 loopback
  /^fe80:/i,                        // IPv6 link-local
  /^fc00:/i,                        // IPv6 unique local
  /^fd00:/i                         // IPv6 unique local
];

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  '169.254.169.254',
  'instance-data'
]);

// Port internal rentan yang dilarang untuk outbound webhook
const BLOCKED_PORTS = new Set([
  22,   // SSH
  23,   // Telnet
  25,   // SMTP
  110,  // POP3
  143,  // IMAP
  2375, // Docker
  2376, // Docker SSL
  3306, // MySQL
  5432, // PostgreSQL
  6379, // Redis
  10250,// Kubelet
  10255,// Kubelet Read-only
  27017 // MongoDB
]);

/**
 * Memeriksa apakah sebuah IP masuk dalam kategori privat / terlarang
 * @param {string} ip
 * @returns {boolean}
 */
function isPrivateIp(ip) {
  if (!ip) return true;
  return PRIVATE_IP_PATTERNS.some((pattern) => pattern.test(ip));
}

/**
 * Validasi URL apakah aman untuk di-request oleh server bot
 * @param {string} urlString
 * @param {Object} [options]
 * @param {boolean} [options.allowLoopback=false] - Khusus untuk pengujian lokal terisolasi
 * @returns {Promise<{ safe: boolean, reason?: string, resolvedIp?: string }>}
 */
async function validateSafeUrl(urlString, options = {}) {
  if (!urlString || typeof urlString !== 'string') {
    return { safe: false, reason: 'URL tidak valid atau kosong.' };
  }

  let parsed;
  try {
    parsed = new URL(urlString);
  } catch (err) {
    return { safe: false, reason: 'Format URL tidak valid.' };
  }

  // 1. Wajib protokol HTTP atau HTTPS
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { safe: false, reason: `Protokol '${parsed.protocol}' dilarang. Hanya http/https yang diizinkan.` };
  }

  // 2. Periksa port berbahaya
  const port = parsed.port ? parseInt(parsed.port, 10) : parsed.protocol === 'https:' ? 443 : 80;
  if (BLOCKED_PORTS.has(port)) {
    return { safe: false, reason: `Port ${port} diblokir untuk keamanan internal server.` };
  }

  const hostname = parsed.hostname.toLowerCase();

  // Pengujian lokal jika diizinkan eksplisit
  if (options.allowLoopback) {
    return { safe: true, resolvedIp: '127.0.0.1' };
  }

  // 3. Cek daftar host terlarang
  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  ) {
    return { safe: false, reason: `Akses ke host '${hostname}' diblokir untuk keamanan (SSRF Protection).` };
  }

  // 4. Jika hostname sudah berupa IP langsung
  if (isPrivateIp(hostname)) {
    return { safe: false, reason: `Akses ke IP privat/lokal (${hostname}) diblokir.` };
  }

  // 5. Resolve DNS hostname ke IP riil untuk mencegah DNS Rebinding
  try {
    const lookup = await dns.lookup(hostname, { all: true });
    for (const record of lookup) {
      if (isPrivateIp(record.address)) {
        return {
          safe: false,
          reason: `Host '${hostname}' mengarah ke IP privat (${record.address}). Permintaan ditolak.`,
          resolvedIp: record.address
        };
      }
    }
  } catch (dnsErr) {
    return { safe: false, reason: `Gagal me-resolve alamat DNS '${hostname}': ${dnsErr.message}` };
  }

  return { safe: true, resolvedIp: null };
}

module.exports = {
  validateSafeUrl,
  isPrivateIp,
  BLOCKED_PORTS
};
