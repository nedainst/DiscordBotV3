/**
 * Base Module Template
 * Semua modul sistem menginduk pada kelas ini untuk menjamin konsistensi arsitektur,
 * dependensi eksplisit, validasi konfigurasi, dan monitoring status kesehatan.
 */

class BaseModule {
  /**
   * @param {Object} options
   * @param {string} options.name - Pengidentifikasi unik modul (e.g. 'moderation', 'economy')
   * @param {string} options.displayName - Nama tampilan modul (e.g. 'Moderasi & Keamanan')
   * @param {string} [options.version='1.0.0'] - Versi modul
   * @param {string} [options.description=''] - Deskripsi fungsi modul
   * @param {string[]} [options.commands=[]] - Daftar nama slash command yang dinaungi modul ini
   * @param {boolean} [options.defaultEnabled=true] - Status default untuk guild baru
   * @param {bigint[]} [options.requiredPermissions=[]] - Permission Discord yang diwajibkan
   * @param {string[]} [options.dependencies=[]] - Daftar modul lain yang wajib aktif sebelum modul ini dapat diaktifkan
   * @param {object} [options.defaultConfig={}] - Nilai konfigurasi default modul
   */
  constructor(options = {}) {
    if (!options.name) throw new Error('[BaseModule] Module name is required');

    this.name = options.name;
    this.displayName = options.displayName || options.name;
    this.version = options.version || '1.0.0';
    this.description = options.description || '';
    this.commands = Array.isArray(options.commands) ? options.commands : [];
    this.defaultEnabled = options.defaultEnabled !== undefined ? options.defaultEnabled : true;
    this.requiredPermissions = options.requiredPermissions || [];
    this.dependencies = Array.isArray(options.dependencies) ? options.dependencies : [];
    this.defaultConfig = options.defaultConfig && typeof options.defaultConfig === 'object' ? options.defaultConfig : {};
  }

  /**
   * Lifecycle hook saat modul dimuat pertama kali
   * @param {import('discord.js').Client} client
   */
  async onLoad(client) {
    // Override pada subclass jika membutuhkan inisialisasi background runner / scheduler
  }

  /**
   * Lifecycle hook saat modul dibongkar atau dinonaktifkan
   * @param {import('discord.js').Client} client
   */
  async onUnload(client) {
    // Override pada subclass untuk membersihkan timer / background listener
  }

  /**
   * Validasi struktur konfigurasi khusus modul
   * @param {object} config
   * @returns {{ valid: boolean, errors: string[] }}
   */
  validateConfig(config = {}) {
    return { valid: true, errors: [] };
  }

  /**
   * Mengambil status kesehatan modul saat ini
   * @param {import('discord.js').Client} [client]
   * @param {string} [guildId]
   * @returns {Promise<{ module: string, healthy: boolean, status: string, details?: any }>}
   */
  async getHealthStatus(client, guildId = null) {
    return {
      module: this.name,
      healthy: true,
      status: 'OPERATIONAL',
      version: this.version,
    };
  }
}

module.exports = BaseModule;
