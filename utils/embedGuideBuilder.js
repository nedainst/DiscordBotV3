const {
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');
const config = require('../config.json');

function buildEmbedGuide(section = 'overview') {
  const embed = new EmbedBuilder().setTimestamp();

  switch (section) {
    case 'overview':
      embed
        .setColor(config.colors.primary || '#5865F2')
        .setTitle('📖 PANDUAN LENGKAP: LIVE EMBED BUILDER STUDIO 2.0')
        .setDescription(
          `Selamat datang di panduan resmi **Embed Builder Studio**! Modul ini dirancang agar Anda dapat membuat pengumuman, tata tertib, dan informasi server berkualitas tinggi dengan tampilan visual profesional secara real-time.`
        )
        .addFields(
          {
            name: '🚀 Alur Kerja Cepat (Quickstart)',
            value:
              '1️⃣ Ketik `/embed studio` atau `/embed-builder` untuk membuka studio.\n' +
              '2️⃣ Sesuaikan teks judul & isi dengan tombol **📝 Teks & Judul**.\n' +
              '3️⃣ Pilih warna tepi dengan tombol **🎨 Warna** (Hex atau nama preset).\n' +
              '4️⃣ Tambahkan media visual dengan **🖼️ Banner** atau **📷 Thumbnail**.\n' +
              '5️⃣ *(Opsional)* Pasang tombol website di bawah embed dengan **🔘 Tombol Link**.\n' +
              '6️⃣ Pilih saluran tujuan pada menu drop-down saluran.\n' +
              '7️⃣ Klik **🚀 Kirim Sekarang** untuk mempublikasikannya!',
            inline: false,
          },
          {
            name: '🌟 Fitur-Fitur Unggulan Studio',
            value:
              '• ✏️ **Edit Pesan Terkirim:** Klik kanan pesan bot -> `Apps` -> `Edit Embed Message` untuk mengedit live.\n' +
              '• 📥 **Kompatibilitas Discohook JSON:** Salin-tempel dari web Discohook langsung ke studio bot.\n' +
              '• 🔘 **Tombol Link Eksklusif:** Sematkan link website/partner di bawah embed.\n' +
              '• 💾 **Preset Server:** Simpan desain favorit ke database server.',
            inline: false,
          },
          {
            name: '📚 Telusuri Topik Panduan',
            value: 'Gunakan **menu drop-down di bawah** untuk membaca panduan detail:',
            inline: false,
          }
        )
        .setFooter({ text: 'Silhouette Studio • Pilih topik di menu bawah' });
      break;

    case 'markdown':
      embed
        .setColor('#57F287')
        .setTitle('✍️ PANDUAN FORMAT TEKS & MARKDOWN DISCORD')
        .setDescription('Discord mendukung beragam simbol pemformatan teks yang dapat Anda gunakan di dalam deskripsi dan field embed:')
        .addFields(
          {
            name: '1. Gaya Font Dasar',
            value:
              '• `**Tebal**` ➔ **Tebal**\n' +
              '• `*Miring*` atau `_Miring_` ➔ *Miring*\n' +
              '• `***Tebal & Miring***` ➔ ***Tebal & Miring***\n' +
              '• `__Garis Bawah__` ➔ <u>Garis Bawah</u>\n' +
              '• `~~Coret~~` ➔ ~~Coret~~\n' +
              '• `||Sensor Spoiler||` ➔ ||Sensor Spoiler||\n' +
              '• `` `Inline Code` `` ➔ `Inline Code`',
            inline: false,
          },
          {
            name: '2. Ukuran Judul (Headings) & Subtext',
            value:
              '• `# Judul Besar` (Header 1)\n' +
              '• `## Judul Sedang` (Header 2)\n' +
              '• `### Judul Kecil` (Header 3)\n' +
              '• `-# Teks Catatan Kaki Kecil` (Subtext abu-abu elegan)',
            inline: false,
          },
          {
            name: '3. Tautan Teks & Kotak Kutipan',
            value:
              '• `[Nama Link](https://website.com)` ➔ Masked Link yang bisa diklik.\n' +
              '• `> Kutipan satu baris` ➔ Garis tepi abu-abu.\n' +
              '• `>>> Kutipan multi baris` ➔ Kutipan seluruh paragraf.',
            inline: false,
          },
          {
            name: '4. Kotak Kode Berwarna (Colored Codeblocks)',
            value:
              '````markdown\n' +
              '```diff\n' +
              '+ Teks Hijau (Berhasil / Tambah)\n' +
              '- Teks Merah (Bahaya / Hapus)\n' +
              '```\n' +
              '```fix\n' +
              'Teks Kuning / Oranye Penting\n' +
              '```\n' +
              '````',
            inline: false,
          }
        )
        .setFooter({ text: 'Tips: Kombinasikan # dengan **teks** untuk tampilan yang memukau!' });
      break;

    case 'buttons':
      embed
        .setColor('#00B0F4')
        .setTitle('🔘 PANDUAN MEMASANG TOMBOL TAUTAN (LINK BUTTONS)')
        .setDescription(
          `Embed Studio 2.0 mendukung penyematan hingga **5 Tombol Tautan (URL Buttons)** di bawah pesan embed.`
        )
        .addFields(
          {
            name: '📝 Format Penulisan per Baris',
            value:
              'Klik tombol **🔘 Tombol Link** di Studio, lalu masukkan tombol dengan format:\n' +
              '```\n' +
              'Label Tombol | https://url-tujuan | Emoji (Opsional)\n' +
              '```',
            inline: false,
          },
          {
            name: '💡 Contoh Nyata',
            value:
              '```text\n' +
              'Kunjungi Website | https://komunitas.id | 🌐\n' +
              'Join Partner | https://discord.gg/invite | 🤝\n' +
              'Donasi Saweria | https://saweria.co/demo | ☕\n' +
              'Dokumentasi | https://docs.komunitas.id | 📖\n' +
              '```',
            inline: false,
          },
          {
            name: '⚠️ Ketentuan Discord',
            value:
              '• Tautan URL wajib diawali dengan `http://` atau `https://`.\n' +
              '• Maksimal 5 tombol dalam satu baris pesan.\n' +
              '• Emoji dapat menggunakan emoji standar Discord (contoh: 🌐, 🚀, 💬, 🎁).',
            inline: false,
          }
        )
        .setFooter({ text: 'Tombol link akan otomatis terpasang saat embed dipublikasikan!' });
      break;

    case 'edit':
      embed
        .setColor('#FEE75C')
        .setTitle('✏️ PANDUAN MENGEDIT PESAN EMBED YANG SUDAH TERKIRIM')
        .setDescription(
          `Salah ketik pada pengumuman yang sudah terpasang? Anda dapat mengeditnya secara live tanpa perlu menghapus atau mengirim ulang pesan baru!`
        )
        .addFields(
          {
            name: 'Metode 1: Klik Kanan Pesan (Paling Cepat)',
            value:
              '1️⃣ Cari pesan bot di saluran Discord.\n' +
              '2️⃣ **Klik Kanan Pesan** (atau tekan lama di HP).\n' +
              '3️⃣ Pilih menu **Apps** ➔ **`Edit Embed Message`**.\n' +
              '4️⃣ Pesan otomatis dimuat ke Studio! Lakukan pengeditan.\n' +
              '5️⃣ Klik tombol **💾 Simpan Perubahan** untuk memperbarui live.',
            inline: false,
          },
          {
            name: 'Metode 2: Menggunakan Slash Command',
            value:
              'Salin link pesan Discord (`Salin Tautan Pesan`), lalu jalankan:\n' +
              '```\n' +
              '/embed edit tautan_atau_id:https://discord.com/channels/.../...\n' +
              '```\n' +
              'Atau buka studio dengan parameter: `/embed studio pesan_diedit:<Link/ID>`.',
            inline: false,
          },
          {
            name: '🔒 Syarat & Keamanan',
            value:
              '• Hanya pesan yang dikirimkan oleh **Silhouette Bot** yang dapat diedit.\n' +
              '• Pengguna wajib memiliki izin **Manage Messages** di server.',
            inline: false,
          }
        )
        .setFooter({ text: 'Pesan akan ter-update seketika di saluran target!' });
      break;

    case 'json':
      embed
        .setColor('#EB459E')
        .setTitle('📥 PANDUAN IMPORT & EXPORT DISCOHOOK JSON')
        .setDescription(
          `Studio ini 100% kompatibel dengan format JSON [Discohook.org](https://discohook.org) dan Discord REST API.`
        )
        .addFields(
          {
            name: '📤 Cara Export JSON dari Studio',
            value:
              '1️⃣ Rancang embed Anda di studio.\n' +
              '2️⃣ Klik tombol **📥 JSON Import/Export** di baris bawah studio.\n' +
              '3️⃣ Salin kode JSON yang muncul atau unduh file `.json` yang diberikan.\n' +
              '4️⃣ Anda dapat menyimpannya sebagai arsip atau membukanya di web Discohook.',
            inline: false,
          },
          {
            name: '📥 Cara Import JSON dari Discohook ke Bot',
            value:
              '1️⃣ Rancang embed Anda di situs **Discohook.org**.\n' +
              '2️⃣ Klik tombol **JSON Data Editor** di Discohook dan salin seluruh teks JSON-nya.\n' +
              '3️⃣ Di Discord, klik **📥 JSON Import/Export** pada studio.\n' +
              '4️⃣ Tempelkan teks JSON tersebut ke dalam kolom modal, lalu kirim.\n' +
              '5️⃣ Studio bot akan langsung me-render tampilan embed secara otomatis!',
            inline: false,
          }
        )
        .setFooter({ text: 'Mendukung multi-field, thumbnail, banner, warna, dan author!' });
      break;

    case 'colors':
      embed
        .setColor('#9B59B6')
        .setTitle('🎨 KAMUS WARNA HEX & NAMA PRESET')
        .setDescription('Anda dapat memasukkan kode HEX kustom (contoh: `#5865F2`) atau mengetik nama preset warna berikut:')
        .addFields(
          {
            name: '🔵 Nuansa Biru & Ungu',
            value:
              '• `blurple` ➔ `#5865F2` (Biru Resmi Discord)\n' +
              '• `indigo` ➔ `#4752C4` (Biru Indigo Gelap)\n' +
              '• `cyan` / `sky` ➔ `#00B0F4` (Biru Langit Cerah)\n' +
              '• `teal` ➔ `#1ABC9C` (Biru Tosca)\n' +
              '• `purple` ➔ `#9B59B6` (Ungu Royal)\n' +
              '• `violet` ➔ `#8B5CF6` (Ungu Neon)',
            inline: true,
          },
          {
            name: '🟢 Nuansa Hijau & Emas',
            value:
              '• `emerald` / `green` ➔ `#57F287` (Hijau Terang)\n' +
              '• `gold` / `yellow` ➔ `#FEE75C` (Kuning Emas)\n' +
              '• `orange` ➔ `#E67E22` (Oranye Sunset)\n' +
              '• `coral` ➔ `#FF6B6B` (Merah Karang)',
            inline: true,
          },
          {
            name: '🔴 Nuansa Merah, Pink & Gelap',
            value:
              '• `crimson` / `red` ➔ `#ED4245` (Merah Peringatan)\n' +
              '• `fuchsia` / `pink` ➔ `#EB459E` (Pink Cerah)\n' +
              '• `rose` ➔ `#E91E63` (Mawar Merah)\n' +
              '• `dark` / `hitam` ➔ `#2B2D31` (Gelap Abu)\n' +
              '• `white` / `putih` ➔ `#FFFFFF` (Putih Bersih)',
            inline: true,
          }
        )
        .setFooter({ text: 'Klik tombol "🎨 Warna" di studio untuk mengganti warna kapan saja.' });
      break;

    case 'limits':
      embed
        .setColor('#ED4245')
        .setTitle('⚠️ BATASAN TEKS DISCORD API & TIPS DESAIN ESTETIK')
        .setDescription('Agar embed Anda tidak ditolak oleh Discord API, pastikan tidak melebihi batasan berikut:')
        .addFields(
          {
            name: '📏 Batasan Karakter Discord',
            value:
              '• **Judul Embed:** Maksimal 256 karakter.\n' +
              '• **Deskripsi Embed:** Maksimal 4.096 karakter.\n' +
              '• **Jumlah Kolom Field:** Maksimal 25 field per embed.\n' +
              '• **Nama Judul Field:** Maksimal 256 karakter.\n' +
              '• **Isi Nilai Field:** Maksimal 1.024 karakter.\n' +
              '• **Teks Footer:** Maksimal 2.048 karakter.\n' +
              '• **Total Karakter Keseluruhan:** Maksimal 6.000 karakter per pesan.',
            inline: false,
          },
          {
            name: '✨ Tips Desain Embed yang Estetik & Profesional',
            value:
              '1. **Gunakan Spasi & Pembatas Garis:** Pisahkan bagian penting dengan `---` atau baris kosong.\n' +
              '2. **Kolom Inline:** Atur opsi *Inline: ya* pada 2-3 field pendek agar posisinya sejajar ke samping.\n' +
              '3. **Foto Banner 16:9:** Gunakan gambar banner dengan rasio 16:9 (contoh: 1280x720 atau 1920x1080) agar tidak terpotong.\n' +
              '4. **Emoji Terukur:** Berikan 1 emoji di setiap judul poin untuk memudahkan mata pembaca memindai informasi.',
            inline: false,
          }
        )
        .setFooter({ text: 'Desain yang rapi akan membuat server Anda tampak profesional dan kredibel!' });
      break;
  }

  // Menu Dropdown Pilihan Topik Panduan
  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('select_embed_guide')
    .setPlaceholder('📖 Pilih Topik Panduan yang Ingin Dibaca...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setValue('guide_overview')
        .setLabel('Ringkasan & Alur Kerja Cepat')
        .setDescription('Langkah-langkah memulai merancang embed di Studio')
        .setEmoji('🏠')
        .setDefault(section === 'overview'),
      new StringSelectMenuOptionBuilder()
        .setValue('guide_markdown')
        .setLabel('Format Teks & Markdown Discord')
        .setDescription('Tebal, miring, header, kutipan, dan codeblock warna')
        .setEmoji('✍️')
        .setDefault(section === 'markdown'),
      new StringSelectMenuOptionBuilder()
        .setValue('guide_buttons')
        .setLabel('Memasang Tombol Link (URL Buttons)')
        .setDescription('Cara memasang tombol website/partner di bawah embed')
        .setEmoji('🔘')
        .setDefault(section === 'buttons'),
      new StringSelectMenuOptionBuilder()
        .setValue('guide_edit')
        .setLabel('Mode Edit Pesan yang Sudah Terkirim')
        .setDescription('Cara memuat dan mengedit pesan lama secara live')
        .setEmoji('✏️')
        .setDefault(section === 'edit'),
      new StringSelectMenuOptionBuilder()
        .setValue('guide_json')
        .setLabel('Import & Export Discohook JSON')
        .setDescription('Salin dan gunakan template dari situs Discohook.org')
        .setEmoji('📥')
        .setDefault(section === 'json'),
      new StringSelectMenuOptionBuilder()
        .setValue('guide_colors')
        .setLabel('Kamus Warna Hex & Nama Preset')
        .setDescription('Daftar kode hex warna estetik dan nama preset')
        .setEmoji('🎨')
        .setDefault(section === 'colors'),
      new StringSelectMenuOptionBuilder()
        .setValue('guide_limits')
        .setLabel('Batasan Karakter & Tips Desain')
        .setDescription('Batasan Discord API dan trik membuat tampilan estetik')
        .setEmoji('⚠️')
        .setDefault(section === 'limits')
    );

  const row = new ActionRowBuilder().addComponents(selectMenu);

  return {
    embeds: [embed],
    components: [row],
  };
}

module.exports = {
  buildEmbedGuide,
};
