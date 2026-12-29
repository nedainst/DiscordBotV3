const {
  EmbedBuilder,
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
const { getGuildPresets } = require('./embedPresetManager.js');
const {
  isValidHttpUrl,
  sanitizeButtonEmoji,
  validateEmbedPayload,
} = require('./embedValidator.js');

const embedDrafts = new Map();
const MAX_HISTORY = 10;

// Bersihkan draft idle (> 3 jam) secara berkala
setInterval(() => {
  const now = Date.now();
  for (const [key, draft] of embedDrafts.entries()) {
    if (now - draft.updatedAt > 3 * 60 * 60 * 1000) {
      embedDrafts.delete(key);
    }
  }
}, 10 * 60 * 1000).unref();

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
  slate: '#475569',
  dark: '#2B2D31',
  hitam: '#2B2D31',
  black: '#111827',
  white: '#F8FAFC',
  putih: '#F8FAFC',
};

const QUICK_COLOR_PALETTE = [
  { value: '#2B2D31', label: 'Dark Minimal', desc: '#2B2D31 • Netral & bersih (menyatu dengan tema gelap)' },
  { value: '#5865F2', label: 'Discord Blurple', desc: '#5865F2 • Pengumuman & informasi utama' },
  { value: '#57F287', label: 'Emerald Green', desc: '#57F287 • Sukses, sambutan, & status aktif' },
  { value: '#ED4245', label: 'Crimson Red', desc: '#ED4245 • Peraturan, peringatan, & keamanan' },
  { value: '#FEE75C', label: 'Amber Gold', desc: '#FEE75C • Event, giveaway, & sorotan penting' },
  { value: '#00B0F4', label: 'Sky Cyan', desc: '#00B0F4 • Changelog, panduan, & pembaruan' },
  { value: '#8B5CF6', label: 'Electric Violet', desc: '#8B5CF6 • Acara komunitas & stage voice' },
  { value: '#EB459E', label: 'Booster Pink', desc: '#EB459E • Server booster & apresiasi' },
  { value: '#F97316', label: 'Warm Orange', desc: '#F97316 • Jadwal maintenance & pengingat' },
  { value: '#475569', label: 'Cool Slate', desc: '#475569 • Dokumentasi & FAQ formal' },
];

