const {
  EmbedBuilder,
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ChannelSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const config = require('../config.json');
const { resolveDirectMediaUrl } = require('./mediaResolver.js');

// Penyimpanan draft embed aktif per user & guild
const embedDrafts = new Map();

// Bersihkan draft lama (> 3 jam) secara berkala
setInterval(() => {
  const now = Date.now();
  for (const [key, draft] of embedDrafts.entries()) {
    if (now - draft.updatedAt > 3 * 60 * 60 * 1000) {
      embedDrafts.delete(key);
    }
  }
}, 10 * 60 * 1000).unref();

// Kamus Warna Populer & Presets
const COLOR_PRESETS = {
  blurple: '#5865F2',
  indigo: '#4752C4',
  emerald: '#57F287',
  green: '#57F287',
  hijau: '#57F287',
  crimson: '#ED4245',
  red: '#ED4245',
  merah: '#ED4245',
  gold: '#FEE75C',
  yellow: '#FEE75C',
  kuning: '#FEE75C',
  cyan: '#00B0F4',
  sky: '#00B0F4',
  blue: '#00B0F4',
  biru: '#00B0F4',
  teal: '#1ABC9C',
  fuchsia: '#EB459E',
  pink: '#EB459E',
  rose: '#E91E63',
  purple: '#9B59B6',
  violet: '#8B5CF6',
  ungu: '#9B59B6',
  orange: '#E67E22',
  oranye: '#E67E22',
  coral: '#FF6B6B',
  dark: '#2B2D31',
  hitam: '#2B2D31',
  black: '#000000',
  white: '#FFFFFF',
  putih: '#FFFFFF',
};

function resolveColor(input) {
  if (!input) return config.colors.primary || '#5865F2';
  if (typeof input === 'number') {
    return `#${input.toString(16).padStart(6, '0')}`.toUpperCase();
  }
  const clean = String(input).toLowerCase().trim();
  if (COLOR_PRESETS[clean]) return COLOR_PRESETS[clean];

  let hex = clean.startsWith('#') ? clean : `#${clean}`;
  if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    return hex.toUpperCase();
  }
  return config.colors.primary || '#5865F2';
}

function hexToInt(hex) {
  const clean = resolveColor(hex).replace('#', '');
  return parseInt(clean, 16);
}

/**
 * 13 Template Presets Mutakhir yang Siap Pakai
 */
