/**
 * Katalog Default Message & Embed Templates
 * Menyediakan template bawaan bot berstandar Discord API v10 yang dapat dikustomisasi per server.
 */

const DEFAULT_TEMPLATES = {
  // ==========================================
  // 1. WELCOME & LEAVE CATEGORY
  // ==========================================
  WELCOME_JOIN: {
    key: 'WELCOME_JOIN',
    category: 'WELCOME',
    name: 'Pesan Sambutan Member Masuk',
    description: 'Dikirim ke channel sambutan saat member baru bergabung ke server.',
    content: 'Selamat datang {user} di **{server}**! 🎉',
    embed: {
      title: '🎉 SELAMAT DATANG DI {server}!',
      description: 'Hai {user}, selamat datang di server kami!\nKamu adalah anggota ke-**{memberCount}**.\n\nJangan lupa baca peraturan server dan selamat bersenang-senang! ✨',
      color: '#5865F2',
      thumbnail: '{userAvatar}',
      fields: [
        { name: '👤 Akun Dibuat', value: '{createdTimestamp}', inline: true },
        { name: '📥 Bergabung', value: '{joinedTimestamp}', inline: true },
      ],
      footer: 'ID Pengguna: {userId}',
    },
    allowedMentions: { parse: ['users'] },
  },

  WELCOME_DM: {
    key: 'WELCOME_DM',
    category: 'WELCOME',
    name: 'Pesan DM Member Masuk',
    description: 'Dikirim langsung via Direct Message (DM) ke member baru.',
    content: '',
    embed: {
      title: 'Selamat Datang di {server}!',
      description: 'Halo {username}, terima kasih telah bergabung dengan komunitas **{server}**! 🎉\n\nJika membutuhkan bantuan atau ada pertanyaan, jangan ragu untuk menghubungi tim staf.',
      color: '#2B2D31',
      thumbnail: '{serverIcon}',
      footer: '{server} Official Bot',
    },
    allowedMentions: { parse: [] },
  },

  LEAVE_PART: {
    key: 'LEAVE_PART',
    category: 'WELCOME',
    name: 'Pesan Member Keluar',
    description: 'Dikirim saat seorang member meninggalkan atau dikeluarkan dari server.',
    content: '',
    embed: {
      title: '👋 SAMPAI JUMPA!',
      description: '**{username}** telah meninggalkan server.\nKini tersisa **{memberCount}** anggota di **{server}**.',
      color: '#ED4245',
      thumbnail: '{userAvatar}',
      footer: 'ID: {userId}',
    },
    allowedMentions: { parse: [] },
  },

  // ==========================================
  // 2. MODERATION CATEGORY
  // ==========================================
  MOD_BAN_DM: {
    key: 'MOD_BAN_DM',
    category: 'MODERATION',
    name: 'DM Sanksi Banned',
    description: 'Dikirim ke DM member sebelum akun diblokir (banned).',
    content: '',
    embed: {
      title: '⛔ PEMBERITAHUAN PEMBLOKIRAN (BANNED)',
      description: 'Anda telah diblokir secara permanen dari server **{server}**.',
      color: '#ED4245',
      thumbnail: '{serverIcon}',
      fields: [
        { name: 'Alasan', value: '{reason}', inline: false },
        { name: 'Moderator', value: '{moderatorTag}', inline: true },
      ],
      footer: 'Sanksi Keamanan Server',
    },
    allowedMentions: { parse: [] },
  },

  MOD_BAN_SUCCESS: {
    key: 'MOD_BAN_SUCCESS',
    category: 'MODERATION',
    name: 'Pengumuman Member Dibanned',
    description: 'Pesan respon moderator setelah eksekusi ban sukses.',
    content: '',
    embed: {
      title: '✅ Member Berhasil Dibanned (Kasus #{caseId})',
      description: 'Tindakan pemblokiran member telah berhasil dieksekusi.',
      color: '#57F287',
      fields: [
        { name: 'Target', value: '{user} (`{userId}`)', inline: true },
        { name: 'Moderator', value: '{moderator}', inline: true },
        { name: 'Kasus', value: '#{caseId}', inline: true },
        { name: 'Alasan', value: '{reason}', inline: false },
      ],
      footer: 'Sistem Moderasi Terpadu',
    },
    allowedMentions: { parse: ['users'] },
  },

  MOD_UNBAN_SUCCESS: {
    key: 'MOD_UNBAN_SUCCESS',
    category: 'MODERATION',
    name: 'Pengumuman Pembatalan Blokir (Unban)',
    description: 'Pesan respon unban sukses.',
    content: '',
    embed: {
      title: '✅ Pemblokiran Dibatalkan (Kasus #{caseId})',
      description: 'Pengguna telah berhasil di-unban dari server.',
      color: '#57F287',
      fields: [
        { name: 'Target ID', value: '`{userId}`', inline: true },
        { name: 'Moderator', value: '{moderator}', inline: true },
        { name: 'Alasan', value: '{reason}', inline: false },
      ],
      footer: 'Sistem Moderasi Terpadu',
    },
    allowedMentions: { parse: ['users'] },
  },

  MOD_KICK_DM: {
    key: 'MOD_KICK_DM',
    category: 'MODERATION',
    name: 'DM Sanksi Kick',
    description: 'Dikirim ke DM member sebelum dikeluarkan dari server.',
    content: '',
    embed: {
      title: '👢 PEMBERITAHUAN DIKELUARKAN (KICK)',
      description: 'Anda telah dikeluarkan dari server **{server}**.',
      color: '#FEE75C',
      fields: [
        { name: 'Alasan', value: '{reason}', inline: false },
        { name: 'Moderator', value: '{moderatorTag}', inline: true },
      ],
      footer: 'Anda masih dapat bergabung kembali dengan undangan valid.',
    },
    allowedMentions: { parse: [] },
  },

  MOD_KICK_SUCCESS: {
    key: 'MOD_KICK_SUCCESS',
    category: 'MODERATION',
    name: 'Pengumuman Member Dikick',
    description: 'Respon setelah member berhasil dikeluarkan.',
    content: '',
    embed: {
      title: '✅ Member Berhasil Dikeluarkan (Kasus #{caseId})',
      description: 'Tindakan kick telah dieksekusi oleh moderator.',
      color: '#57F287',
      fields: [
        { name: 'Target', value: '{user} (`{userId}`)', inline: true },
        { name: 'Moderator', value: '{moderator}', inline: true },
        { name: 'Alasan', value: '{reason}', inline: false },
      ],
      footer: 'Sistem Moderasi Terpadu',
    },
    allowedMentions: { parse: ['users'] },
  },

  MOD_TIMEOUT_DM: {
    key: 'MOD_TIMEOUT_DM',
    category: 'MODERATION',
    name: 'DM Sanksi Timeout',
    description: 'Dikirim saat member dikenai timeout (mute sementara).',
    content: '',
    embed: {
      title: '⏳ PEMBERITAHUAN TIMEOUT (MUTE)',
      description: 'Aktivitas percakapan Anda dibatasi sementara di **{server}**.',
      color: '#FEE75C',
      fields: [
        { name: 'Durasi', value: '{duration}', inline: true },
        { name: 'Moderator', value: '{moderatorTag}', inline: true },
        { name: 'Alasan', value: '{reason}', inline: false },
      ],
      footer: 'Gunakan waktu ini untuk membaca peraturan server kembali.',
    },
    allowedMentions: { parse: [] },
  },

  MOD_TIMEOUT_SUCCESS: {
    key: 'MOD_TIMEOUT_SUCCESS',
    category: 'MODERATION',
    name: 'Pengumuman Member Ditimeout',
    description: 'Respon setelah member berhasil dibatasi/timeout.',
    content: '',
    embed: {
      title: '⏳ Member Dibatasi Sementara (Kasus #{caseId})',
      description: 'Pembatasan interaksi member berhasil diterapkan.',
      color: '#57F287',
      fields: [
        { name: 'Target', value: '{user} (`{userId}`)', inline: true },
        { name: 'Durasi', value: '{duration}', inline: true },
        { name: 'Moderator', value: '{moderator}', inline: true },
        { name: 'Alasan', value: '{reason}', inline: false },
      ],
      footer: 'Sistem Moderasi Terpadu',
    },
    allowedMentions: { parse: ['users'] },
  },

  MOD_WARN_DM: {
    key: 'MOD_WARN_DM',
    category: 'MODERATION',
    name: 'DM Peringatan Resmi',
    description: 'Dikirim saat member mendapatkan surat peringatan (warn).',
    content: '',
    embed: {
      title: '⚠️ PERINGATAN RESMI SERVER (WARNING)',
      description: 'Anda menerima peringatan resmi dari moderator di server **{server}**.',
      color: '#FEE75C',
      fields: [
        { name: 'Alasan', value: '{reason}', inline: false },
        { name: 'Moderator', value: '{moderatorTag}', inline: true },
      ],
      footer: 'Pelanggaran berulang dapat berujung sanksi lebih berat.',
    },
    allowedMentions: { parse: [] },
  },

  MOD_WARN_SUCCESS: {
    key: 'MOD_WARN_SUCCESS',
    category: 'MODERATION',
    name: 'Pengumuman Peringatan Member',
    description: 'Respon setelah surat peringatan diberikan.',
    content: '',
    embed: {
      title: '⚠️ Peringatan Berhasil Diberikan (Kasus #{caseId})',
      description: 'Surat peringatan telah dicatat ke database pelanggaran.',
      color: '#57F287',
      fields: [
        { name: 'Target', value: '{user} (`{userId}`)', inline: true },
        { name: 'Moderator', value: '{moderator}', inline: true },
        { name: 'Alasan', value: '{reason}', inline: false },
      ],
      footer: 'Sistem Moderasi Terpadu',
    },
    allowedMentions: { parse: ['users'] },
  },

  MOD_UNTIMEOUT_DM: {
    key: 'MOD_UNTIMEOUT_DM',
    category: 'MODERATION',
    name: 'DM Pencabutan Timeout',
    description: 'Dikirim ke member saat status timeout dicabut oleh moderator.',
    content: '',
    embed: {
      title: '⏱️ PEMBATASAN DICABUT (UNTIMEOUT)',
      description: 'Status pembatasan interaksi Anda di server **{server}** telah dicabut.',
      color: '#57F287',
      fields: [
        { name: 'Moderator', value: '{moderatorTag}', inline: true },
        { name: 'Alasan', value: '{reason}', inline: false },
      ],
      footer: 'Anda sekarang dapat kembali berpartisipasi dalam percakapan.',
    },
    allowedMentions: { parse: [] },
  },

  MOD_UNTIMEOUT_SUCCESS: {
    key: 'MOD_UNTIMEOUT_SUCCESS',
    category: 'MODERATION',
    name: 'Pengumuman Untimeout Sukses',
    description: 'Respon setelah status timeout berhasil dicabut.',
    content: '',
    embed: {
      title: '⏱️ Status Timeout Berhasil Dicabut (Kasus #{caseId})',
      description: 'Pembatasan interaksi member telah dicabut oleh moderator.',
      color: '#57F287',
      fields: [
        { name: 'Target', value: '{user} (`{userId}`)', inline: true },
        { name: 'Moderator', value: '{moderator}', inline: true },
        { name: 'Alasan', value: '{reason}', inline: false },
      ],
      footer: 'Sistem Moderasi Terpadu',
    },
    allowedMentions: { parse: ['users'] },
  },

  MOD_LOG_EMBED: {
    key: 'MOD_LOG_EMBED',
    category: 'MODERATION',
    name: 'Format Log Audit Moderasi',
    description: 'Format embed yang dikirim ke saluran log audit saat tindakan moderasi terjadi.',
    content: '',
    embed: {
      title: '⚖️ Tindakan Moderasi: {action}',
      color: '#EF4444',
      fields: [
        { name: 'Target Pelanggar', value: '{user} (`{userId}`)', inline: true },
        { name: 'Moderator Eksekutor', value: '{moderator}', inline: true },
        { name: 'Alasan Tindakan', value: '{reason}', inline: false },
      ],
      footer: '{server} • Audit Moderasi',
    },
    allowedMentions: { parse: [] },
  },

  AUTOMOD_ALERT: {
    key: 'AUTOMOD_ALERT',
    category: 'MODERATION',
    name: 'Peringatan Keamanan AutoMod',
    description: 'Dikirim ke saluran log keamanan saat filter otomatis mendeteksi ancaman.',
    content: '',
    embed: {
      title: '🚨 PERINGATAN SISTEM KEAMANAN (AUTOMOD)',
      description: 'Aktivitas yang melanggar aturan proteksi server terdeteksi.',
      color: '#ED4245',
      fields: [
        { name: 'Pelanggar', value: '{user} (`{userId}`)', inline: true },
        { name: 'Jenis Pelanggaran', value: '{reason}', inline: true },
        { name: 'Saluran', value: '{channel}', inline: true },
      ],
      footer: '{server} • Sistem Proteksi Terpadu',
    },
    allowedMentions: { parse: [] },
  },

  AUTOMOD_WARN_DM: {
    key: 'AUTOMOD_WARN_DM',
    category: 'MODERATION',
    name: 'DM Peringatan AutoMod',
    description: 'Dikirim ke DM member saat pesan atau aksi mereka dibatalkan oleh filter otomatis.',
    content: '',
    embed: {
      title: '⚠️ Peringatan Keamanan Otomatis',
      description: 'Pesan atau tindakan Anda di server **{server}** telah difilter secara otomatis oleh sistem.',
      color: '#FEE75C',
      fields: [
        { name: 'Alasan Pelanggaran', value: '{reason}', inline: false },
      ],
      footer: 'Harap patuhi peraturan server.',
    },
    allowedMentions: { parse: [] },
  },

  // ==========================================
  // 3. COMMUNITY CATEGORY
  // ==========================================
  COMMUNITY_SUGGESTION_NEW: {
    key: 'COMMUNITY_SUGGESTION_NEW',
    category: 'COMMUNITY',
    name: 'Kartu Usulan / Saran Baru',
    description: 'Format kartu saran member yang diposting ke channel voting saran.',
    content: '',
    embed: {
      title: '💡 SARAN #{suggestionId}: {suggestionTitle}',
      description: '{suggestionDescription}',
      color: '#38BDF8',
      fields: [
        { name: '👤 Pengusul', value: '{user}', inline: true },
        { name: '🏷️ Kategori', value: '{suggestionCategory}', inline: true },
        { name: '📊 Status', value: '{suggestionStatus}', inline: true },
      ],
      footer: '{server} • Sistem Saran Komunitas',
    },
    allowedMentions: { parse: ['users'] },
  },

  COMMUNITY_SUGGESTION_STATUS: {
    key: 'COMMUNITY_SUGGESTION_STATUS',
    category: 'COMMUNITY',
    name: 'Pembaruan Keputusan Saran',
    description: 'Notifikasi saat staf memperbarui status saran (Diterima / Ditolak / Pertimbangan).',
    content: 'Pembaruan status untuk saran #{suggestionId}:',
    embed: {
      title: '📢 Pembaruan Saran #{suggestionId}',
      description: 'Status saran **"{suggestionTitle}"** telah diperbarui.',
      color: '#5865F2',
      fields: [
        { name: 'Status Baru', value: '{suggestionStatus}', inline: true },
        { name: 'Moderator / Staf', value: '{moderator}', inline: true },
        { name: 'Catatan Staf', value: '{reason}', inline: false },
      ],
      footer: '{server} • Saran Komunitas',
    },
    allowedMentions: { parse: ['users'] },
  },

  COMMUNITY_POLL_NEW: {
    key: 'COMMUNITY_POLL_NEW',
    category: 'COMMUNITY',
    name: 'Kartu Polling Komunitas',
    description: 'Format kartu polling pemungutan suara yang diposting untuk umum.',
    content: '',
    embed: {
      title: '📊 POLLING KOMUNITAS',
      description: '{pollQuestion}',
      color: '#06B6D4',
      footer: 'Klik tombol di bawah untuk memberikan suara Anda',
    },
    allowedMentions: { parse: [] },
  },

  COMMUNITY_POLL_CLOSED: {
    key: 'COMMUNITY_POLL_CLOSED',
    category: 'COMMUNITY',
    name: 'Hasil Akhir Polling Ditutup',
    description: 'Format pengumuman rekapitulasi suara saat polling resmi ditutup.',
    content: 'Pemungutan suara telah resmi ditutup.',
    embed: {
      title: '📊 HASIL AKHIR POLLING [DITUTUP]',
      description: '{pollQuestion}\n\n**Total Pemilih:** {pollTotalVotes} suara',
      color: '#64748B',
      footer: 'Polling telah ditutup • Rekapitulasi suara selesai',
    },
    allowedMentions: { parse: [] },
  },

  COMMUNITY_AUTO_RESPONSE: {
    key: 'COMMUNITY_AUTO_RESPONSE',
    category: 'COMMUNITY',
    name: 'Balasan Auto-Response',
    description: 'Format template balasan otomatis bot terhadap pemicu teks kata kunci.',
    content: '{reply}',
    allowedMentions: { parse: ['users'] },
  },

  COMMUNITY_FAQ_ANSWER: {
    key: 'COMMUNITY_FAQ_ANSWER',
    category: 'COMMUNITY',
    name: 'Jawaban FAQ Komunitas',
    description: 'Format embed balasan tanya jawab resmi dari basis pengetahuan server.',
    content: '',
    embed: {
      title: '💡 Tanya Jawab: {faqQuestion}',
      description: '{faqAnswer}',
      color: '#5865F2',
      footer: 'Kategori: {faqCategory} • {server} Knowledge Base',
    },
    allowedMentions: { parse: [] },
  },

  COMMUNITY_FAQ_SEARCH_RESULTS: {
    key: 'COMMUNITY_FAQ_SEARCH_RESULTS',
    category: 'COMMUNITY',
    name: 'Hasil Pencarian FAQ & Panduan',
    description: 'Daftar topik panduan yang cocok dengan kata kunci pencarian member.',
    content: '',
    embed: {
      title: '📚 Basis Pengetahuan Server ({faqMatchesCount} Topik)',
      description: 'Berikut topik FAQ yang paling relevan dengan pencarian Anda:\n\n{faqList}',
      color: '#57F287',
      footer: '{server} Knowledge Base • Gunakan /faq search untuk topik lain',
    },
    allowedMentions: { parse: [] },
  },

  // ==========================================
  // 4. TICKETS CATEGORY
  // ==========================================
  TICKET_OPEN_PANEL: {
    key: 'TICKET_OPEN_PANEL',
    category: 'TICKETS',
    name: 'Panel Utama Pembuatan Tiket',
    description: 'Embed utama yang dipasang di channel support untuk membuka tiket.',
    content: '',
    embed: {
      title: '🎫 PUSAT BANTUAN & TIKET DUKUNGAN',
      description: 'Butuh bantuan staf, ingin melaporkan masalah, atau mengajukan pertanyaan?\nKlik tombol di bawah ini untuk membuka tiket baru.',
      color: '#5865F2',
      thumbnail: '{serverIcon}',
      fields: [
        { name: '🕒 Jam Operasional', value: 'Respon tergantung ketersediaan staf online', inline: true },
        { name: '📌 Etika Bertanya', value: 'Sampaikan masalah Anda dengan jelas dan sopan', inline: true },
      ],
      footer: '{server} • Support Desk',
    },
    allowedMentions: { parse: [] },
  },

  TICKET_CREATED_MSG: {
    key: 'TICKET_CREATED_MSG',
    category: 'TICKETS',
    name: 'Pesan Pembuka di Channel Tiket',
    description: 'Pesan pertama yang dikirim saat channel tiket baru dibuat.',
    content: 'Halo {user}, tiket dukungan kamu telah siap!',
    embed: {
      title: '🎫 Tiket Dukungan #{ticketId}',
      description: 'Terima kasih telah menghubungi kami.\nJelaskan kendala Anda secara rinci, dan staf kami akan segera merespons.',
      color: '#5865F2',
      fields: [
        { name: 'Kategori', value: '{ticketCategory}', inline: true },
        { name: 'Waktu Dibuat', value: '{timestamp}', inline: true },
      ],
      footer: 'Gunakan tombol di bawah untuk mengelola atau menutup tiket.',
    },
    allowedMentions: { parse: ['users'] },
  },

  TICKET_CLOSE_MSG: {
    key: 'TICKET_CLOSE_MSG',
    category: 'TICKETS',
    name: 'Notifikasi Penutupan Tiket',
    description: 'Embed yang dikirim saat saluran tiket ditutup oleh staf atau anggota.',
    content: '',
    embed: {
      title: '🔒 Tiket Bantuan Ditutup',
      description: 'Tiket #{ticketId} telah resmi ditutup oleh {closedBy}.\n**Alasan:** {reason}\n\nIzin obrolan saluran telah dikunci dan transkrip telah diarsipkan.',
      color: '#ED4245',
      fields: [
        { name: 'Nomor Tiket', value: '#{ticketId}', inline: true },
        { name: 'Ditutup Oleh', value: '{closedBy}', inline: true },
        { name: 'Alasan', value: '{reason}', inline: false },
      ],
      footer: 'Gunakan tombol di bawah untuk mengunduh transkrip atau membuka kembali tiket.',
    },
    allowedMentions: { parse: ['users'] },
  },

  TICKET_TRANSCRIPT_MSG: {
    key: 'TICKET_TRANSCRIPT_MSG',
    category: 'TICKETS',
    name: 'Log Transkrip Tiket',
    description: 'Format pesan log saat transkrip HTML tiket selesai diarsipkan.',
    content: '',
    embed: {
      title: '💾 Arsip Transkrip Tiket #{ticketId}',
      description: 'Arsip riwayat percakapan untuk tiket #{ticketId} ({ticketCategory}) telah disimpan.',
      color: '#5865F2',
      fields: [
        { name: 'Pembuat', value: '{user}', inline: true },
        { name: 'Ditutup Oleh', value: '{closedBy}', inline: true },
        { name: 'Tautan Transkrip', value: '{transcriptUrl}', inline: false },
      ],
      footer: '{server} • Log Transkrip Tiket',
    },
    allowedMentions: { parse: [] },
  },

  TICKET_CSAT_SURVEY: {
    key: 'TICKET_CSAT_SURVEY',
    category: 'TICKETS',
    name: 'Survei Kepuasan Layanan (CSAT)',
    description: 'Embed survei penilaian bintang (1-5) yang dikirim setelah tiket diselesaikan.',
    content: 'Halo {user}, tiket dukungan kamu telah selesai ditangani!',
    embed: {
      title: '⭐ Survei Kepuasan Pelayanan Staf',
      description: 'Bagaimana pengalaman Anda terhadap penanganan tiket #{ticketId} oleh tim kami?\nSilakan klik salah satu bintang di bawah ini untuk memberikan penilaian:',
      color: '#FEE75C',
      footer: 'Ulasan Anda sangat berharga untuk meningkatkan kualitas layanan server.',
    },
    allowedMentions: { parse: ['users'] },
  },

  // ==========================================
  // 5. LEVELING CATEGORY
  // ==========================================
  LEVEL_UP_MSG: {
    key: 'LEVEL_UP_MSG',
    category: 'LEVELING',
    name: 'Pengumuman Naik Level',
    description: 'Dikirim saat member mencapai level aktivitas baru.',
    content: '🎉 Selamat {user}, kamu berhasil naik ke **Level {level}**!',
    embed: {
      title: '🌟 LEVEL UP!',
      description: 'Selamat {user}! Keaktifanmu di server membuahkan hasil.',
      color: '#FEE75C',
      thumbnail: '{userAvatar}',
      fields: [
        { name: 'Level Baru', value: '🏅 **{level}**', inline: true },
        { name: 'Total XP', value: '⚡ {xp}', inline: true },
      ],
      footer: 'Terus aktif berinteraksi di {server}!',
    },
    allowedMentions: { parse: ['users'] },
  },

  LEVEL_RANK_CARD: {
    key: 'LEVEL_RANK_CARD',
    category: 'LEVELING',
    name: 'Kartu Peringkat (Rank Card)',
    description: 'Embed ringkasan peringkat, level, dan persentase progres XP member.',
    content: '',
    embed: {
      title: '{tierEmoji} Level {level} ({tierName})',
      description: 'Ringkasan progres aktivitas level member di **{server}**.',
      color: '#5865F2',
      thumbnail: '{userAvatar}',
      fields: [
        { name: '🏆 Peringkat Server', value: '`#{rank}`', inline: true },
        { name: '⭐ Level Saat Ini', value: '`Level {level}`', inline: true },
        { name: '⚡ Total XP', value: '`{xp} XP`', inline: true },
        { name: '📊 Progres Menuju Level Berikutnya', value: '`{currentXp} / {requiredXp} XP` ({percentage}%)', inline: false },
      ],
      footer: '{server} • Sistem Leveling Server',
    },
    allowedMentions: { parse: [] },
  },

  LEVEL_LEADERBOARD: {
    key: 'LEVEL_LEADERBOARD',
    category: 'LEVELING',
    name: 'Papan Peringkat (Leaderboard)',
    description: 'Embed papan peringkat keaktifan level dan obrolan member server.',
    content: '',
    embed: {
      title: '🏆 Peringkat Level & Keaktifan Server',
      description: 'Daftar anggota paling aktif mengumpulkan XP di **{server}**.',
      color: '#5865F2',
      thumbnail: '{serverIcon}',
      footer: '{server} • Papan Peringkat',
    },
    allowedMentions: { parse: [] },
  },

  // ==========================================
  // 6. ECONOMY CATEGORY
  // ==========================================
  ECONOMY_DAILY_CLAIM: {
    key: 'ECONOMY_DAILY_CLAIM',
    category: 'ECONOMY',
    name: 'Klaim Hadiah Harian',
    description: 'Respon saat member mengklaim koin daily.',
    content: '',
    embed: {
      title: '💰 Hadiah Harian Berhasil Diklaim!',
      description: 'Kamu telah menerima hadiah harian sebesar **🪙 {amount} koin**!',
      color: '#57F287',
      fields: [
        { name: 'Saldo Dompet', value: '🪙 {balance} koin', inline: true },
      ],
      footer: 'Kembalilah besok untuk mengklaim reward berikutnya!',
    },
    allowedMentions: { parse: [] },
  },

  ECONOMY_TRANSFER_SUCCESS: {
    key: 'ECONOMY_TRANSFER_SUCCESS',
    category: 'ECONOMY',
    name: 'Pengiriman Koin Sukses',
    description: 'Respon saat member berhasil mentransfer saldo koin ke pengguna lain.',
    content: '',
    embed: {
      title: '💸 Transfer Saldo Berhasil',
      description: 'Transfer koin telah berhasil diproses ke rekening tujuan.',
      color: '#57F287',
      fields: [
        { name: 'Penerima', value: '{user}', inline: true },
        { name: 'Nominal', value: '🪙 {amount} koin', inline: true },
        { name: 'Sisa Saldo Anda', value: '🪙 {balance} koin', inline: true },
      ],
      footer: 'Sistem Ekonomi Server',
    },
    allowedMentions: { parse: ['users'] },
  },

  ECONOMY_BALANCE: {
    key: 'ECONOMY_BALANCE',
    category: 'ECONOMY',
    name: 'Informasi Saldo Koin (Balance)',
    description: 'Embed rincian saldo dompet tunai, tabungan bank, dan total kekayaan.',
    content: '',
    embed: {
      title: '💳 Saldo Koin - {username}',
      description: 'Rincian dompet dan tabungan perbankan di **{server}**.',
      color: '#3B82F6',
      thumbnail: '{userAvatar}',
      fields: [
        { name: '💰 Uang Tunai (Wallet)', value: '**{wallet}** Koin', inline: true },
        { name: '🏦 Tabungan Bank', value: '**{bank}** Koin', inline: true },
        { name: '💎 Total Kekayaan', value: '**{totalWealth}** Koin', inline: false },
      ],
      footer: '{server} • Sistem Ekonomi Terpadu',
    },
    allowedMentions: { parse: [] },
  },

  ECONOMY_WORK: {
    key: 'ECONOMY_WORK',
    category: 'ECONOMY',
    name: 'Upah Kerja (Work Payout)',
    description: 'Embed notifikasi gaji setelah menyelesaikan pekerjaan mini-job.',
    content: '',
    embed: {
      title: '💼 Gaji Kerja Diterima!',
      description: 'Setelah giat **{job}**, kamu menerima upah sebesar **🪙 {amount} Koin**.\nSaldo Dompet sekarang: **{balance} Koin**.',
      color: '#10B981',
      thumbnail: '{userAvatar}',
      footer: 'Istirahat sejenak sebelum bekerja kembali.',
    },
    allowedMentions: { parse: [] },
  },

  ECONOMY_SHOP_LIST: {
    key: 'ECONOMY_SHOP_LIST',
    category: 'ECONOMY',
    name: 'Katalog Toko Server (Shop)',
    description: 'Embed daftar barang dan role yang dijual di toko server.',
    content: '',
    embed: {
      title: '🛒 Toko Server (Economy Shop)',
      description: 'Gunakan `/eco buy <nama_barang>` untuk membeli barang pilihan Anda.',
      color: '#5865F2',
      thumbnail: '{serverIcon}',
      footer: '{server} • Toko Resmi Server',
    },
    allowedMentions: { parse: [] },
  },

  ECONOMY_BUY_SUCCESS: {
    key: 'ECONOMY_BUY_SUCCESS',
    category: 'ECONOMY',
    name: 'Konfirmasi Pembelian Toko',
    description: 'Embed bukti struk pembelian barang dari toko server.',
    content: '',
    embed: {
      title: '🛍️ Pembelian Toko Berhasil!',
      description: 'Selamat! Kamu telah membeli **{item}** seharga **🪙 {price} Koin**.\n💰 **Sisa Saldo Dompet:** {balance} Koin.',
      color: '#10B981',
      thumbnail: '{userAvatar}',
      footer: '{server} • Struk Belanja',
    },
    allowedMentions: { parse: [] },
  },

  // ==========================================
  // 7. GAMES & RPG CATEGORY
  // ==========================================
  GAME_COINFLIP_RESULT: {
    key: 'GAME_COINFLIP_RESULT',
    category: 'GAMES',
    name: 'Hasil Lempar Koin (Coinflip)',
    description: 'Embed hasil taruhan lempar koin keberuntungan.',
    content: '',
    embed: {
      title: '🪙 Lempar Koin Keberuntungan (Coinflip)',
      description: 'Pemain: {user}\nTaruhan: **{bet} Koin**\n\n👤 Pilihan Anda: **{userChoice}**\n🪙 Hasil Lemparan: **{flipResult}**\n\n💰 **Profit/Loss:** {profit} Koin\n💳 **Sisa Saldo Koin:** {balance} Koin',
      color: '#10B981',
      footer: 'Peluang 50:50 yang adil dan transparan!',
    },
    allowedMentions: { parse: [] },
  },

  GAME_SLOT_RESULT: {
    key: 'GAME_SLOT_RESULT',
    category: 'GAMES',
    name: 'Hasil Mesin Slot (Slot Machine)',
    description: 'Embed hasil putaran mesin slot kasino klasik.',
    content: '',
    embed: {
      title: '🎰 Las Vegas — Mesin Slot Klasik',
      description: 'Pemain: {user}\nTaruhan: **{bet} Koin**\n\n╔═══════════════════════╗\n║   {reels}   ║\n╚═══════════════════════╝\n\n💰 **Hadiah:** +{payout} (Profit: {profit} Koin)\n💳 **Sisa Saldo Koin:** {balance} Koin',
      color: '#10B981',
      footer: 'Putar lagi untuk mengadu keberuntungan Anda!',
    },
    allowedMentions: { parse: [] },
  },

  GAME_WORDGUESS_START: {
    key: 'GAME_WORDGUESS_START',
    category: 'GAMES',
    name: 'Mulai Tebak Kata (Word Guess)',
    description: 'Embed tantangan anagram tebak kata bahasa Indonesia di chat.',
    content: '🔤 **TANTANGAN TEBAK KATA DIMULAI!**',
    embed: {
      title: '🔤 Tantangan Tebak Kata Komunitas',
      description: 'Susun huruf acak di bawah ini menjadi kata yang tepat!\n\n🧩 **Huruf Acak:** `{scrambled}`\n💡 **Petunjuk:** *{hint}*\n\nKetik jawaban Anda langsung di saluran ini!',
      color: '#38BDF8',
      fields: [
        { name: '🎁 Hadiah Pemenang', value: '🪙 50 Koin • ⚡ 30 XP', inline: true },
      ],
      footer: 'Tebak kata terbuka untuk seluruh member server',
    },
    allowedMentions: { parse: [] },
  },

  GAME_WORDGUESS_WIN: {
    key: 'GAME_WORDGUESS_WIN',
    category: 'GAMES',
    name: 'Kemenangan Tebak Kata',
    description: 'Embed pengumuman pemenang yang berhasil menebak anagram kata.',
    content: '🎉 Selamat kepada pemenang tebak kata!',
    embed: {
      title: '🎉 TEBAKAN TEPAT!',
      description: 'Selamat kepada {winner} yang berhasil menebak kata **{word}** setelah **{attempts}** percobaan!\n\n🎁 **Hadiah Diterima:** 🪙 +50 Koin • ⚡ +30 XP',
      color: '#10B981',
      footer: 'Tantangan tebak kata selesai • Nantikan putaran berikutnya!',
    },
    allowedMentions: { parse: ['users'] },
  },

  RPG_CRAFT_SUCCESS: {
    key: 'RPG_CRAFT_SUCCESS',
    category: 'GAMES',
    name: 'Hasil Pembuatan Item (Crafting)',
    description: 'Embed konfirmasi crafting resep RPG sukses.',
    content: '',
    embed: {
      title: '🔨 Pembuatan Item (Crafting) Berhasil!',
      description: 'Selamat! Anda telah berhasil menempa **{recipe}** melalui meja tempa RPG.',
      color: '#F59E0B',
      fields: [
        { name: 'Item Diperoleh', value: '📦 **{recipe}**', inline: true },
        { name: 'Biaya Koin', value: '🪙 {cost} Koin', inline: true },
      ],
      footer: '{server} • RPG Crafting Workshop',
    },
    allowedMentions: { parse: [] },
  },

  QUEST_DAILY_PANEL: {
    key: 'QUEST_DAILY_PANEL',
    category: 'GAMES',
    name: 'Papan Misi Harian & Streak (Quests)',
    description: 'Embed daftar misi harian dan rekor daily streak member.',
    content: '',
    embed: {
      title: '📜 Papan Misi Harian & Daily Streak',
      description: 'Halo {user}! Selesaikan **3 misi harian** untuk meraih koin, XP, dan pertahankan Daily Streak kamu!\n\n🔥 **Daily Streak Saat Ini:** `{streak} Hari Beruntun`',
      color: '#5865F2',
      thumbnail: '{userAvatar}',
      footer: '{server} • Misi Harian Server',
    },
    allowedMentions: { parse: ['users'] },
  },

  // ==========================================
  // 6. GIVEAWAYS CATEGORY
  // ==========================================
  GIVEAWAY_START: {
    key: 'GIVEAWAY_START',
    category: 'GIVEAWAYS',
    name: 'Pengumuman Giveaway Baru',
    description: 'Embed pengumuman giveaway yang sedang berlangsung.',
    content: '🎉 **GIVEAWAY RESMI DIMULAI!** 🎉',
    embed: {
      title: '🎁 {prize}',
      description: 'Klik tombol di bawah ini untuk berpartisipasi dalam giveaway!',
      color: '#5865F2',
      fields: [
        { name: '🏆 Kuota Pemenang', value: '{winnersCount} Pemenang', inline: true },
        { name: '⏰ Berakhir Pada', value: '{endsAt}', inline: true },
      ],
      footer: '{server} Giveaways',
    },
    allowedMentions: { parse: [] },
  },

  GIVEAWAY_WINNER: {
    key: 'GIVEAWAY_WINNER',
    category: 'GIVEAWAYS',
    name: 'Pengumuman Pemenang Giveaway',
    description: 'Embed pengumuman pemenang saat giveaway berakhir.',
    content: '🎉 Selamat kepada para pemenang giveaway!',
    embed: {
      title: '🏆 PEMENANG GIVEAWAY: {prize}',
      description: 'Selamat kepada para pemenang yang beruntung!\n\n**Pemenang:** {winner}',
      color: '#57F287',
      fields: [
        { name: 'Hadiah', value: '{prize}', inline: true },
      ],
      footer: 'Hubungi penyelenggara untuk klaim hadiah Anda.',
    },
    allowedMentions: { parse: ['users'] },
  },

  GIVEAWAY_REROLL: {
    key: 'GIVEAWAY_REROLL',
    category: 'GIVEAWAYS',
    name: 'Pengumuman Pemenang Reroll',
    description: 'Embed pengumuman saat pemenang giveaway diundi ulang.',
    content: '🎉 Pemenang giveaway telah diundi ulang!',
    embed: {
      title: '🔄 PENGUNDIAN ULANG (REROLL): {prize}',
      description: 'Selamat kepada pemenang baru terpilih:\n\n**Pemenang Baru:** {winner}',
      color: '#5865F2',
      fields: [
        { name: 'Hadiah', value: '{prize}', inline: true },
      ],
      footer: 'Hubungi penyelenggara untuk klaim hadiah Anda.',
    },
    allowedMentions: { parse: ['users'] },
  },

  EVENT_ANNOUNCEMENT: {
    key: 'EVENT_ANNOUNCEMENT',
    category: 'GIVEAWAYS',
    name: 'Pengumuman Event Server',
    description: 'Embed pengumuman agenda kegiatan/acara komunitas dengan status RSVP.',
    content: '📅 **EVENT SERVER TERBARU!**',
    embed: {
      title: '🎪 {eventName}',
      description: '{eventDescription}',
      color: '#06B6D4',
      fields: [
        { name: '⏰ Waktu Pelaksanaan', value: '{eventTime}', inline: true },
        { name: '👥 Peserta Hadir (RSVP)', value: '{rsvpCount} Anggota', inline: true },
      ],
      footer: '{server} Events • Klik tombol RSVP di bawah untuk bergabung',
    },
    allowedMentions: { parse: [] },
  },

  EVENT_REMINDER: {
    key: 'EVENT_REMINDER',
    category: 'GIVEAWAYS',
    name: 'Pengingat Event Terjadwal',
    description: 'Notifikasi pengingat acara server beberapa menit sebelum acara dimulai.',
    content: '⏰ Pengingat: Acara **{eventName}** akan segera dimulai!',
    embed: {
      title: '🔔 PENGINGAT ACARA: {eventName}',
      description: 'Acara akan segera dimulai dalam waktu **{eventReminderMinutes} menit**!\nSegera bergabung ke saluran acara.',
      color: '#F59E0B',
      fields: [
        { name: 'Waktu Mulai', value: '{eventTime}', inline: true },
      ],
      footer: '{server} Event Reminder',
    },
    allowedMentions: { parse: [] },
  },

  // ==========================================
  // 7. GENERAL CATEGORY
  // ==========================================
  GENERAL_SUCCESS: {
    key: 'GENERAL_SUCCESS',
    category: 'GENERAL',
    name: 'Respon Sukses Umum',
    description: 'Template embed pesan sukses serbaguna.',
    content: '',
    embed: {
      title: '✅ Berhasil',
      description: '{reason}',
      color: '#57F287',
      footer: '{server}',
    },
    allowedMentions: { parse: [] },
  },

  GENERAL_ERROR: {
    key: 'GENERAL_ERROR',
    category: 'GENERAL',
    name: 'Respon Error Umum',
    description: 'Template embed notifikasi kesalahan atau peringatan penolakan.',
    content: '',
    embed: {
      title: '❌ Terjadi Kesalahan',
      description: '{reason}',
      color: '#ED4245',
      footer: '{server}',
    },
    allowedMentions: { parse: [] },
  },

  // ==========================================
  // 8. INTEGRATIONS CATEGORY
  // ==========================================
  WEBHOOK_GITHUB_EVENT: {
    key: 'WEBHOOK_GITHUB_EVENT',
    category: 'INTEGRATIONS',
    name: 'Notifikasi Webhook GitHub',
    description: 'Format siaran notifikasi push commit, pull request, dan issue dari GitHub.',
    content: '',
    embed: {
      title: '🐙 GitHub: {repoName} ({event})',
      description: '{commitAuthor} melakukan perubahan pada cabang `{branch}`:\n> {commitMsg}',
      color: '#2B3137',
      fields: [
        { name: 'Repository', value: '`{repoName}`', inline: true },
        { name: 'Branch', value: '`{branch}`', inline: true },
      ],
      footer: 'Silhouette Integrations Hub • GitHub',
    },
    allowedMentions: { parse: [] },
  },

  WEBHOOK_GITLAB_EVENT: {
    key: 'WEBHOOK_GITLAB_EVENT',
    category: 'INTEGRATIONS',
    name: 'Notifikasi Webhook GitLab',
    description: 'Format notifikasi pipeline dan push dari repositori GitLab.',
    content: '',
    embed: {
      title: '🦊 GitLab: {repoName} ({event})',
      description: '{commitAuthor} mendorong commit ke `{branch}`:\n> {commitMsg}',
      color: '#FC6D26',
      fields: [
        { name: 'Repository', value: '`{repoName}`', inline: true },
        { name: 'Branch', value: '`{branch}`', inline: true },
      ],
      footer: 'Silhouette Integrations Hub • GitLab',
    },
    allowedMentions: { parse: [] },
  },

  WEBHOOK_STRIPE_PAYMENT: {
    key: 'WEBHOOK_STRIPE_PAYMENT',
    category: 'INTEGRATIONS',
    name: 'Notifikasi Pembayaran Stripe',
    description: 'Format notifikasi pembayaran atau donasi sukses melalui gateway Stripe.',
    content: '',
    embed: {
      title: '💳 Pembayaran Berhasil: {customerName}',
      description: 'Transaksi sebesar **{paymentAmount} {paymentCurrency}** telah berhasil diproses.',
      color: '#635BFF',
      fields: [
        { name: 'Pelanggan', value: '{customerName}', inline: true },
        { name: 'Jumlah', value: '{paymentAmount} {paymentCurrency}', inline: true },
      ],
      footer: 'Silhouette Integrations Hub • Stripe Payments',
    },
    allowedMentions: { parse: [] },
  },

  WEBHOOK_CUSTOM_DISPATCH: {
    key: 'WEBHOOK_CUSTOM_DISPATCH',
    category: 'INTEGRATIONS',
    name: 'Notifikasi Webhook Serbaguna (Custom)',
    description: 'Format embed serbaguna untuk pengiriman atau penerimaan webhook HTTP generik.',
    content: '',
    embed: {
      title: '🌐 Webhook Dispatch: {service}',
      description: '{details}',
      color: '#5865F2',
      fields: [
        { name: 'Layanan', value: '{service}', inline: true },
        { name: 'Waktu Pengiriman', value: '{timestamp}', inline: true },
      ],
      footer: 'Silhouette Integrations Hub',
    },
    allowedMentions: { parse: [] },
  },

  // ==========================================
  // 9. VOICE & TEMPORARY ROOMS CATEGORY
  // ==========================================
  VOICE_ROOM_CREATED: {
    key: 'VOICE_ROOM_CREATED',
    category: 'VOICE',
    name: 'Banner Pembuatan Voice Room',
    description: 'Pesan publik di text chat voice channel sementara saat room baru dibuat.',
    content: '🎙️ Voice room pribadi telah dibuat untuk {user}!',
    embed: {
      title: '🎙️ Voice Room Pribadi: {voiceChannel}',
      description: 'Selamat datang di voice chat pribadi Anda, {user}!\n\n🔒 **Keamanan & Privasi:**\nPanel pengaturan room ini **bersifat rahasia** dan hanya dapat diakses serta dilihat oleh pemilik room.\n\n• Panel kontrol lengkap telah dikirimkan ke **DM** {user}.\n• Atau klik tombol **"Buka Panel Kontrol"** di bawah ini untuk membukanya secara pribadi *(hanya Anda yang dapat melihatnya)*.\n\n*👥 Member Aktif:* `{voiceMembersCount} orang` • *💡 Room otomatis terhapus saat kosong.*',
      color: '#5865F2',
      footer: 'Sistem Voice Chat Pribadi • {server}',
    },
    allowedMentions: { parse: ['users'] },
  },

  VOICE_ROOM_CONTROL_PANEL: {
    key: 'VOICE_ROOM_CONTROL_PANEL',
    category: 'VOICE',
    name: 'Panel Kontrol Voice Chat Pribadi',
    description: 'Panel kontrol privat pemilik voice room (dikirim ke DM atau ephemeral).',
    content: '',
    embed: {
      title: '🎙️ Panel Pengaturan Voice Chat: {voiceChannel}',
      description: 'Selamat datang di voice chat pribadi Anda, {user}!\nGunakan tombol interaktif di bawah ini untuk mengontrol privasi, kuota member, dan status room Anda.\n\n**📊 Status Room Terkini:**\n• 👑 **Pemilik:** {user}\n• 🔊 **Nama Channel:** `{voiceChannel}`\n• 👥 **Kapasitas:** `{voiceLimit}` *(Aktif: {voiceMembersCount})*\n• ⚡ **Kualitas Bitrate:** `{voiceBitrate} kbps`\n\n*💡 Panel ini hanya dapat dioperasikan oleh Anda sebagai pemilik room.*',
      color: '#5865F2',
      footer: 'Sistem Voice Chat Otomatis • Kendali Penuh Pemilik',
    },
    allowedMentions: { parse: [] },
  },

  VOICE_ROOM_CLAIMED: {
    key: 'VOICE_ROOM_CLAIMED',
    category: 'VOICE',
    name: 'Pemberitahuan Klaim Kepemilikan Voice Room',
    description: 'Pengumuman saat kepemilikan room diambil alih oleh anggota lain.',
    content: '👑 Kepemilikan room telah berpindah ke {newOwner}!',
    embed: {
      title: '👑 Kepemilikan Room Berhasil Diklaim',
      description: '{newOwner} telah resmi mengambil alih kepemilikan voice room ini karena pemilik sebelumnya ({oldOwner}) telah keluar.\n\nPanel kontrol rahasia kini tersedia untuk {newOwner}.',
      color: '#57F287',
      footer: 'Voice Chat Manager • {server}',
    },
    allowedMentions: { parse: ['users'] },
  },

  VOICE_ROOM_LOCKED: {
    key: 'VOICE_ROOM_LOCKED',
    category: 'VOICE',
    name: 'Pemberitahuan Voice Room Dikunci',
    description: 'Pesan status saat voice room dikunci dari publik.',
    content: '🔒 Voice room telah dikunci oleh {user}.',
    embed: {
      title: '🔒 Room Dikunci (Privat)',
      description: 'Akses masuk ke room `{voiceChannel}` kini dibatasi. Hanya anggota yang diizinkan yang dapat bergabung.',
      color: '#ED4245',
      footer: '{server} Voice Security',
    },
    allowedMentions: { parse: [] },
  },

  VOICE_ROOM_UNLOCKED: {
    key: 'VOICE_ROOM_UNLOCKED',
    category: 'VOICE',
    name: 'Pemberitahuan Voice Room Dibuka',
    description: 'Pesan status saat voice room dibuka kembali untuk publik.',
    content: '🔓 Voice room telah dibuka untuk umum.',
    embed: {
      title: '🔓 Room Terbuka (Publik)',
      description: 'Akses masuk ke room `{voiceChannel}` telah dibuka kembali. Seluruh anggota dapat bergabung.',
      color: '#57F287',
      footer: '{server} Voice Security',
    },
    allowedMentions: { parse: [] },
  },

  // ==========================================
  // 10. AUTOMATION CATEGORY
  // ==========================================
  AUTOMATION_ACTION_ANNOUNCE: {
    key: 'AUTOMATION_ACTION_ANNOUNCE',
    category: 'AUTOMATION',
    name: 'Pengumuman Eksekusi Otomasi',
    description: 'Pesan yang dikirimkan oleh aturan otomasi ke saluran obrolan server.',
    content: '{content}',
    embed: {
      title: '⚡ Automasi Server: {ruleName}',
      description: '{summary}',
      color: '#5865F2',
      footer: 'Automated by Silhouette Engine • {server}',
    },
    allowedMentions: { parse: [] },
  },

  AUTOMATION_AUDIT_LOG: {
    key: 'AUTOMATION_AUDIT_LOG',
    category: 'AUTOMATION',
    name: 'Audit Log Eksekusi Otomasi',
    description: 'Embed catatan log audit yang dikirim ke saluran log saat aturan otomasi dijalankan.',
    content: '',
    embed: {
      title: '📋 Audit Log: Otomasi {ruleName}',
      description: 'Aturan otomasi **{ruleName}** telah dijalankan oleh pemicu `{triggerEvent}`.',
      color: '#3B82F6',
      fields: [
        { name: 'Pemicu', value: '`{triggerEvent}`', inline: true },
        { name: 'Aktor', value: '{user}', inline: true },
        { name: 'Aksi Dijalankan', value: '{actionCount} langkah', inline: true },
      ],
      footer: 'Silhouette Automation Audit • {server}',
    },
    allowedMentions: { parse: [] },
  },
};

/**
 * Mendapatkan daftar semua kategori template
 */
function getAllCategories() {
  const categories = new Set();
  Object.values(DEFAULT_TEMPLATES).forEach((t) => categories.add(t.category));
  return Array.from(categories);
}

/**
 * Mendapatkan semua template dalam suatu kategori
 * @param {string} category
 */
function getTemplatesByCategory(category) {
  const cat = String(category).toUpperCase();
  return Object.values(DEFAULT_TEMPLATES).filter((t) => t.category === cat);
}

module.exports = {
  DEFAULT_TEMPLATES,
  getAllCategories,
  getTemplatesByCategory,
};