function resolveColor(input) {
  if (!input) return config.colors.primary || '#5865F2';
  if (typeof input === 'number') {
    return `#${input.toString(16).padStart(6, '0')}`.toUpperCase();
  }
  const clean = String(input).toLowerCase().trim();
  if (COLOR_PRESETS[clean]) return COLOR_PRESETS[clean];

  const hex = clean.startsWith('#') ? clean : `#${clean}`;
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
 * 10 Template Minimalis & Modern Siap Pakai (tanpa gambar eksternal rawan rusak)
 */
const TEMPLATES = {
  template_announcement: {
    label: 'Pengumuman Resmi',
    desc: 'Format pengumuman server yang rapi dan terstruktur',
    data: {
      title: 'Pengumuman Server',
      titleUrl: null,
      description:
        'Halo seluruh anggota komunitas. Berikut pembaruan penting yang perlu diketahui bersama.\n\n' +
        'Silakan baca detail singkat di bawah agar tidak ketinggalan informasi terbaru.',
      color: '#5865F2',
      authorName: 'Manajemen Server',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Tim Manajemen Server',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: 'Ringkasan', value: 'Pembaruan sistem, jadwal kegiatan, dan penyempurnaan saluran server.', inline: false },
        { name: 'Mulai Berlaku', value: 'Segera setelah pengumuman ini diterbitkan.', inline: true },
        { name: 'Kontak', value: 'Hubungi staf melalui saluran bantuan jika ada pertanyaan.', inline: true },
      ],
      content: '',
      buttons: [],
    },
  },
  template_rules: {
    label: 'Peraturan & Tata Tertib',
    desc: 'Panduan aturan komunitas yang tegas dan mudah dibaca',
    data: {
      title: 'Peraturan & Tata Tertib Server',
      titleUrl: null,
      description:
        'Demi menjaga lingkungan yang nyaman dan aman bagi seluruh anggota, mohon patuhi ketentuan berikut.\n' +
        'Pelanggaran dapat dikenai peringatan, timeout, hingga sanksi permanen.',
      color: '#ED4245',
      authorName: 'Panduan Komunitas',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Patuhi aturan demi kenyamanan bersama',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: '01. Etika & Saling Menghormati', value: 'Dilarang melakukan pelecehan, ujaran kebencian, provokasi, atau tindakan toxic.', inline: false },
        { name: '02. Bebas Spam & Promosi Ilegal', value: 'Dilarang spam pesan, mengirim tautan berbahaya, atau promosi via DM tanpa izin.', inline: false },
        { name: '03. Konten Aman & Sesuai Topik', value: 'Dilarang konten NSFW/SARA dan gunakan setiap saluran sesuai fungsinya.', inline: false },
      ],
      content: '',
      buttons: [],
    },
  },
  template_welcome: {
    label: 'Panduan Member Baru',
    desc: 'Sambutan bersih berisi arah saluran untuk anggota baru',
    data: {
      title: 'Selamat Datang di Komunitas',
      titleUrl: null,
      description:
        'Terima kasih telah bergabung. Luangkan waktu sebentar untuk mengenal struktur saluran utama di server ini.',
      color: '#57F287',
      authorName: 'Informasi Member Baru',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Selamat berinteraksi di server',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: 'Langkah Pertama', value: 'Baca aturan server dan ambil role pilihan Anda.', inline: true },
        { name: 'Mulai Mengobrol', value: 'Sapa anggota lain di saluran obrolan umum.', inline: true },
      ],
      content: '',
      buttons: [],
    },
  },
  template_changelog: {
    label: 'Catatan Pembaruan (Changelog)',
    desc: 'Laporan rilis fitur baru dan perbaikan teknis',
    data: {
      title: 'Catatan Pembaruan Sistem',
      titleUrl: null,
      description: 'Ringkasan pembaruan dan peningkatan stabilitas yang baru saja diterapkan:',
      color: '#00B0F4',
      authorName: 'System Update',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Versi Terbaru',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: 'Fitur Baru', value: '- Penambahan modul baru dan alur interaksi yang lebih ringkas.\n- Penyempurnaan tampilan panel kontrol.', inline: false },
        { name: 'Perbaikan', value: '- Peningkatan stabilitas respon dan penanganan error otomatis.', inline: false },
      ],
      content: '',
      buttons: [],
    },
  },
  template_event: {
    label: 'Jadwal Acara & Giveaway',
    desc: 'Pengumuman event komunitas, nobar, atau giveaway',
    data: {
      title: 'Acara & Event Komunitas',
      titleUrl: null,
      description:
        'Kami mengundang seluruh anggota untuk ikut meramaikan acara komunitas pekan ini. Pastikan hadir tepat waktu.',
      color: '#FEE75C',
      authorName: 'Event Team',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Sampai jumpa di acara!',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: 'Waktu', value: 'Sabtu, 20:00 WIB', inline: true },
        { name: 'Lokasi', value: 'Main Stage / Voice Lounge', inline: true },
        { name: 'Hadiah / Benefit', value: 'Role Eksklusif & Koin Ekonomi Server', inline: false },
      ],
      content: '',
      buttons: [],
    },
  },
  template_booster: {
    label: 'Keuntungan Server Booster',
    desc: 'Daftar benefit eksklusif untuk pendukung Server Boost',
    data: {
      title: 'Keuntungan Server Booster',
      titleUrl: null,
      description:
        'Terima kasih atas dukungan Boost yang membantu server terus berkembang. Berikut fasilitas khusus bagi para Booster:',
      color: '#EB459E',
      authorName: 'Booster Perks',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Terima kasih telah mendukung server ini',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: 'Role & Identitas', value: 'Badge eksklusif dan opsi custom role pribadi.', inline: true },
        { name: 'Akses & Bonus', value: 'Bonus XP leveling, izin media, dan saluran khusus Booster.', inline: true },
      ],
      content: '',
      buttons: [],
    },
  },
  template_partner: {
    label: 'Kerjasama & Partnership',
    desc: 'Syarat dan informasi pengajuan partner antar server',
    data: {
      title: 'Informasi Partnership',
      titleUrl: null,
      description: 'Kami terbuka untuk kolaborasi dengan komunitas aktif yang sejalan dengan aturan Discord.',
      color: '#8B5CF6',
      authorName: 'Community Relations',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Hubungi tim melalui pusat tiket untuk mengajukan kerjasama',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: 'Persyaratan', value: '- Server aktif dan terkelola dengan baik\n- Mematuhi Discord ToS & Guidelines', inline: true },
        { name: 'Keuntungan', value: '- Promosi silang di saluran partner\n- Peran perwakilan partner', inline: true },
      ],
      content: '',
      buttons: [],
    },
  },
  template_faq: {
    label: 'Tanya Jawab (FAQ)',
    desc: 'Daftar jawaban cepat atas pertanyaan umum member',
    data: {
      title: 'Pertanyaan Umum (FAQ)',
      titleUrl: null,
      description: 'Temukan jawaban cepat seputar penggunaan fitur dan aturan server di bawah ini.',
      color: '#475569',
      authorName: 'Pusat Informasi',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Masih perlu bantuan? Buka tiket di saluran bantuan.',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: 'Bagaimana cara mengambil role?', value: 'Gunakan panel Reaction Roles pada saluran pengambilan role.', inline: false },
        { name: 'Bagaimana cara melaporkan pelanggaran?', value: 'Gunakan perintah `/report` atau buka tiket bantuan.', inline: false },
      ],
      content: '',
      buttons: [],
    },
  },
  template_maintenance: {
    label: 'Pemberitahuan Maintenance',
    desc: 'Info jadwal pemeliharaan sistem atau downtime',
    data: {
      title: 'Jadwal Pemeliharaan Sistem',
      titleUrl: null,
      description: 'Akan dilakukan pemeliharaan rutin untuk meningkatkan performa dan stabilitas layanan.',
      color: '#F97316',
      authorName: 'Operasional Teknis',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: 'Mohon maaf atas ketidaknyamanan sementara',
      footerIcon: null,
      timestamp: true,
      fields: [
        { name: 'Estimasi Waktu', value: '23:00 – 01:00 WIB (± 2 jam)', inline: true },
        { name: 'Dampak', value: 'Beberapa fitur otomatis mungkin tidak merespons sementara.', inline: true },
      ],
      content: '',
      buttons: [],
    },
  },
  template_blank: {
    label: 'Kanvas Kosong (Minimal)',
    desc: 'Mulai dari nol dengan desain bersih',
    data: {
      title: 'Judul Embed',
      titleUrl: null,
      description: 'Tulis isi embed Anda di sini menggunakan tombol **Judul & Deskripsi**.',
      color: '#2B2D31',
      authorName: '',
      authorIcon: null,
      authorUrl: null,
      thumbnail: null,
      image: null,
      footerText: '',
      footerIcon: null,
      timestamp: false,
      fields: [],
      content: '',
      buttons: [],
    },
  },
};