const TEMPLATES = {
  template_announcement: {
    label: 'Pengumuman Resmi Server',
    emoji: '📢',
    desc: 'Pengumuman penting dengan format terstruktur rapi',
    data: {
      title: '📢 PENGUMUMAN PENTING SERVER',
      titleUrl: null,
      description:
        'Halo semuanya! Kami memiliki beberapa informasi penting yang ingin disampaikan kepada seluruh anggota komunitas.\n\n' +
        'Silakan perhatikan rincian pembaruan di bawah ini agar tetap mendapatkan kabar terkini!',
      color: '#5865F2',
      authorName: 'Manajemen Server',
      authorIcon: null,
      authorUrl: null,
      thumbnail: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400',
      image: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=1000',
      footerText: 'Tim Manajemen Server • Harap selalu mematuhi peraturan',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: '📌 Poin Utama', value: 'Pembaruan tata tertib dan aktivitas komunitas server.', inline: true },
        { name: '⏰ Jadwal Efektif', value: 'Mulai berlaku sejak pengumuman ini diterbitkan.', inline: true },
      ],
      content: '',
      buttons: [],
    },
  },
  template_rules: {
    label: 'Peraturan & Tata Tertib (Rules)',
    emoji: '📜',
    desc: 'Format aturan server yang tegas, jelas, dan profesional',
    data: {
      title: '📜 PERATURAN & TATA TERTIB SERVER',
      titleUrl: null,
      description:
        'Selamat datang di server kami! Demi kenyamanan dan keamanan seluruh anggota, mohon patuhi panduan berikut:\n\n' +
        'Pelanggaran terhadap tata tertib dapat berujung pada peringatan (*warn*), pembungkaman (*timeout*), atau sanksi lebih berat.',
      color: '#ED4245',
      authorName: 'Peraturan Komunitas Resmi',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Server Security Guard • Patuhi peraturan demi kenyamanan bersama',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: '1️⃣ Saling Menghormati & Beretika', value: 'Dilarang berkata kasar, toxic, atau melecehkan sesama anggota server.', inline: false },
        { name: '2️⃣ Bebas Spam & DM Promotion', value: 'Dilarang spam chat, promosi link tanpa izin, atau DM iklan massal.', inline: false },
        { name: '3️⃣ Tidak Ada Konten SARA & NSFW', value: 'Jaga topik obrolan tetap ramah, inklusif, dan bebas unsur ilegal.', inline: false },
      ],
      content: '',
      buttons: [],
    },
  },
  template_welcome: {
    label: 'Sambutan Member Baru (Welcome)',
    emoji: '🎉',
    desc: 'Sambutan hangat dan ramah untuk anggota baru',
    data: {
      title: '🎉 SELAMAT DATANG DI KOMUNITAS KAMI!',
      titleUrl: null,
      description:
        'Halo kawan baru! Kami sangat bahagia menyambut kehadiran Anda di server ini.\n\n' +
        'Di sini Anda bisa mengobrol santai, berbagi hobi, mendengarkan musik, dan berteman akrab bersama anggota lainnya!',
      color: '#57F287',
      authorName: 'Selamat Datang!',
      authorIcon: null,
      authorUrl: null,
      thumbnail: 'https://media.tenor.com/aNKgtdT5ymEAAAAC/cat-dance-cat.gif',
      image: 'https://media.tenor.com/aNKgtdT5ymEAAAAC/cat-dance-cat.gif',
      footerText: 'Komunitas Discord • Jangan ragu menyapa di chat umum!',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: '💬 Saluran Obrolan', value: 'Mampir ke saluran obrolan santai untuk mulai berkenalan.', inline: true },
        { name: '📜 Tata Tertib', value: 'Baca peraturan server agar aktivitas tetap kondusif.', inline: true },
      ],
      content: '',
      buttons: [],
    },
  },
  template_giveaway: {
    label: 'Giveaway & Event Spesial',
    emoji: '🎁',
    desc: 'Pengumuman event berhadiah atau giveaway seru',
    data: {
      title: '🎁 SPECIAL EVENT & GIVEAWAY!',
      titleUrl: null,
      description:
        'Kabar gembira untuk seluruh anggota setia server!\n\n' +
        'Kami sedang menggelar event / giveaway spesial sebagai bentuk apresiasi kepada kalian semua. Ikuti instruksi di bawah ini untuk berpartisipasi!',
      color: '#FEE75C',
      authorName: 'Official Event Team',
      authorIcon: null,
      authorUrl: null,
      thumbnail: 'https://images.unsplash.com/photo-1513151233558-d860c5398176?w=400',
      image: 'https://images.unsplash.com/photo-1513151233558-d860c5398176?w=1000',
      footerText: 'Event Team • Semoga beruntung!',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: '🏆 Hadiah Utama', value: 'Discord Nitro / Role Eksklusif / Saldo E-Wallet', inline: true },
        { name: '📝 Cara Partisipasi', value: 'Klik tombol di bawah atau ikuti syarat yang ditentukan.', inline: true },
      ],
      content: '',
      buttons: [],
    },
  },
  template_changelog: {
    label: 'Catatan Pembaruan (Changelog)',
    emoji: '🚀',
    desc: 'Laporan perbaikan, pembaruan fitur, dan log sistem',
    data: {
      title: '🚀 PEMBARUAN & LOG SISTEM TERBARU',
      titleUrl: null,
      description: 'Berikut adalah ringkasan peningkatan, fitur anyar, dan optimalisasi yang baru saja dirilis:',
      color: '#00B0F4',
      authorName: 'System Update',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Development Team • Pembaruan Versi Terbaru',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: '✨ Fitur Baru', value: '• Integrasi modul pelaporan pengaduan mutakhir.\n• Panel Live Embed Builder Studio 2.0.', inline: false },
        { name: '🔧 Perbaikan & Optimasi', value: '• Peningkatan kestabilan performa dan penanganan interaksi instan.', inline: false },
      ],
      content: '',
      buttons: [],
    },
  },
  template_booster: {
    label: 'Keuntungan Server Booster',
    emoji: '💎',
    desc: 'Daftar hadiah dan keuntungan bagi server booster',
    data: {
      title: '💎 KEUNTUNGAN & HADIAH SERVER BOOSTER',
      titleUrl: null,
      description:
        'Terima kasih sebesar-besarnya kepada para anggota yang telah membantu server ini berkembang dengan memberikan Boost!\n\n' +
        'Sebagai bentuk terima kasih, setiap Server Booster mendapatkan berbagai keuntungan eksklusif berikut:',
      color: '#EB459E',
      authorName: 'Server Booster Rewards',
      authorIcon: null,
      authorUrl: null,
      thumbnail: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=400',
      image: null,
      footerText: 'Boost server kami dan nikmati semua fasilitas premium!',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: '👑 Role Booster Eksklusif', value: 'Posisi role tinggi dengan warna nama khusus dan lencana badge.', inline: true },
        { name: '🎨 Custom Role Pribadi', value: 'Bisa meminta role pribadi dengan nama & warna sesuai keinginan.', inline: true },
        { name: '💬 Akses VIP Lounge', value: 'Saluran obrolan & voice khusus member booster dan staf.', inline: true },
        { name: '🖼️ Izin Kirim Media & File Besar', value: 'Kapasitas unggah file lebih besar dan prioritas suara audio 128kbps.', inline: false },
      ],
      content: '',
      buttons: [],
    },
  },
  template_verify: {
    label: 'Panduan Verifikasi & Keamanan',
    emoji: '🛡️',
    desc: 'Instruksi bagi member baru untuk mendapatkan role terverifikasi',
    data: {
      title: '🛡️ PUSAT VERIFIKASI ANGGOTA SERVER',
      titleUrl: null,
      description:
        'Selamat datang! Untuk mencegah akun bot otomatis dan menjaga keamanan komunitas, seluruh anggota diwajibkan menyelesaikan verifikasi identitas.\n\n' +
        'Ikuti langkah-langkah mudah di bawah ini untuk membuka akses ke seluruh saluran server:',
      color: '#5865F2',
      authorName: 'Sistem Keamanan Server',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Silhouette Security Guard • Akses aman dan terpercaya',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: '1️⃣ Klik Tombol Verifikasi', value: 'Tekan tombol verifikasi yang tersedia di saluran ini.', inline: true },
        { name: '2️⃣ Masukkan Kode / Jawaban', value: 'Selesaikan verifikasi captcha atau konfirmasi yang muncul.', inline: true },
        { name: '3️⃣ Buka Saluran Obrolan', value: 'Setelah berhasil, role member akan otomatis diberikan seketika!', inline: false },
      ],
      content: '',
      buttons: [],
    },
  },
  template_partner: {
    label: 'Pengajuan Kerjasama & Partner',
    emoji: '🤝',
    desc: 'Informasi dan syarat partnership antar komunitas Discord',
    data: {
      title: '🤝 INFORMASI KERJASAMA & PARTNERSHIP',
      titleUrl: null,
      description:
        'Komunitas kami selalu terbuka untuk menjalin kemitraan dan kolaborasi sehat dengan server Discord lain!\n\n' +
        'Silakan pelajari kriteria dan persyaratan kerjasama di bawah ini sebelum menghubungi tim kami:',
      color: '#9B59B6',
      authorName: 'Divisi Hubungan Komunitas',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Partnership Team • Tumbuh dan berkembang bersama',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: '📋 Kriteria Server', value: '• Minimal 100+ anggota aktif\n• Server mematuhi ToS Discord\n• Tidak mengandung konten berbahaya/SARA', inline: true },
        { name: '🎁 Keuntungan Kerjasama', value: '• Promosi silang di saluran partner\n• Peran perwakilan partner\n• Kolaborasi event bersama', inline: true },
      ],
      content: '',
      buttons: [],
    },
  },
  template_store: {
    label: 'Donasi & Dukungan Komunitas',
    emoji: '💳',
    desc: 'Informasi dukungan dana, donasi, atau item komunitas',
    data: {
      title: '☕ DUKUNGAN & DONASI SERVER',
      titleUrl: null,
      description:
        'Server ini dikelola secara sukarela untuk menyediakan tempat berkumpul yang asyik bagi semua orang.\n\n' +
        'Jika Anda ingin mendukung operasional bot, sewa VPS server, atau pendanaan event, Anda dapat berdonasi melalui tautan resmi di bawah:',
      color: '#F59E0B',
      authorName: 'Dukungan Komunitas',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Terima kasih sebesar-besarnya atas setiap dukungan Anda! ❤️',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: '💳 Platform Donasi', value: 'Saweria / Trakteer / QRIS / Bank Transfer', inline: true },
        { name: '🎁 Hadiah Donatur', value: 'Role Donatur Spesial + Badge Profil + Akses VIP', inline: true },
      ],
      content: '',
      buttons: [],
    },
  },
  template_faq: {
    label: 'Tanya Jawab Komunitas (FAQ)',
    emoji: '❓',
    desc: 'Pertanyaan yang sering diajukan seputar server dan bot',
    data: {
      title: '❓ FREQUENTLY ASKED QUESTIONS (FAQ)',
      titleUrl: null,
      description: 'Punya pertanyaan seputar cara kerja server atau bot? Temukan jawabannya di sini:',
      color: '#10B981',
      authorName: 'Pusat Bantuan & Tanya Jawab',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Masih punya pertanyaan? Buat tiket di saluran bantuan!',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: 'Q: Bagaimana cara mendapatkan role khusus?', value: 'A: Kunjungi saluran reaction roles atau aktif mengobrol di obrolan umum.', inline: false },
        { name: 'Q: Siapa yang harus dihubungi jika ada kendala?', value: 'A: Gunakan perintah `/report` atau buka tiket di pusat bantuan.', inline: false },
        { name: 'Q: Bagaimana cara memutar lagu di voice?', value: 'A: Masuk ke room voice dan gunakan perintah `/play <judul lagu>`.', inline: false },
      ],
      content: '',
      buttons: [],
    },
  },
  template_maintenance: {
    label: 'Pemberitahuan Pemeliharaan (Maintenance)',
    emoji: '🚨',
    desc: 'Pemberitahuan jadwal perbaikan atau downtime server',
    data: {
      title: '⚠️ PEMBERITAHUAN JADWAL PEMELIHARAAN SISTEM',
      titleUrl: null,
      description:
        'Mohon perhatian seluruh anggota komunitas. Akan dilakukan pemeliharaan sistem rutin (*Scheduled Maintenance*) pada server & bot kami.',
      color: '#F97316',
      authorName: 'Tim Operasional Teknis',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Mohon maaf atas ketidaknyamanan yang ditimbulkan.',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: '⏰ Jadwal Pemeliharaan', value: 'Hari ini pukul 23:00 - 01:00 WIB (Estimasi: 2 Jam)', inline: true },
        { name: '🔧 Dampak Layanan', value: 'Bot akan offline sementara dan fitur voice otomatis dinonaktifkan.', inline: true },
      ],
      content: '',
      buttons: [],
    },
  },
  template_event: {
    label: 'Jadwal Acara & Stage Voice',
    emoji: '🎙️',
    desc: 'Jadwal podcast, nobar, atau acara komunitas mingguan',
    data: {
      title: '🎙️ JADWAL ACARA & PODCAST KOMUNITAS',
      titleUrl: null,
      description:
        'Jangan lewatkan acara seru bersama akhir pekan ini! Kami akan berbincang santai, bermain kuis berhadiah, dan bernyanyi bersama di Stage Room.\n\n' +
        'Pasang pengingat Anda sekarang dan ajak teman-teman kalian!',
      color: '#8B5CF6',
      authorName: 'Community Events',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Sampai jumpa di room suara! 🎧',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: '📅 Tanggal & Hari', value: 'Sabtu Malam Minggu', inline: true },
        { name: '⏰ Waktu Acara', value: 'Mulai Pukul 20:00 WIB', inline: true },
        { name: '📍 Lokasi Room', value: 'Saluran Stage / Main Lounge', inline: true },
      ],
      content: '',
      buttons: [],
    },
  },
  template_blank: {
    label: 'Embed Bersih (Blank Canvas)',
    emoji: '📄',
    desc: 'Mulai dari kanvas kosong dan bangun sesuka Anda',
    data: {
      title: 'Judul Embed Baru',
      titleUrl: null,
      description: 'Ini adalah preview embed Anda. Gunakan tombol dan menu di bawah untuk menyesuaikan judul, deskripsi, warna, foto/GIF, kolom informasi (field), serta tombol tautan!',
      color: '#5865F2',
      authorName: '',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: '',
      footerIcon: null,
      timestamp: true,
      fields: [],
      content: '',
      buttons: [],
    },
  },
};

