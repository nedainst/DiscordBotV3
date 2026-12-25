const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');

/**
 * Utility helper untuk membuat TextInputActionRow dengan cepat
 */
function createTextInputRow(id, label, style = TextInputStyle.Short, placeholder = '', required = true, maxLength = 200, value = '') {
  const safeLabel = String(label || 'Input').trim().substring(0, 45);
  const input = new TextInputBuilder()
    .setCustomId(id)
    .setLabel(safeLabel)
    .setStyle(style)
    .setRequired(required);

  if (placeholder) input.setPlaceholder(String(placeholder).substring(0, 100));
  if (maxLength) input.setMaxLength(maxLength);
  if (value) input.setValue(String(value).substring(0, maxLength || 200));

  return new ActionRowBuilder().addComponents(input);
}

module.exports = {
  // 1. MODERASI: Banding Member
  createAppealModal() {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|mod_appeal')
      .setTitle('⚖️ Formulir Permohonan Banding Sanksi');

    modal.addComponents(
      createTextInputRow('sanksi_jenis', 'Jenis Sanksi yang Diberikan', TextInputStyle.Short, 'Contoh: Peringatan (Warn) / Timeout / Mute', true, 50),
      createTextInputRow('alasan_banding', 'Alasan Mengapa Sanksi Harus Dicabut', TextInputStyle.Paragraph, 'Jelaskan kronologi dan alasan mengapa Anda merasa sanksi ini keliru...', true, 1000)
    );
    return modal;
  },

  // 2. MODERASI: Sanksi Cepat Admin
  createSanctionModal() {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|mod_action')
      .setTitle('🔨 Eksekusi Sanksi Cepat Staf');

    modal.addComponents(
      createTextInputRow('target_id', 'ID Pengguna / Target', TextInputStyle.Short, 'Masukkan 17-20 digit ID Discord target...', true, 25),
      createTextInputRow('tindakan', 'Tindakan Sanksi (ban / kick / timeout / warn)', TextInputStyle.Short, 'Ketik: ban / kick / timeout / warn', true, 20),
      createTextInputRow('durasi', 'Durasi Waktu (Khusus Timeout)', TextInputStyle.Short, 'Contoh: 10m, 1h, 1d, 1w (kosongkan jika ban/kick)', false, 20),
      createTextInputRow('alasan', 'Alasan Resmi Sanksi', TextInputStyle.Paragraph, 'Catatan pelanggaran yang dicatat dalam log audit...', true, 500)
    );
    return modal;
  },

  // 3. MODERASI: Beri Peringatan
  createWarnModal() {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|mod_warn')
      .setTitle('⚠️ Berikan Peringatan Resmi');

    modal.addComponents(
      createTextInputRow('target_id', 'ID Pengguna Target', TextInputStyle.Short, 'ID akun Discord member...', true, 25),
      createTextInputRow('alasan', 'Alasan Peringatan', TextInputStyle.Paragraph, 'Tuliskan rincian pelanggaran aturan server...', true, 500)
    );
    return modal;
  },

  // 4. MODERASI: Purge / Clear Chat
  createClearModal() {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|mod_clear')
      .setTitle('🧹 Bersihkan Pesan Massal (Purge)');

    modal.addComponents(
      createTextInputRow('jumlah', 'Jumlah Pesan yang Dihapus (1 - 100)', TextInputStyle.Short, 'Contoh: 25', true, 3),
      createTextInputRow('target_id', 'Hanya Pesan Dari User ID Tertentu (Opsional)', TextInputStyle.Short, 'Biarkan kosong untuk semua member di saluran ini', false, 25)
    );
    return modal;
  },

  // 5. KEAMANAN: Lapor Celah / Ancaman Member
  createReportThreatModal() {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|sec_report_threat')
      .setTitle('🚨 Laporan Ancaman / Celah Keamanan');

    modal.addComponents(
      createTextInputRow('judul', 'Ringkasan Ancaman / Celah', TextInputStyle.Short, 'Contoh: Terdeteksi bot spam invite di voice', true, 100),
      createTextInputRow('pelaku', 'Akun / Bot Mencurigakan (Opsional)', TextInputStyle.Short, 'ID atau tag akun terduga pelaku...', false, 100),
      createTextInputRow('kronologi', 'Kronologi Lengkap & Link Bukti', TextInputStyle.Paragraph, 'Jelaskan bagaimana ancaman terjadi dan sertakan tautan bukti jika ada...', true, 1000)
    );
    return modal;
  },

  // 6. KEAMANAN: Konfigurasi Automod Admin
  createSecConfigModal(cfg = {}) {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|sec_config')
      .setTitle('⚙️ Konfigurasi Filter Keamanan Automod');

    modal.addComponents(
      createTextInputRow('anti_invite', 'Filter Anti-Invite (true / false)', TextInputStyle.Short, 'true atau false', true, 5, cfg.antiInvite !== false ? 'true' : 'false'),
      createTextInputRow('anti_spam', 'Filter Anti-Spam Cepat (true / false)', TextInputStyle.Short, 'true atau false', true, 5, cfg.antiSpam !== false ? 'true' : 'false'),
      createTextInputRow('anti_raid', 'Proteksi Akun Baru Anti-Raid (Hari)', TextInputStyle.Short, 'Contoh: 3 (0 untuk nonaktif)', true, 3, String(cfg.antiRaidMinAgeDays || 3)),
      createTextInputRow('log_channel_id', 'ID Channel Audit Log Keamanan', TextInputStyle.Short, 'ID saluran teks untuk log...', false, 25, cfg.logChannel || '')
    );
    return modal;
  },

  // 7. VERIFIKASI: Konfigurasi Parameter Admin
  createVerifyConfigModal(cfg = {}) {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|verify_admin_config')
      .setTitle('⚙️ Parameter Keamanan Sistem Verifikasi');

    modal.addComponents(
      createTextInputRow('role_id', 'ID Role Terverifikasi (Wajib)', TextInputStyle.Short, 'ID Role yang didapat saat lolos verifikasi...', true, 25, cfg.verifyRole || ''),
      createTextInputRow('unverified_role_id', 'ID Role Unverified (Dicabut Otomatis)', TextInputStyle.Short, 'ID Role unverified jika ada...', false, 25, cfg.verifyRemoveRole || ''),
      createTextInputRow('min_age_days', 'Batas Minimal Usia Akun Discord (Hari)', TextInputStyle.Short, 'Batas usia akun (Anti-Alt, contoh: 3)', true, 3, String(cfg.verifyMinAccountAgeDays || 0)),
      createTextInputRow('min_trust_score', 'Minimal Skor Kepercayaan AI (0-100)', TextInputStyle.Short, 'Batas skor kepercayaan AI (contoh: 40)', true, 3, String(cfg.verifyMinTrustScore || 40)),
      createTextInputRow('max_attempts', 'Maksimal Percobaan Gagal (1-5)', TextInputStyle.Short, 'Maksimal percobaan gagal sebelum lockout...', true, 1, String(cfg.verifyMaxAttempts || 3))
    );
    return modal;
  },

  // 8. SETUP: Quick Setup Admin
  createQuickSetupModal(cfg = {}) {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|setup_quick')
      .setTitle('⚙️ Setup Cepat Saluran & Role Server');

    modal.addComponents(
      createTextInputRow('welcome_channel_id', 'ID Saluran Sambutan (Welcome)', TextInputStyle.Short, 'ID channel pesan selamat datang...', false, 25, cfg.welcomeChannel || ''),
      createTextInputRow('leave_channel_id', 'ID Saluran Perpisahan (Leave)', TextInputStyle.Short, 'ID channel pesan perpisahan...', false, 25, cfg.leaveChannel || ''),
      createTextInputRow('ticket_category_id', 'ID Kategori Tiket Bantuan', TextInputStyle.Short, 'ID kategori tempat tiket dibuka...', false, 25, cfg.ticketCategory || ''),
      createTextInputRow('staff_role_id', 'ID Role Staf / Moderator Tiket', TextInputStyle.Short, 'ID role penanggung jawab tiket...', false, 25, cfg.ticketStaffRole || '')
    );
    return modal;
  },

  // 9. INFO: Ubah Bio Profil Member
  createProfileBioModal(currentBio = '') {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|info_bio')
      .setTitle('📝 Kustomisasi Bio Profil Warga');

    modal.addComponents(
      createTextInputRow('bio', 'Bio Profil Singkat', TextInputStyle.Paragraph, 'Tulis perkenalan singkat atau deskripsi diri Anda...', true, 300, currentBio),
      createTextInputRow('quote', 'Kutipan / Status Keren', TextInputStyle.Short, 'Slogan atau status favorit Anda...', false, 80)
    );
    return modal;
  },

  // 10. INFO: Lookup Data User Admin
  createAdminLookupModal() {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|info_lookup')
      .setTitle('🔍 Investigasi Intelijen Akun');

    modal.addComponents(
      createTextInputRow('target_id', 'ID Pengguna Discord Target', TextInputStyle.Short, 'Masukkan 17-20 digit ID Discord target...', true, 25)
    );
    return modal;
  },

  // 11. EKONOMI: Transfer Koin Member
  createEcoTransferModal() {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|eco_transfer')
      .setTitle('💸 Transfer Koin Antar Member');

    modal.addComponents(
      createTextInputRow('target_id', 'ID / Tag Akun Penerima', TextInputStyle.Short, 'Masukkan ID Discord teman Anda...', true, 25),
      createTextInputRow('amount', 'Jumlah Koin yang Ditransfer', TextInputStyle.Short, 'Contoh: 250', true, 10),
      createTextInputRow('note', 'Catatan Pengiriman (Opsional)', TextInputStyle.Short, 'Contoh: Bayar hutang / traktiran kopi...', false, 100)
    );
    return modal;
  },

  // 12. EKONOMI: Admin Funds Adjustment
  createEcoAdminFundsModal() {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|eco_admin_funds')
      .setTitle('➕ Penyesuaian Saldo Kas Member');

    modal.addComponents(
      createTextInputRow('action', 'Aksi (tambah / kurangi)', TextInputStyle.Short, 'Ketik: tambah ATAU kurangi', true, 10),
      createTextInputRow('target_id', 'ID Member Target', TextInputStyle.Short, 'Masukkan 17-20 digit ID Discord...', true, 25),
      createTextInputRow('amount', 'Jumlah Koin', TextInputStyle.Short, 'Contoh: 1000', true, 10),
      createTextInputRow('reason', 'Alasan Resmi Penyesuaian', TextInputStyle.Paragraph, 'Contoh: Hadiah event server / Penalti sanksi...', true, 200)
    );
    return modal;
  },

  // 13. EKONOMI: Tambah Item Toko Admin
  createEcoAddItemModal() {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|eco_add_item')
      .setTitle('📦 Tambah Barang Baru ke Toko Server');

    modal.addComponents(
      createTextInputRow('name', 'Nama Barang', TextInputStyle.Short, 'Contoh: VIP Pass 1 Bulan', true, 50),
      createTextInputRow('price', 'Harga Jual (Koin)', TextInputStyle.Short, 'Contoh: 5000', true, 10),
      createTextInputRow('description', 'Deskripsi Barang', TextInputStyle.Paragraph, 'Jelaskan keuntungan atau fungsi barang ini...', true, 300),
      createTextInputRow('role_id', 'ID Role Hadiah (Opsional)', TextInputStyle.Short, 'ID Role yang didapat saat dibeli (jika tipe role)...', false, 25)
    );
    return modal;
  },

  // 14. LEVEL: Kustomisasi Kartu Rank Member
  createLevelCustomCardModal(currentAccent = '', currentBanner = '') {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|level_custom_card')
      .setTitle('🎨 Kustomisasi Kartu Rank Profil');

    modal.addComponents(
      createTextInputRow('accent_color', 'Kode Warna Aksen Hex', TextInputStyle.Short, 'Contoh: #5865F2 atau #FF7700', false, 10, currentAccent || '#5865F2'),
      createTextInputRow('banner_url', 'URL Gambar Banner Background (PNG/JPG)', TextInputStyle.Short, 'https://i.imgur.com/... (Ukuran rekomendasi 1200x400)', false, 250, currentBanner || '')
    );
    return modal;
  },

  // 15. LEVEL: Admin Set XP / Level
  createLevelAdminSetModal() {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|level_admin_set')
      .setTitle('⚡ Kelola Level & XP Member');

    modal.addComponents(
      createTextInputRow('target_id', 'ID Member Target', TextInputStyle.Short, 'Masukkan 17-20 digit ID Discord target...', true, 25),
      createTextInputRow('mode', 'Aksi (set-level / tambah-xp / kurangi-xp)', TextInputStyle.Short, 'Ketik: set-level / tambah-xp / kurangi-xp', true, 15),
      createTextInputRow('value', 'Nilai Angka (Level atau XP)', TextInputStyle.Short, 'Contoh: 15 (untuk level) atau 500 (untuk XP)', true, 10)
    );
    return modal;
  },

  // 16. GAMES: Tantang Teman Member
  createGameChallengeModal() {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|game_ttt_challenge')
      .setTitle('⭕ Tantang Teman Bermain Tic-Tac-Toe');

    modal.addComponents(
      createTextInputRow('target_id', 'ID Teman Lawan Bermain', TextInputStyle.Short, 'Masukkan ID Discord teman Anda...', true, 25),
      createTextInputRow('bet', 'Taruhan Koin (Minimal 10 Koin)', TextInputStyle.Short, 'Contoh: 100', true, 10)
    );
    return modal;
  },

  // 17. GAMES: Konfigurasi Taruhan Admin
  createGameAdminConfigModal(cfg = {}) {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|game_admin_config')
      .setTitle('🎲 Regulasi Batas Taruhan Arcade');

    modal.addComponents(
      createTextInputRow('min_bet', 'Minimal Taruhan Koin', TextInputStyle.Short, 'Default: 10', true, 6, String(cfg.gameMinBet || 10)),
      createTextInputRow('max_bet', 'Maksimal Taruhan Koin', TextInputStyle.Short, 'Default: 50000', true, 7, String(cfg.gameMaxBet || 50000))
    );
    return modal;
  },

  // 18. PROTEKSI: Permohonan Akses / Role Khusus (Member)
  createProtectRequestAccessModal() {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|protect_request_access')
      .setTitle('✍️ Pengajuan Izin / Peran Staf');

    modal.addComponents(
      createTextInputRow('peran_diminta', 'Peran / Hak Akses yang Diajukan', TextInputStyle.Short, 'Contoh: Moderator Magang / Panitia Event / Verifier', true, 50),
      createTextInputRow('alasan_pengajuan', 'Alasan Pengajuan Hak Akses', TextInputStyle.Paragraph, 'Jelaskan tujuan dan mengapa Anda membutuhkan peran ini...', true, 500),
      createTextInputRow('pengalaman', 'Pengalaman / Kontribusi di Server (Opsional)', TextInputStyle.Paragraph, 'Sebutkan keaktifan atau kontribusi Anda...', false, 300)
    );
    return modal;
  },

  // 19. PROTEKSI: Konfigurasi Restricted Guard (Admin)
  createProtectConfigModal(cfg = {}) {
    const modal = new ModalBuilder()
      .setCustomId('nav_modal|protect_config')
      .setTitle('🛡️ Konfigurasi Restricted Guard');

    modal.addComponents(
      createTextInputRow('admin_role_id', 'ID Role Administrator Bot (Opsional)', TextInputStyle.Short, 'ID Role yang memiliki akses admin bot...', false, 25, cfg.adminRole || ''),
      createTextInputRow('mod_role_id', 'ID Role Moderator Bot (Opsional)', TextInputStyle.Short, 'ID Role yang memiliki akses moderasi bot...', false, 25, cfg.modRole || ''),
      createTextInputRow('log_attempts', 'Catat Percobaan Ilegal ke Log? (ya/tidak)', TextInputStyle.Short, 'ya / tidak', true, 10, cfg.logRestrictedAttempts !== false ? 'ya' : 'tidak')
    );
    return modal;
  },
};