function createDefaultDraft(guildId, userId, targetChannelId = null) {
  return {
    guildId,
    userId,
    targetChannelId,
    editMessageId: null,
    editChannelId: null,
    activeTab: 'content', // 'content' | 'style' | 'structure' | 'tools'
    view: 'studio', // 'studio' | 'fields' | 'presets'
    selectedFieldIdx: 0,
    selectedPresetName: null,
    content: '',
    title: 'Judul Embed',
    titleUrl: null,
    description:
      'Ini adalah pratinjau langsung (live preview) embed Anda.\n' +
      'Gunakan tab di bawah untuk menyunting teks, warna, media, field, tombol tautan, atau memuat template siap pakai.',
    color: '#2B2D31',
    authorName: '',
    authorIcon: null,
    authorUrl: null,
    thumbnail: null,
    image: null,
    footerText: '',
    footerIcon: null,
    timestamp: true,
    fields: [],
    buttons: [],
    history: [],
    notice: null,
    isPublishing: false,
    updatedAt: Date.now(),
  };
}

function snapshotDraftState(draft) {
  return {
    content: draft.content || '',
    title: draft.title || '',
    titleUrl: draft.titleUrl || null,
    description: draft.description || '',
    color: draft.color || '#2B2D31',
    authorName: draft.authorName || '',
    authorIcon: draft.authorIcon || null,
    authorUrl: draft.authorUrl || null,
    thumbnail: draft.thumbnail || null,
    image: draft.image || null,
    footerText: draft.footerText || '',
    footerIcon: draft.footerIcon || null,
    timestamp: Boolean(draft.timestamp),
    fields: JSON.parse(JSON.stringify(draft.fields || [])),
    buttons: JSON.parse(JSON.stringify(draft.buttons || [])),
  };
}

function pushHistory(draft) {
  if (!Array.isArray(draft.history)) draft.history = [];
  draft.history.push(snapshotDraftState(draft));
  if (draft.history.length > MAX_HISTORY) {
    draft.history.shift();
  }
}

function undoDraft(draft) {
  if (!Array.isArray(draft.history) || draft.history.length === 0) {
    return false;
  }
  const prev = draft.history.pop();
  Object.assign(draft, prev);
  draft.notice = 'Perubahan terakhir berhasil dikembalikan (Undo).';
  saveDraft(draft);
  return true;
}