/**
 * Mengambil atau membuat draf embed untuk pengguna tertentu di guild
 */
function getOrCreateDraft(guildId, userId) {
  const key = `${guildId}_${userId}`;
  let draft = embedDrafts.get(key);

  if (!draft) {
    draft = {
      guildId,
      userId,
      targetChannelId: null,
      editMessageId: null,
      editChannelId: null,
      content: '',
      title: 'Judul Embed Baru',
      titleUrl: null,
      description:
        'Ini adalah preview live dari embed yang sedang Anda rancang.\n\n' +
        '✨ **Pusat Kontrol Visual:**\n' +
        '• Klik **📝 Teks & Judul** untuk mengatur teks judul, markdown deskripsi, dan pesan luar.\n' +
        '• Klik **🎨 Warna** untuk mengatur warna tepi embed (hex atau preset).\n' +
        '• Klik **🖼️ Banner** & **📷 Thumbnail** untuk memasang foto atau animasi Tenor GIF.\n' +
        '• Klik **🔘 Tombol Link** untuk menyematkan tombol website/partner di bawah embed.\n' +
        '• Klik **➕ Tambah Field** & **📋 Kelola Field** untuk kolom data terstruktur.\n' +
        '• Pilih **📋 Template** untuk langsung menerapkan desain profesional siap pakai.\n' +
        '• Klik **🚀 Kirim Sekarang** (atau Simpan) setelah selesai merancang!',
      color: '#5865F2',
      authorName: '',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: '',
      footerIcon: null,
      timestamp: true,
      fields: [],
      buttons: [], // [{ label: 'Website', url: 'https://...', emoji: '🌐' }]
      updatedAt: Date.now(),
    };
    embedDrafts.set(key, draft);
  }

  return draft;
}

