const {
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');

function buildEmbedGuide(section = 'overview') {
  const embed = new EmbedBuilder().setColor('#2B2D31');

  switch (section) {
    case 'overview':
      embed
        .setTitle('Panduan Embed Builder Studio')
        .setDescription(
          'Studio interaktif untuk menyusun, menyunting, dan mempublikasikan pesan embed Discord dengan pratinjau langsung (live preview).'
        )
        .addFields(
          {
            name: 'Alur Kerja Cepat',
            value:
              '1. Buka studio melalui `/setup modul:Embed Builder Studio` atau menu navigasi `/setup`.\n' +
              '2. Gunakan 4 tab di baris atas: **Konten**, **Media & Gaya**, **Field & Tombol**, dan **Preset & Alat**.\n' +
              '3. Pilih saluran target pada menu dropdown saluran.\n' +
              '4. Gunakan **Pratinjau Akhir** untuk mengecek tampilan final beserta tombol tautan.\n' +
              '5. Klik **Kirim Embed** (atau **Simpan Perubahan** saat Mode Edit).',
            inline: false,
          },
          {
            name: 'Fitur Utama',
            value:
              '- **Undo Instan:** Simpan hingga 10 riwayat perubahan terakhir.\n' +
              '- **Kelola Field In-Place:** Tambah, edit, ubah inline, geser urutan atas/bawah, dan hapus field.\n' +
              '- **Preset Server:** Simpan, muat ulang langsung dari dropdown, dan hapus desain favorit server.\n' +
              '- **Edit Pesan Live:** Klik kanan pesan bot -> `Apps` -> `Edit Embed Message`, atau gunakan tombol **Muat Pesan**.',
            inline: false,
          }
        )
        .setFooter({ text: 'Pilih topik di menu bawah untuk melihat panduan detail.' });
      break;

    case 'markdown':
      embed
        .setTitle('Format Teks & Markdown Discord')
        .setDescription('Simbol pemformatan teks yang didukung pada deskripsi dan isi field embed:')
        .addFields(
          {
            name: 'Gaya Teks Dasar',
            value:
              '- `**Tebal**` → **Tebal**\n' +
              '- `*Miring*` → *Miring*\n' +
              '- `~~Coret~~` → ~~Coret~~\n' +
              '- `||Spoiler||` → ||Spoiler||\n' +
              '- `` `Kode Inline` `` → `Kode Inline`',
            inline: true,
          },
          {
            name: 'Heading & Kutipan',
            value:
              '- `# Heading 1` / `## Heading 2` / `### Heading 3`\n' +
              '- `-# Subtext kecil`\n' +
              '- `[Teks Link](https://contoh.id)`\n' +
              '- `> Kutipan satu baris`',
            inline: true,
          }
        )
        .setFooter({ text: 'Gunakan heading dan spasi baris agar pesan mudah dipindai.' });
      break;

    case 'buttons':
      embed
        .setTitle('Memasang Tombol Tautan (Link Buttons)')
        .setDescription('Tambahkan hingga 5 tombol tautan URL di bawah pesan embed melalui tab **Field & Tombol**.')
        .addFields(
          {
            name: 'Format Penulisan (1 tombol per baris)',
            value: '```\nLabel Tombol | https://url-tujuan | Emoji (opsional)\n```',
            inline: false,
          },
          {
            name: 'Contoh',
            value:
              '```text\n' +
              'Website Resmi | https://komunitas.id\n' +
              'Dokumentasi | https://docs.komunitas.id\n' +
              '```',
            inline: false,
          },
          {
            name: 'Ketentuan',
            value:
              '- URL wajib diawali `http://` atau `https://`.\n' +
              '- Maksimal 5 tombol per pesan; emoji tidak valid akan otomatis dilewati agar tidak gagal kirim.',
            inline: false,
          }
        );
      break;

    case 'edit':
      embed
        .setTitle('Mengedit Pesan Embed Secara Live')
        .setDescription('Perbarui pesan pengumuman yang sudah terkirim tanpa harus menghapus atau mengirim ulang.')
        .addFields(
          {
            name: 'Cara 1 — Klik Kanan Pesan',
            value: 'Klik kanan pesan bot → `Apps` → **Edit Embed Message**. Pesan otomatis terbuka dalam Mode Edit.',
            inline: false,
          },
          {
            name: 'Cara 2 — Tombol Muat Pesan di Studio',
            value: 'Di tab **Konten**, klik **Muat Pesan**, lalu tempelkan Tautan Pesan Discord atau Message ID.',
            inline: false,
          },
          {
            name: 'Kloning Sebagai Pesan Baru',
            value: 'Saat berada di Mode Edit, klik **Kloning Baru** untuk menyalin isi pesan tersebut dan mengirimnya ke saluran lain.',
            inline: false,
          }
        );
      break;

    case 'json':
      embed
        .setTitle('Import & Export JSON (Discohook)')
        .setDescription('Kompatibel penuh dengan struktur JSON Discord API dan Discohook.org.')
        .addFields(
          {
            name: 'Export .json',
            value: 'Buka tab **Preset & Alat** → klik **Export .json** untuk mengunduh file arsip konfigurasi embed.',
            inline: false,
          },
          {
            name: 'Import JSON',
            value: 'Salin JSON dari Discohook, klik **Import JSON**, tempelkan ke formulir, lalu kirim untuk langsung diterapkan ke kanvas.',
            inline: false,
          }
        );
      break;

    case 'limits':
      embed
        .setTitle('Batasan Teknis Discord API')
        .setDescription('Studio memvalidasi batas berikut secara otomatis sebelum tombol Kirim aktif:')
        .addFields({
          name: 'Batas Karakter',
          value:
            '- **Judul:** maks 256 karakter\n' +
            '- **Deskripsi:** maks 4.096 karakter\n' +
            '- **Field:** maks 25 field (`judul` ≤ 256, `isi` ≤ 1.024)\n' +
            '- **Author:** maks 256 karakter\n' +
            '- **Footer:** maks 2.048 karakter\n' +
            '- **Total Gabungan:** maks 6.000 karakter per embed',
          inline: false,
        });
      break;
  }

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('select_embed_guide')
    .setPlaceholder('Pilih topik panduan...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setValue('guide_overview')
        .setLabel('Ringkasan & Alur Kerja')
        .setDescription('Cara cepat menggunakan Embed Builder Studio')
        .setDefault(section === 'overview'),
      new StringSelectMenuOptionBuilder()
        .setValue('guide_markdown')
        .setLabel('Format Teks & Markdown')
        .setDescription('Tebal, miring, heading, tautan, dan kutipan')
        .setDefault(section === 'markdown'),
      new StringSelectMenuOptionBuilder()
        .setValue('guide_buttons')
        .setLabel('Tombol Tautan (Link Buttons)')
        .setDescription('Format pemasangan tombol URL di bawah embed')
        .setDefault(section === 'buttons'),
      new StringSelectMenuOptionBuilder()
        .setValue('guide_edit')
        .setLabel('Mode Edit & Kloning Pesan')
        .setDescription('Cara mengedit embed terkirim secara langsung')
        .setDefault(section === 'edit'),
      new StringSelectMenuOptionBuilder()
        .setValue('guide_json')
        .setLabel('Import & Export JSON')
        .setDescription('Integrasi file JSON dengan Discohook')
        .setDefault(section === 'json'),
      new StringSelectMenuOptionBuilder()
        .setValue('guide_limits')
        .setLabel('Batasan Karakter Discord API')
        .setDescription('Batas panjang teks, field, dan total karakter')
        .setDefault(section === 'limits')
    );

  return {
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(selectMenu)],
  };
}

module.exports = {
  buildEmbedGuide,
};