function getOrCreateDraft(guildId, userId, defaultChannelId = null) {
  const key = `${guildId}_${userId}`;
  let draft = embedDrafts.get(key);

  if (!draft) {
    draft = createDefaultDraft(guildId, userId, defaultChannelId);
    embedDrafts.set(key, draft);
  } else if (!draft.targetChannelId && defaultChannelId) {
    draft.targetChannelId = defaultChannelId;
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

function applyDataToDraft(draft, data, recordHistory = true) {
  if (recordHistory) pushHistory(draft);
  draft.title = data.title ?? '';
  draft.titleUrl = data.titleUrl || null;
  draft.description = data.description ?? '';
  draft.color = resolveColor(data.color || '#2B2D31');
  draft.authorName = data.authorName || '';
  draft.authorIcon = data.authorIcon || null;
  draft.authorUrl = data.authorUrl || null;
  draft.thumbnail = data.thumbnail || null;
  draft.image = data.image || null;
  draft.footerText = data.footerText || '';
  draft.footerIcon = data.footerIcon || null;
  draft.timestamp = Boolean(data.timestamp);
  draft.fields = JSON.parse(JSON.stringify(Array.isArray(data.fields) ? data.fields.slice(0, 25) : []));
  draft.content = data.content || '';
  draft.buttons = JSON.parse(JSON.stringify(Array.isArray(data.buttons) ? data.buttons.slice(0, 5) : []));
  saveDraft(draft);
  return draft;
}

function loadMessageIntoDraft(message, draft) {
  pushHistory(draft);
  draft.editMessageId = message.id;
  draft.editChannelId = message.channelId;
  draft.targetChannelId = message.channelId;
  draft.view = 'studio';
  draft.activeTab = 'content';
  draft.content = message.content || '';

  const firstEmbed = message.embeds?.[0];
  if (firstEmbed) {
    draft.title = firstEmbed.title || '';
    draft.titleUrl = firstEmbed.url || null;
    draft.description = firstEmbed.description || '';
    draft.color = firstEmbed.color ? `#${firstEmbed.color.toString(16).padStart(6, '0')}`.toUpperCase() : '#2B2D31';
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
  } else {
    draft.title = '';
    draft.titleUrl = null;
    draft.description = '';
    draft.fields = [];
  }

  draft.buttons = [];
  if (Array.isArray(message.components)) {
    for (const row of message.components) {
      for (const comp of row.components || []) {
        if (comp.url && draft.buttons.length < 5) {
          const emojiVal = comp.emoji?.id
            ? `<${comp.emoji.animated ? 'a' : ''}:${comp.emoji.name}:${comp.emoji.id}>`
            : comp.emoji?.name || null;
          draft.buttons.push({
            label: comp.label || 'Tautan',
            url: comp.url,
            emoji: sanitizeButtonEmoji(emojiVal),
          });
        }
      }
    }
  }

  draft.notice = `Pesan \`${message.id}\` berhasil dimuat ke Mode Edit.`;
  saveDraft(draft);
  return draft;
}

function buildDiscordEmbed(draft) {
  const embed = new EmbedBuilder().setColor(resolveColor(draft.color));

  if (draft.title) {
    embed.setTitle(draft.title.slice(0, 256));
    if (draft.titleUrl && isValidHttpUrl(draft.titleUrl)) {
      embed.setURL(draft.titleUrl);
    }
  }

  if (draft.description) {
    embed.setDescription(draft.description.slice(0, 4096));
  }

  if (draft.authorName) {
    embed.setAuthor({
      name: draft.authorName.slice(0, 256),
      iconURL: draft.authorIcon && isValidHttpUrl(draft.authorIcon) ? draft.authorIcon : undefined,
      url: draft.authorUrl && isValidHttpUrl(draft.authorUrl) ? draft.authorUrl : undefined,
    });
  }

  if (draft.thumbnail && isValidHttpUrl(draft.thumbnail)) {
    embed.setThumbnail(draft.thumbnail);
  }

  if (draft.image && isValidHttpUrl(draft.image)) {
    embed.setImage(draft.image);
  }

  if (draft.footerText) {
    embed.setFooter({
      text: draft.footerText.slice(0, 2048),
      iconURL: draft.footerIcon && isValidHttpUrl(draft.footerIcon) ? draft.footerIcon : undefined,
    });
  }

  if (draft.timestamp) {
    embed.setTimestamp();
  }

  if (Array.isArray(draft.fields) && draft.fields.length > 0) {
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

  // Fallback jika user mengosongkan seluruh isi saat preview agar Discord API tidak menolak render preview
  const isEmpty =
    !draft.title &&
    !draft.description &&
    !draft.authorName &&
    !draft.footerText &&
    !draft.image &&
    !draft.thumbnail &&
    (!draft.fields || draft.fields.length === 0);

  if (isEmpty) {
    embed.setDescription('*Kanvas kosong — isi minimal judul, deskripsi, field, atau gambar sebelum mengirim.*');
  }

  return embed;
}

function buildLinkButtonsRow(draft) {
  if (!Array.isArray(draft.buttons) || draft.buttons.length === 0) return null;

  const validButtons = draft.buttons.slice(0, 5).filter((b) => b.label && isValidHttpUrl(b.url));
  if (validButtons.length === 0) return null;

  const row = new ActionRowBuilder();
  for (const b of validButtons) {
    const btn = new ButtonBuilder()
      .setStyle(ButtonStyle.Link)
      .setLabel(String(b.label).slice(0, 80))
      .setURL(b.url);

    const safeEmoji = sanitizeButtonEmoji(b.emoji);
    if (safeEmoji) {
      btn.setEmoji(safeEmoji);
    }
    row.addComponents(btn);
  }

  return row;
}

/**
 * In-Place Sub-View: Kelola Field (Edit, Inline, Geser Atas/Bawah, Hapus)
 */
function buildFieldManagerView(draft) {
  const fields = Array.isArray(draft.fields) ? draft.fields : [];
  if (fields.length === 0) {
    draft.view = 'studio';
    return buildStudioView(draft);
  }

  const idx = Math.max(0, Math.min(draft.selectedFieldIdx || 0, fields.length - 1));
  draft.selectedFieldIdx = idx;
  const activeField = fields[idx];

  const listLines = fields.map((f, i) => {
    const marker = i === idx ? '▸ ' : '  ';
    const layoutTag = f.inline ? 'Inline' : 'Full';
    return `${marker}\`${i + 1}.\` **${f.name.slice(0, 60)}** — \`${layoutTag}\``;
  });

  const embed = new EmbedBuilder()
    .setColor('#2B2D31')
    .setTitle(`Kelola Field Embed (${fields.length}/25)`)
    .setDescription(listLines.join('\n'))
    .addFields({
      name: `Terpilih: Field #${idx + 1} (${activeField.inline ? 'Sejajar / Inline' : 'Baris Penuh'})`,
      value: `**Judul:** ${activeField.name}\n**Isi:**\n${activeField.value.slice(0, 600)}`,
      inline: false,
    })
    .setFooter({ text: 'Pilih field di menu bawah untuk mengedit, mengubah posisi, atau menghapus.' });

  const noticeLine = draft.notice ? `> ${draft.notice}\n` : '';
  draft.notice = null;

  const selectRow = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('embed_select_field_item')
      .setPlaceholder('Pilih field yang ingin dikelola...')
      .addOptions(
        fields.slice(0, 25).map((f, i) =>
          new StringSelectMenuOptionBuilder()
            .setValue(String(i))
            .setLabel(`#${i + 1} ${f.name.slice(0, 75)}`)
            .setDescription(`${f.inline ? 'Inline' : 'Full'} • ${f.value.replace(/\s+/g, ' ').slice(0, 75)}`)
            .setDefault(i === idx)
        )
      )
  );

  const actionRow1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('embed_field_edit')
      .setLabel('Edit Field')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('embed_field_toggle_inline')
      .setLabel(activeField.inline ? 'Ubah ke Baris Penuh' : 'Ubah ke Inline')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_field_up')
      .setLabel('Geser Atas')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(idx === 0),
    new ButtonBuilder()
      .setCustomId('embed_field_down')
      .setLabel('Geser Bawah')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(idx >= fields.length - 1),
    new ButtonBuilder()
      .setCustomId('embed_field_delete')
      .setLabel('Hapus Field')
      .setStyle(ButtonStyle.Danger)
  );

  const actionRow2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('embed_btn_addfield')
      .setLabel('Tambah Field Baru')
      .setStyle(ButtonStyle.Success)
      .setDisabled(fields.length >= 25),
    new ButtonBuilder()
      .setCustomId('embed_btn_back_studio')
      .setLabel('Kembali ke Studio')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    content: `${noticeLine}**Embed Builder Studio**  •  Kelola Field`,
    embeds: [embed],
    components: [selectRow, actionRow1, actionRow2],
  };
}