function saveDraft(draft) {
  draft.updatedAt = Date.now();
  embedDrafts.set(`${draft.guildId}_${draft.userId}`, draft);
  return draft;
}

function deleteDraft(guildId, userId) {
  embedDrafts.delete(`${guildId}_${userId}`);
}

/**
 * Memuat pesan Discord yang sudah ada ke dalam draft untuk diedit (Edit Mode)
 */
function loadMessageIntoDraft(message, draft) {
  draft.editMessageId = message.id;
  draft.editChannelId = message.channelId;
  draft.targetChannelId = message.channelId;
  draft.content = message.content || '';

  const firstEmbed = message.embeds[0];
  if (firstEmbed) {
    draft.title = firstEmbed.title || '';
    draft.titleUrl = firstEmbed.url || null;
    draft.description = firstEmbed.description || '';
    draft.color = firstEmbed.color ? `#${firstEmbed.color.toString(16).padStart(6, '0')}` : '#5865F2';
    draft.authorName = firstEmbed.author?.name || '';
    draft.authorIcon = firstEmbed.author?.iconURL || null;
    draft.authorUrl = firstEmbed.author?.url || null;
    draft.thumbnail = firstEmbed.thumbnail?.url || null;
    draft.image = firstEmbed.image?.url || null;
    draft.footerText = firstEmbed.footer?.text || '';
    draft.footerIcon = firstEmbed.footer?.iconURL || null;
    draft.timestamp = Boolean(firstEmbed.timestamp);

    draft.fields = (firstEmbed.fields || []).map((f) => ({
      name: f.name,
      value: f.value,
      inline: Boolean(f.inline),
    }));
  }

  // Muat link buttons dari components jika ada
  draft.buttons = [];
  if (message.components && message.components.length > 0) {
    for (const row of message.components) {
      if (row.components) {
        for (const comp of row.components) {
          if (comp.url && draft.buttons.length < 5) {
            draft.buttons.push({
              label: comp.label || 'Tautan',
              url: comp.url,
              emoji: comp.emoji?.name || null,
            });
          }
        }
      }
    }
  }

  draft.notice = `Pesan terkirim ID \`${message.id}\` berhasil dimuat ke dalam studio untuk pengeditan live!`;
  saveDraft(draft);
  return draft;
}