/**
 * In-Place Sub-View: Kelola Preset Server (Muat, Timpa, Hapus)
 */
function buildPresetManagerView(draft) {
  const guildPresets = getGuildPresets(draft.guildId);
  const presetEntries = Object.values(guildPresets);

  const noticeLine = draft.notice ? `> ${draft.notice}\n` : '';
  draft.notice = null;

  if (presetEntries.length === 0) {
    const emptyEmbed = new EmbedBuilder()
      .setColor('#2B2D31')
      .setTitle('Preset Tersimpan Server (0)')
      .setDescription(
        'Belum ada preset embed yang tersimpan di server ini.\n' +
        'Klik **Simpan Draft Sekarang** di bawah untuk menyimpan desain aktif sebagai preset yang dapat dipakai ulang kapan saja.'
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('embed_btn_savepreset')
        .setLabel('Simpan Draft Sekarang')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('embed_btn_back_studio')
        .setLabel('Kembali ke Studio')
        .setStyle(ButtonStyle.Secondary)
    );

    return {
      content: `${noticeLine}**Embed Builder Studio**  •  Preset Server`,
      embeds: [emptyEmbed],
      components: [row],
    };
  }

  let selected = presetEntries.find((p) => p.name === draft.selectedPresetName);
  if (!selected) {
    selected = presetEntries[0];
    draft.selectedPresetName = selected.name;
  }

  const listLines = presetEntries.slice(0, 20).map((p) => {
    const marker = p.name === selected.name ? '▸ ' : '  ';
    const titlePreview = p.data?.title ? p.data.title.slice(0, 45) : '(Tanpa Judul)';
    return `${marker}\`${p.name}\` — ${titlePreview} • \`${p.data?.fields?.length || 0} field\``;
  });

  const updatedUnix = selected.updatedAt ? Math.floor(new Date(selected.updatedAt).getTime() / 1000) : null;

  const embed = new EmbedBuilder()
    .setColor('#2B2D31')
    .setTitle(`Preset Tersimpan Server (${presetEntries.length})`)
    .setDescription(listLines.join('\n'))
    .addFields({
      name: `Terpilih: ${selected.name}`,
      value:
        `**Judul:** ${selected.data?.title || '*(Tanpa judul)*'}\n` +
        `**Warna:** \`${resolveColor(selected.data?.color)}\`  •  **Field:** \`${selected.data?.fields?.length || 0}\`  •  **Tombol:** \`${selected.data?.buttons?.length || 0}\`\n` +
        `**Disimpan oleh:** ${selected.savedBy || 'Staff'}${updatedUnix ? ` • <t:${updatedUnix}:R>` : ''}`,
      inline: false,
    });

  const selectRow = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('embed_select_preset_item')
      .setPlaceholder('Pilih preset server...')
      .addOptions(
        presetEntries.slice(0, 25).map((p) =>
          new StringSelectMenuOptionBuilder()
            .setValue(p.name)
            .setLabel(p.name.slice(0, 80))
            .setDescription((p.data?.title || 'Preset tersimpan').slice(0, 90))
            .setDefault(p.name === selected.name)
        )
      )
  );

  const actionRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('embed_preset_load')
      .setLabel('Muat ke Kanvas')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('embed_btn_savepreset')
      .setLabel('Simpan Preset Baru')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('embed_preset_delete')
      .setLabel('Hapus Preset')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('embed_btn_back_studio')
      .setLabel('Kembali ke Studio')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    content: `${noticeLine}**Embed Builder Studio**  •  Preset Server`,
    embeds: [embed],
    components: [selectRow, actionRow],
  };
}