/**
 * Membangun objek EmbedBuilder Discord
 */
function buildDiscordEmbed(draft) {
  const embed = new EmbedBuilder();
  embed.setColor(resolveColor(draft.color));

  if (draft.title) {
    embed.setTitle(draft.title.slice(0, 256));
    if (draft.titleUrl && draft.titleUrl.startsWith('http')) {
      embed.setURL(draft.titleUrl);
    }
  }

  if (draft.description) {
    embed.setDescription(draft.description.slice(0, 4000));
  }

  if (draft.authorName) {
    embed.setAuthor({
      name: draft.authorName.slice(0, 256),
      iconURL: draft.authorIcon && draft.authorIcon.startsWith('http') ? draft.authorIcon : undefined,
      url: draft.authorUrl && draft.authorUrl.startsWith('http') ? draft.authorUrl : undefined,
    });
  }

  if (draft.thumbnail && draft.thumbnail.startsWith('http')) {
    embed.setThumbnail(draft.thumbnail);
  }

  if (draft.image && draft.image.startsWith('http')) {
    embed.setImage(draft.image);
  }

  if (draft.footerText) {
    embed.setFooter({
      text: draft.footerText.slice(0, 2048),
      iconURL: draft.footerIcon && draft.footerIcon.startsWith('http') ? draft.footerIcon : undefined,
    });
  }

  if (draft.timestamp) {
    embed.setTimestamp();
  }

  if (draft.fields && draft.fields.length > 0) {
    draft.fields.slice(0, 25).forEach((f) => {
      if (f.name && f.value) {
        embed.addFields({
          name: f.name.slice(0, 256),
          value: f.value.slice(0, 1024),
          inline: Boolean(f.inline),
        });
      }
    });
  }

  return embed;
}