/**
 * Membangun Tampilan Utama Studio 3.0 (Minimalis, Bertab, Live Preview 1:1)
 */
function buildStudioView(draft) {
  if (draft.view === 'fields') return buildFieldManagerView(draft);
  if (draft.view === 'presets') return buildPresetManagerView(draft);

  const previewEmbed = buildDiscordEmbed(draft);
  const validation = validateEmbedPayload(draft);
  const guildPresets = Object.values(getGuildPresets(draft.guildId));

  const activeTab = draft.activeTab || 'content';
  const isEditing = Boolean(draft.editMessageId && draft.editChannelId);
  const targetChannelText = isEditing
    ? `<#${draft.editChannelId}>`
    : draft.targetChannelId
      ? `<#${draft.targetChannelId}>`
      : '*(Saluran saat ini)*';

  const fieldCount = draft.fields?.length || 0;
  const btnCount = draft.buttons?.length || 0;
  const historyCount = draft.history?.length || 0;

  const statusParts = [
    `**Embed Builder Studio**`,
    isEditing ? `Mode Edit (\`${draft.editMessageId}\`)` : `Target: ${targetChannelText}`,
    `\`${resolveColor(draft.color)}\``,
    `\`${validation.totalCharacters}/6000\` karakter`,
  ];

  const metaParts = [
    `Field: \`${fieldCount}/25\``,
    `Tombol Link: \`${btnCount}/5\``,
    `Timestamp: \`${draft.timestamp ? 'ON' : 'OFF'}\``,
    `Preset Server: \`${guildPresets.length}\``,
  ];

  const extraLines = [];
  if (draft.content) {
    extraLines.push(`> **Pesan Luar:** ${draft.content.slice(0, 180)}`);
  }
  if (btnCount > 0) {
    const btnNames = draft.buttons.map((b) => `\`${b.label}\``).join(', ');
    extraLines.push(`> **Tombol Terpasang:** ${btnNames}`);
  }
  if (!validation.valid) {
    extraLines.push(`> **Periksa Sebelum Kirim:** ${validation.errors[0]}`);
  } else if (draft.notice) {
    extraLines.push(`> ${draft.notice}`);
  }
  draft.notice = null;

  const headerContent = [
    statusParts.join('  •  '),
    metaParts.join('  •  '),
    ...extraLines,
  ].join('\n');

  // Row 1: Tab Switcher + Undo
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('embed_tab|content')
      .setLabel('Konten')
      .setStyle(activeTab === 'content' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_tab|style')
      .setLabel('Media & Gaya')
      .setStyle(activeTab === 'style' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_tab|structure')
      .setLabel('Field & Tombol')
      .setStyle(activeTab === 'structure' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_tab|tools')
      .setLabel('Preset & Alat')
      .setStyle(activeTab === 'tools' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_btn_undo')
      .setLabel(`Undo${historyCount > 0 ? ` (${historyCount})` : ''}`)
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(historyCount === 0)
  );

  // Row 2: Contextual Tools per Tab
  let row2;
  if (activeTab === 'content') {
    row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('embed_btn_text')
        .setLabel('Judul & Deskripsi')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('embed_btn_author')
        .setLabel('Author')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('embed_btn_footer')
        .setLabel('Footer')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('embed_btn_toggle_timestamp')
        .setLabel(`Timestamp: ${draft.timestamp ? 'ON' : 'OFF'}`)
        .setStyle(draft.timestamp ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('embed_btn_load_msg')
        .setLabel('Muat Pesan')
        .setStyle(ButtonStyle.Secondary)
    );
  } else if (activeTab === 'style') {
    row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('embed_btn_color')
        .setLabel('Warna Hex')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('embed_btn_image')
        .setLabel(draft.image ? 'Banner (Aktif)' : 'Banner')
        .setStyle(draft.image ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('embed_btn_thumb')
        .setLabel(draft.thumbnail ? 'Thumbnail (Aktif)' : 'Thumbnail')
        .setStyle(draft.thumbnail ? ButtonStyle.Success : ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('embed_btn_server_icon')
        .setLabel('Pakai Ikon Server')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('embed_btn_clear_media')
        .setLabel('Hapus Media')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(!draft.image && !draft.thumbnail)
    );
  } else if (activeTab === 'structure') {
    row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('embed_btn_addfield')
        .setLabel('Tambah Field')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(fieldCount >= 25),
      new ButtonBuilder()
        .setCustomId('embed_btn_managefields')
        .setLabel(`Kelola Field (${fieldCount})`)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(fieldCount === 0),
      new ButtonBuilder()
        .setCustomId('embed_btn_buttons')
        .setLabel(`Tombol Link (${btnCount}/5)`)
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('embed_btn_clear_fields')
        .setLabel('Hapus Semua Field')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(fieldCount === 0)
    );
  } else {
    row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('embed_btn_savepreset')
        .setLabel('Simpan Preset')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('embed_btn_manage_presets')
        .setLabel(`Kelola Preset (${guildPresets.length})`)
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('embed_btn_json')
        .setLabel('Import JSON')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('embed_btn_export_json')
        .setLabel('Export .json')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('embed_btn_guide')
        .setLabel('Panduan')
        .setStyle(ButtonStyle.Secondary)
    );
  }

  // Row 3: Contextual Quick Select Menu
  let row3;
  if (activeTab === 'style') {
    row3 = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('embed_select_color')
        .setPlaceholder('Pilih warna cepat (1-klik)...')
        .addOptions(
          QUICK_COLOR_PALETTE.map((c) =>
            new StringSelectMenuOptionBuilder()
              .setValue(c.value)
              .setLabel(c.label)
              .setDescription(c.desc)
              .setDefault(resolveColor(draft.color) === c.value)
          )
        )
    );
  } else if (activeTab === 'structure' && fieldCount > 0) {
    row3 = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('embed_select_quick_field')
        .setPlaceholder('Pilih field untuk langsung dikelola / diedit...')
        .addOptions(
          draft.fields.slice(0, 25).map((f, i) =>
            new StringSelectMenuOptionBuilder()
              .setValue(String(i))
              .setLabel(`#${i + 1} ${f.name.slice(0, 75)}`)
              .setDescription(`${f.inline ? 'Inline' : 'Baris Penuh'} • ${f.value.replace(/\s+/g, ' ').slice(0, 70)}`)
          )
        )
    );
  } else {
    const templateOptions = [];

    // Server presets di bagian paling atas (maks 10 agar muat dengan 10 template bawaan)
    for (const p of guildPresets.slice(0, 10)) {
      templateOptions.push(
        new StringSelectMenuOptionBuilder()
          .setValue(`preset:${p.name}`)
          .setLabel(`[Preset Server] ${p.name}`.slice(0, 100))
          .setDescription((p.data?.title || 'Preset tersimpan server').slice(0, 100))
      );
    }

    for (const [key, t] of Object.entries(TEMPLATES)) {
      templateOptions.push(
        new StringSelectMenuOptionBuilder()
          .setValue(key)
          .setLabel(t.label)
          .setDescription(t.desc.slice(0, 100))
      );
    }

    row3 = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('embed_select_template')
        .setPlaceholder(
          guildPresets.length > 0
            ? 'Muat Preset Server atau Template Siap Pakai...'
            : 'Terapkan Template Siap Pakai...'
        )
        .addOptions(templateOptions.slice(0, 25))
    );
  }

  // Row 4: Target Channel Selector
  const row4 = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('embed_select_channel')
      .setPlaceholder(
        isEditing
          ? 'Mode Edit aktif (gunakan "Kloning Baru" untuk kirim ke saluran lain)'
          : 'Pilih saluran tujuan pengiriman embed...'
      )
      .setChannelTypes([ChannelType.GuildText, ChannelType.GuildAnnouncement])
      .setDisabled(isEditing)
  );

  // Row 5: Primary Action Bar
  const row5Buttons = [
    new ButtonBuilder()
      .setCustomId('embed_btn_publish')
      .setLabel(isEditing ? 'Simpan Perubahan' : 'Kirim Embed')
      .setStyle(ButtonStyle.Success)
      .setDisabled(!validation.valid),
    new ButtonBuilder()
      .setCustomId('embed_btn_preview_final')
      .setLabel('Pratinjau Akhir')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(!validation.valid),
  ];

  if (isEditing) {
    row5Buttons.push(
      new ButtonBuilder()
        .setCustomId('embed_btn_clone_new')
        .setLabel('Kloning Baru')
        .setStyle(ButtonStyle.Primary)
    );
  }

  row5Buttons.push(
    new ButtonBuilder()
      .setCustomId('embed_btn_reset')
      .setLabel('Reset')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('embed_btn_close')
      .setLabel('Tutup')
      .setStyle(ButtonStyle.Danger)
  );

  const row5 = new ActionRowBuilder().addComponents(row5Buttons);

  return {
    content: headerContent,
    embeds: [previewEmbed],
    components: [row1, row2, row3, row4, row5],
  };
}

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

  if (Array.isArray(draft.fields) && draft.fields.length > 0) {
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

  if (Array.isArray(draft.buttons) && draft.buttons.length > 0) {
    exportObject.buttons = draft.buttons;
  }

  return JSON.stringify(exportObject, null, 2);
}