/**
 * Membangun ActionRow Link Buttons jika ada
 */
function buildLinkButtonsRow(draft) {
  if (!draft.buttons || draft.buttons.length === 0) return null;

  const validButtons = draft.buttons.slice(0, 5).filter((b) => b.url && b.url.startsWith('http'));
  if (validButtons.length === 0) return null;

  const row = new ActionRowBuilder();
  for (const b of validButtons) {
    const btn = new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel((b.label || 'Tautan').slice(0, 80))
      .setURL(b.url);

    if (b.emoji) {
      btn.setEmoji(b.emoji);
    }
    row.addComponents(btn);
  }

  return row;
}

/**
 * Membangun Tampilan Studio Interaktif Lengkap (Live Preview + Tombol Kontrol)
 */
function buildStudioView(draft) {
  const previewEmbed = buildDiscordEmbed(draft);

  const targetChannelText = draft.targetChannelId ? `<#${draft.targetChannelId}>` : '*(Saluran saat ini)*';
  const isEditing = Boolean(draft.editMessageId);
  const editBanner = isEditing
    ? `✏️ **MODE EDIT PESAN TERPASANG:** Mengedit Pesan ID \`${draft.editMessageId}\` di <#${draft.editChannelId}>\n`
    : '';

  const bannerStatus = draft.image
    ? draft.image.includes('tenor.com')
      ? '`[Tenor GIF]`'
      : draft.image.includes('giphy.com')
      ? '`[Giphy GIF]`'
      : '`[Foto Aktif]`'
    : '`[Kosong]`';

  const thumbStatus = draft.thumbnail ? '`[Foto/GIF Aktif]`' : '`[Kosong]`';
  const btnCount = draft.buttons?.length || 0;
  const noticeText = draft.notice ? `> 💡 **Info:** ${draft.notice}\n` : '';
  draft.notice = null;

  const headerContent =
    `🛠️ **LIVE EMBED BUILDER STUDIO 2.0**\n` +
    editBanner +
    `Saluran Target: ${targetChannelText} | Warna: \`${resolveColor(draft.color)}\` | Kolom Field: \`${draft.fields?.length || 0}/25\`\n` +
    `🖼️ Banner: ${bannerStatus} | 📷 Thumb: ${thumbStatus} | 🔘 Tombol Link: \`${btnCount}/5\`\n` +
    noticeText +
    (draft.content ? `> **Pesan Luar:** ${draft.content}\n` : '') +
    `────────────────────────────────────────────────────`;

  // Row 1: Konten Utama (Teks, Warna, Banner, Thumb, Tombol Link)
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('embed_btn_text')
      .setLabel('Teks & Judul')
      .setEmoji('📝')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('embed_btn_color')
      .setLabel('Warna')
      .setEmoji('🎨')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_btn_image')
      .setLabel('Banner Foto/GIF')
      .setEmoji('🖼️')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_btn_thumb')
      .setLabel('Thumbnail')
      .setEmoji('📷')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_btn_buttons')
      .setLabel(`Tombol Link (${btnCount})`)
      .setEmoji('🔘')
      .setStyle(ButtonStyle.Secondary)
  );

  // Row 2: Detail & Struktur (Author, Footer, Tambah Field, Kelola Field, Simpan Preset)
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('embed_btn_author')
      .setLabel('Author')
      .setEmoji('👤')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_btn_footer')
      .setLabel('Footer & Jam')
      .setEmoji('👣')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_btn_addfield')
      .setLabel('Tambah Field')
      .setEmoji('➕')
      .setStyle(ButtonStyle.Success)
      .setDisabled((draft.fields?.length || 0) >= 25),
    new ButtonBuilder()
      .setCustomId('embed_btn_managefields')
      .setLabel(`Kelola Field (${draft.fields?.length || 0})`)
      .setEmoji('📋')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(!draft.fields || draft.fields.length === 0),
    new ButtonBuilder()
      .setCustomId('embed_btn_savepreset')
      .setLabel('Simpan Preset')
      .setEmoji('💾')
      .setStyle(ButtonStyle.Secondary)
  );

  // Row 3: Pilihan Template Siap Pakai
  const templateOptions = Object.entries(TEMPLATES).map(([key, t]) =>
    new StringSelectMenuOptionBuilder()
      .setValue(key)
      .setLabel(t.label)
      .setEmoji(t.emoji)
      .setDescription(t.desc.slice(0, 100))
  );

  const row3 = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('embed_select_template')
      .setPlaceholder('📋 Terapkan Template Siap Pakai (Announcement, Rules, Boost, dll)...')
      .addOptions(templateOptions)
  );

  // Row 4: Saluran Tujuan Pengiriman
  const row4 = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('embed_select_channel')
      .setPlaceholder('📢 Pilih Saluran Discord Tujuan Pengiriman Embed...')
      .setChannelTypes([ChannelType.GuildText, ChannelType.GuildAnnouncement])
  );

  // Row 5: Aksi Utama (Publikasikan / Simpan Perubahan, JSON Import/Export, Panduan, Reset, Tutup)
  const row5 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('embed_btn_publish')
      .setLabel(isEditing ? 'Simpan Perubahan' : 'Kirim Sekarang')
      .setEmoji(isEditing ? '💾' : '🚀')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('embed_btn_json')
      .setLabel('JSON Import/Export')
      .setEmoji('📥')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_btn_guide')
      .setLabel('Panduan')
      .setEmoji('📖')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('embed_btn_reset')
      .setLabel('Reset Kanvas')
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_btn_close')
      .setLabel('Tutup Studio')
      .setEmoji('❌')
      .setStyle(ButtonStyle.Danger)
  );

  return {
    content: headerContent,
    embeds: [previewEmbed],
    components: [row1, row2, row3, row4, row5],
  };
}