function importJsonIntoDraft(rawJson, draft) {
  let parsed;
  try {
    parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  } catch (err) {
    throw new Error('Format JSON tidak valid: ' + err.message);
  }

  pushHistory(draft);
  draft.content = parsed.content || '';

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
    draft.color = targetEmbed.color ? resolveColor(targetEmbed.color) : '#2B2D31';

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
          name: String(f.name || 'Kolom').slice(0, 256),
          value: String(f.value || '-').slice(0, 1024),
          inline: Boolean(f.inline),
        }))
      : [];
  }

  if (Array.isArray(parsed.buttons)) {
    draft.buttons = parsed.buttons
      .slice(0, 5)
      .filter((b) => b && b.label && isValidHttpUrl(b.url))
      .map((b) => ({
        label: String(b.label).slice(0, 80),
        url: String(b.url).slice(0, 500),
        emoji: sanitizeButtonEmoji(b.emoji),
      }));
  }

  saveDraft(draft);
  return draft;
}

/**
 * Membangun payload final siap kirim / edit menggunakan URL media langsung (stabil untuk PNG/JPG/WebP/GIF)
 */
async function buildFinalMessage(draft) {
  if (draft.image && !isValidHttpUrl(draft.image)) {
    draft.image = await resolveDirectMediaUrl(draft.image);
  }
  if (draft.thumbnail && !isValidHttpUrl(draft.thumbnail)) {
    draft.thumbnail = await resolveDirectMediaUrl(draft.thumbnail);
  }
  if (draft.authorIcon && !isValidHttpUrl(draft.authorIcon)) {
    draft.authorIcon = await resolveDirectMediaUrl(draft.authorIcon);
  }
  if (draft.footerIcon && !isValidHttpUrl(draft.footerIcon)) {
    draft.footerIcon = await resolveDirectMediaUrl(draft.footerIcon);
  }

  const embed = buildDiscordEmbed(draft);
  const payload = { embeds: [embed] };

  if (draft.content && draft.content.trim()) {
    payload.content = draft.content.trim();
  } else if (draft.editMessageId) {
    // Pastikan pesan luar ikut dibersihkan saat mode edit jika user mengosongkannya
    payload.content = '';
  }

  const buttonsRow = buildLinkButtonsRow(draft);
  payload.components = buttonsRow ? [buttonsRow] : [];

  return payload;
}

module.exports = {
  COLOR_PRESETS,
  QUICK_COLOR_PALETTE,
  TEMPLATES,
  resolveColor,
  hexToInt,
  resolveDirectMediaUrl,
  createDefaultDraft,
  pushHistory,
  undoDraft,
  getOrCreateDraft,
  saveDraft,
  deleteDraft,
  applyDataToDraft,
  loadMessageIntoDraft,
  buildDiscordEmbed,
  buildLinkButtonsRow,
  buildFieldManagerView,
  buildPresetManagerView,
  buildStudioView,
  exportDraftToJson,
  importJsonIntoDraft,
  buildFinalMessage,
};