/**
 * Export Draft ke format Discohook / Discord API JSON
 */
function exportDraftToJson(draft) {
  const embedJson = {
    title: draft.title || undefined,
    url: draft.titleUrl || undefined,
    description: draft.description || undefined,
    color: hexToInt(draft.color),
  };

  if (draft.authorName) {
    embedJson.author = {
      name: draft.authorName,
      icon_url: draft.authorIcon || undefined,
      url: draft.authorUrl || undefined,
    };
  }

  if (draft.thumbnail) {
    embedJson.thumbnail = { url: draft.thumbnail };
  }

  if (draft.image) {
    embedJson.image = { url: draft.image };
  }

  if (draft.footerText) {
    embedJson.footer = {
      text: draft.footerText,
      icon_url: draft.footerIcon || undefined,
    };
  }

  if (draft.timestamp) {
    embedJson.timestamp = new Date().toISOString();
  }

  if (draft.fields && draft.fields.length > 0) {
    embedJson.fields = draft.fields.map((f) => ({
      name: f.name,
      value: f.value,
      inline: Boolean(f.inline),
    }));
  }

  const exportObject = {
    content: draft.content || undefined,
    embeds: [embedJson],
  };

  if (draft.buttons && draft.buttons.length > 0) {
    exportObject.buttons = draft.buttons;
  }

  return JSON.stringify(exportObject, null, 2);
}

/**
 * Import Discohook / Discord API JSON ke dalam Draft
 */
function importJsonIntoDraft(rawJson, draft) {
  let parsed;
  try {
    parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  } catch (err) {
    throw new Error('Format JSON tidak valid: ' + err.message);
  }

  draft.content = parsed.content || '';

  // Dukung format objek embed tunggal atau array embeds
  let targetEmbed = null;
  if (Array.isArray(parsed.embeds) && parsed.embeds.length > 0) {
    targetEmbed = parsed.embeds[0];
  } else if (parsed.title || parsed.description || parsed.fields) {
    targetEmbed = parsed;
  }

  if (targetEmbed) {
    draft.title = targetEmbed.title || '';
    draft.titleUrl = targetEmbed.url || null;
    draft.description = targetEmbed.description || '';
    draft.color = targetEmbed.color ? resolveColor(targetEmbed.color) : '#5865F2';

    draft.authorName = targetEmbed.author?.name || '';
    draft.authorIcon = targetEmbed.author?.icon_url || targetEmbed.author?.iconURL || null;
    draft.authorUrl = targetEmbed.author?.url || null;

    draft.thumbnail = targetEmbed.thumbnail?.url || null;
    draft.image = targetEmbed.image?.url || null;

    draft.footerText = targetEmbed.footer?.text || '';
    draft.footerIcon = targetEmbed.footer?.icon_url || targetEmbed.footer?.iconURL || null;
    draft.timestamp = Boolean(targetEmbed.timestamp);

    draft.fields = Array.isArray(targetEmbed.fields)
      ? targetEmbed.fields.slice(0, 25).map((f) => ({
          name: f.name || 'Kolom',
          value: f.value || '-',
          inline: Boolean(f.inline),
        }))
      : [];
  }

  if (Array.isArray(parsed.buttons)) {
    draft.buttons = parsed.buttons.slice(0, 5);
  }

  saveDraft(draft);
  return draft;
}

/**
 * Membangun Pesan Akhir Siap Kirim (Publish)
 */
async function buildFinalMessage(draft) {
  if (draft.image) {
    draft.image = await resolveDirectMediaUrl(draft.image);
  }
  if (draft.thumbnail) {
    draft.thumbnail = await resolveDirectMediaUrl(draft.thumbnail);
  }
  if (draft.authorIcon) {
    draft.authorIcon = await resolveDirectMediaUrl(draft.authorIcon);
  }
  if (draft.footerIcon) {
    draft.footerIcon = await resolveDirectMediaUrl(draft.footerIcon);
  }

  const embed = buildDiscordEmbed(draft);
  const files = [];

  if (draft.image && draft.image.startsWith('http')) {
    const ext = draft.image.includes('.png')
      ? 'png'
      : draft.image.includes('.jpg') || draft.image.includes('.jpeg')
      ? 'jpg'
      : 'gif';
    const fileName = `banner.${ext}`;
    files.push(new AttachmentBuilder(draft.image, { name: fileName }));
    embed.setImage(`attachment://${fileName}`);
  }

  if (draft.thumbnail && draft.thumbnail.startsWith('http')) {
    const ext = draft.thumbnail.includes('.png')
      ? 'png'
      : draft.thumbnail.includes('.jpg') || draft.thumbnail.includes('.jpeg')
      ? 'jpg'
      : 'gif';
    const fileName = `thumb.${ext}`;
    files.push(new AttachmentBuilder(draft.thumbnail, { name: fileName }));
    embed.setThumbnail(`attachment://${fileName}`);
  }

  const payload = { embeds: [embed] };
  if (files.length > 0) {
    payload.files = files;
  }
  if (draft.content && draft.content.trim()) {
    payload.content = draft.content.trim();
  }

  const buttonsRow = buildLinkButtonsRow(draft);
  if (buttonsRow) {
    payload.components = [buttonsRow];
  } else {
    payload.components = [];
  }

  return payload;
}

module.exports = {
  COLOR_PRESETS,
  TEMPLATES,
  resolveColor,
  hexToInt,
  resolveDirectMediaUrl,
  getOrCreateDraft,
  saveDraft,
  deleteDraft,
  loadMessageIntoDraft,
  buildDiscordEmbed,
  buildLinkButtonsRow,
  buildStudioView,
  exportDraftToJson,
  importJsonIntoDraft,
  buildFinalMessage,
};
