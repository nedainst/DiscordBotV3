const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  PermissionFlagsBits
} = require('discord.js');
const botConfig = require('../../config.json');

/**
 * Pengecekan apakah user memiliki peran Staf/Moderator/Admin
 */
function isStaffMember(member) {
  if (!member) return false;
  return (
    member.permissions.has(PermissionFlagsBits.Administrator) ||
    member.permissions.has(PermissionFlagsBits.ManageGuild) ||
    member.permissions.has(PermissionFlagsBits.ModerateMembers) ||
    member.permissions.has(PermissionFlagsBits.KickMembers) ||
    member.permissions.has(PermissionFlagsBits.BanMembers)
  );
}

/**
 * 1. EMBED BERANDA & RINGKASAN UMUM
 */
function buildHelpHomeEmbed(client, guild, member) {
  const isStaff = isStaffMember(member);

  const embed = new EmbedBuilder()
    .setColor(botConfig.colors.primary)
    .setAuthor({
      name: `PUSAT BANTUAN & DOKUMENTASI • ${guild.name.toUpperCase()}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(`🛡️ Panduan Penggunaan Bot: ${client.user.username}`)
    .setThumbnail(client.user.displayAvatarURL({ dynamic: true, size: 256 }))
    .setFooter({
      text: `${guild.name} • Gunakan tombol atau menu di bawah untuk bernavigasi`,
      iconURL: client.user.displayAvatarURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();

  if (isStaff) {
    embed.setDescription(
      `Selamat datang di pusat bantuan resmi **${client.user.username}**!\n` +
      `👑 **Mode Tampilan:** Admin / Staf Server\n\n` +
      `Bot ini telah dilengkapi sistem **Keamanan Anti-Raid, Verifikasi Captcha Modal, Audit Logging Lengkap, Mini-Games Arcade, Ekonomi Koin, Voice Room Otomatis, dan Tribunal Sidang Pengadilan**.\n\n` +
      `👉 **Pilih panduan cepat menggunakan tombol di bawah:**\n` +
      `• Tekan **👥 Khusus Member Biasa** untuk melihat direktori perintah publik.\n` +
      `• Tekan **👑 Khusus Admin & Staf** untuk melihat panduan moderasi, setup bot, dan manajemen server.\n\n` +
      `*(Atau gunakan menu dropdown di bawah untuk melihat rincian per kategori)*`
    );

    embed.addFields(
      {
        name: '👥 Ikhtisar Perintah Member',
        value:
          '• **Informasi:** `/info <server|user|bot|avatar|ping>`\n' +
          '• **Misi & Level:** `/level <rank|leaderboard>`, `/quests`, `/profile`, `/badges`, `/streak`\n' +
          '• **Ekonomi & Toko:** `/eco <balance|daily|work|shop|transfer|...>`\n' +
          '• **Hiburan & Games:** `/game <hub|blackjack|tictactoe|slot|rps|trivia|...>`, `/wordchain`\n' +
          '• **Komunitas:** `/confess`, `/suggest`, `/report`, `/poll`, `/ticket`, `/voice`\n' +
          '• **Utilitas:** `/remind`, `/afk`, `/gif`, `/faq`, `/menu`, `/help`',
        inline: false,
      },
      {
        name: '👑 Ikhtisar Perintah Admin & Staf',
        value:
          '• **Setup Cepat 1-Klik:** `/quick-setup` *(Paling disarankan untuk server baru/cepat!)*\n' +
          '• **Pusat Setup Lengkap:** `/setup <dashboard|welcome|leave|ticket|voice|reactionrole|report|suggestion|level|games>`\n' +
          '• **Setup Engagement:** `/setup-starboard`, `/setup-chatdrop`, `/setup-confession`, `/sticky`\n' +
          '• **Moderasi Terpadu:** `/mod <ban|unban|kick|timeout|untimeout|warn|clear|slowmode|lockdown|unlock|case|history>`\n' +
          '• **Pertahanan Siber & Verifikasi:** `/security <antinuke|restricted|permissions|filters|logs>`, `/verify <setup|settings|analytics>`\n' +
          '• **Event & Alat Staf:** `/announcement`, `/giveaway`, `/embed-studio`, `/judge`, `/backup`, `/restart`',
        inline: false,
      },
      {
        name: '🖱️ Aplikasi Menu Klik Kanan (Apps Context Menus)',
        value:
          '• **User (Klik Kanan Member):** `Get Avatar`, `Lihat Info Member`, `Laporkan Member`, `Peringatkan Member`, `Timeout Member`\n' +
          '• **Pesan (Klik Kanan Pesan):** `Simpan ke DM`, `Kutip Pesan`, `Report Message`, `Edit Embed Message`, `Jadikan Saran / Kritik`',
        inline: false,
      }
    );
  } else {
    embed.setDescription(
      `Selamat datang di pusat bantuan resmi **${client.user.username}**!\n` +
      `👥 **Mode Tampilan:** Member Komunitas\n\n` +
      `Temukan seluruh fitur interaktif komunitas seperti **Ekonomi Koin, Mini-Games Arcade, Leveling XP, Voice Room Otomatis, dan Layanan Komunitas**.\n\n` +
      `👉 **Pilih panduan cepat menggunakan tombol di bawah:**\n` +
      `• Tekan **👥 Khusus Member Biasa** untuk melihat direktori perintah lengkap.\n` +
      `• Atau gunakan menu dropdown di bawah untuk melihat rincian per kategori.`
    );

    embed.addFields(
      {
        name: '👥 Ikhtisar Perintah Member Biasa',
        value:
          '• **Misi & Prestasi:** `/quests`, `/profile`, `/badges`, `/streak`, `/rank`, `/leaderboard`\n' +
          '• **Ekonomi & Toko:** `/daily`, `/balance`, `/shop`\n' +
          '• **Arcade Games:** `/game`, `/blackjack`, `/tictactoe`, `/slot`, `/rps`, `/trivia`\n' +
          '• **Komunitas:** `/suggest`, `/report`, `/poll`\n' +
          '• **Utilitas:** `/afk`, `/avatar`, `/userinfo`, `/serverinfo`, `/botinfo`, `/gif`, `/ping`',
        inline: false,
      },
      {
        name: '🖱️ Aplikasi Menu Klik Kanan Member (Apps Context Menus)',
        value:
          '• **User (Klik Kanan Member):** `Apps > Get Avatar`, `Apps > Lihat Info Member`, `Apps > Laporkan Member`\n' +
          '• **Pesan (Klik Kanan Pesan):** `Apps > Simpan ke DM`, `Apps > Kutip Pesan`, `Apps > Report Message`, `Apps > Jadikan Saran / Kritik`',
        inline: false,
      }
    );
  }

  return embed;
}

/**
 * 2. EMBED KHUSUS MEMBER BIASA
 */
function buildHelpMemberEmbed(client, guild, member) {
  return new EmbedBuilder()
    .setColor('#5865F2')
    .setAuthor({
      name: `PANDUAN KHUSUS MEMBER • ${guild.name.toUpperCase()}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle('👥 Direktori Perintah & Fitur Member Komunitas')
    .setThumbnail(client.user.displayAvatarURL({ dynamic: true, size: 256 }))
    .setDescription(
      `Seluruh perintah di bawah ini dapat digunakan secara **bebas oleh semua member** tanpa memerlukan izin khusus staf:\n`
    )
    .addFields(
      {
        name: '💰 1. Ekonomi Koin & Belanja Toko',
        value:
          '• `/daily` — Klaim koin harian gratis Anda setiap 24 jam sekali.\n' +
          '• `/balance [member]` — Cek saldo koin di dompet dan rekening bank Anda atau teman.\n' +
          '• `/shop` — Beli role kosmetik & item eksklusif di toko server.',
        inline: false,
      },
      {
        name: '🏆 2. Leveling, Misi Harian, & Prestasi',
        value:
          '• `/quests` — Papan misi harian, daily streak aktif, dan klaim hadiah koin & XP.\n' +
          '• `/profile [member]` — Kartu profil lengkap (Level, XP, Saldo Koin, Streak, Badges).\n' +
          '• `/badges [member]` — Galeri lencana kehormatan dan menu pasang lencana favorit.\n' +
          '• `/streak [leaderboard]` — Statistik daily streak pribadi atau leaderboard konsistensi server.\n' +
          '• `/rank [member]` — Tampilkan kartu Canvas grafis level, rank server, dan XP Anda.\n' +
          '• `/leaderboard [halaman]` — Papan peringkat member teraktif di server berdasarkan XP.',
        inline: false,
      },
      {
        name: '🎮 3. Arcade Mini-Games & Hiburan',
        value:
          '• `/game` — Buka hub mini-games arcade interaktif dengan pilihan game lengkap.\n' +
          '• `/blackjack <taruhan>` — Main kartu 21 melawan bot dealer berhadiah koin.\n' +
          '• `/tictactoe <lawan> [taruhan]` — Duel strategi papan 3x3 melawan teman.\n' +
          '• `/rps <pilihan> [lawan] [taruhan]` — Batu Gunting Kertas (Solo vs Bot / Duel PvP).\n' +
          '• `/slot <taruhan>` — Putar mesin slot kasino keberuntungan untuk melipatgandakan koin.\n' +
          '• `/trivia [kategori]` — Kuis asah otak pengetahuan umum interaktif berhadiah.',
        inline: false,
      },
      {
        name: '📩 4. Partisipasi Komunitas & Suara Warga',
        value:
          '• `/suggest` — Buka formulir untuk mengirim kritik & ide saran membangun untuk server.\n' +
          '• `/report` — Laporkan pelanggaran member atau isi pesan mencurigakan secara rahasia ke staf.\n' +
          '• `/poll <judul> <opsi1> <opsi2>...` — Buat pemungutan suara / polling opini komunitas.',
        inline: false,
      },
      {
        name: '🔍 5. Profil, Informasi, & Utilitas Pribadi',
        value:
          '• `/afk [alasan]` — Pasang status AFK otomatis (bot akan memberi tahu jika nama Anda di-mention).\n' +
          '• `/avatar [member]` — Unduh foto profil / avatar resolusi HD.\n' +
          '• `/userinfo [member]` — Rincian lengkap akun, tanggal pembuatan akun, join date, & roles.\n' +
          '• `/serverinfo` — Statistik lengkap server, total member, boost tier, dan pemilik.\n' +
          '• `/botinfo` — Cek spesifikasi sistem bot, uptime, latensi ping, dan konsumsi memori.\n' +
          '• `/gif <kata_kunci>` & `/tenor-panel` — Cari & pasang animasi GIF Tenor langsung di chat.\n' +
          '• `/ping` — Uji kecepatan latensi bot dan Discord WebSocket API.',
        inline: false,
      },
      {
        name: '🖱️ 6. Aplikasi Menu Klik Kanan Member',
        value:
          '• **Klik Kanan User:** `Apps > Get Avatar`, `Apps > Lihat Info Member`, `Apps > Laporkan Member`\n' +
          '• **Klik Kanan Pesan:** `Apps > Simpan ke DM`, `Apps > Kutip Pesan`, `Apps > Report Message`, `Apps > Jadikan Saran / Kritik`',
        inline: false,
      }
    )
    .setFooter({
      text: isStaffMember(member)
        ? `${guild.name} • Tekan tombol 'Khusus Admin' untuk panduan staf`
        : `${guild.name} • Pilih kategori lain pada menu di bawah`,
      iconURL: client.user.displayAvatarURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();
}

/**
 * 3. EMBED KHUSUS ADMIN & STAF
 */
function buildHelpAdminEmbed(client, guild, member) {
  const isStaff = isStaffMember(member);
  const note = isStaff
    ? '✅ *Identitas terverifikasi sebagai Staf Server.*'
    : '⚠️ *Anda saat ini melihat panduan ini sebagai member umum (hanya staf berwenang yang dapat mengeksekusi perintah di bawah).*';

  return new EmbedBuilder()
    .setColor('#ED4245')
    .setAuthor({
      name: `PANDUAN ADMINISTRASI & STAF • ${guild.name.toUpperCase()}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle('👑 Direktori Perintah Khusus Admin & Moderator')
    .setThumbnail(client.user.displayAvatarURL({ dynamic: true, size: 256 }))
    .setDescription(
      `Panduan komprehensif bagi Admin & Staf untuk mengelola keamanan, sanksi moderasi, audit log, persidangan, dan konfigurasi bot:\n${note}\n`
    )
    .addFields(
      {
        name: '🛡️ 1. Moderasi, Disiplin, & Sanksi Member',
        value:
          '• `/mod ban <target> [alasan] [hapus_hari]` — Ban permanen member dari server *(Izin: Ban Members)*\n' +
          '• `/mod unban <user_id> [alasan]` — Buka blokir member berdasarkan User ID *(Izin: Ban Members)*\n' +
          '• `/mod kick <target> [alasan]` — Keluarkan member dari server dengan notifikasi DM *(Izin: Kick Members)*\n' +
          '• `/mod timeout <target> <durasi> [alasan]` — Mute / isolasi chat & voice member *(Izin: Moderate Members)*\n' +
          '• `/mod untimeout <target> [alasan]` — Cabut masa timeout member lebih awal *(Izin: Moderate Members)*\n' +
          '• `/mod warn <add|list|remove>` — Sistem peringatan resmi pelanggaran member *(Izin: Moderate Members)*\n' +
          '• `/mod clear <jumlah> [target]` — Hapus 1-100 pesan sekaligus dengan filter target *(Izin: Manage Messages)*\n' +
          '• `/mod slowmode <detik> [saluran]` — Atur jeda waktu pengiriman pesan di chat *(Izin: Manage Channels)*\n' +
          '• `/mod lockdown [saluran] [alasan]` & `/mod unlock` — Kunci/buka darurat saluran chat *(Izin: Manage Channels)*',
        inline: false,
      },
      {
        name: '🔒 2. Pertahanan Siber, Keamanan, & Izin',
        value:
          '• `/security antinuke <panel|panic_on|panic_off|whitelist>` — Pusat anti-nuke & panic lockdown *(Admin)*\n' +
          '• `/security restricted <role_admin|role_mod|...>` — Pengaturan role admin/mod & guard akses *(Admin)*\n' +
          '• `/security permissions <panel|audit|snapshot|autofix>` — Audit izin role & karantina @everyone *(Admin)*\n' +
          '• `/security filters <anti_invite|anti_spam|anti_raid>` — Filter automod pelindung chat *(Manage Server)*\n' +
          '• `/security logs <moderasi|pesan|masuk|keluar|voice...>` — Setup saluran audit log terpisah *(Manage Server)*',
        inline: false,
      },
      {
        name: '⚙️ 3. Verifikasi Member & Setup Server',
        value:
          '• `/verify setup [channel] [role] [mode]` — Pasang panel verifikasi modal/captcha *(Manage Server)*\n' +
          '• `/verify settings` — Konfigurasi lengkap trust score, batas usia akun, & antrean staf *(Manage Server)*\n' +
          '• `/verify analytics` — Dashboard analitik rasio kelulusan & deteksi alt-account *(Moderate Members)*\n' +
          '• `/setup <dashboard|welcome|leave|ticket|voice|stats|reactionrole|report|suggestion|level|games>` — Pusat navigasi setup seluruh fitur bot *(Admin)*',
        inline: false,
      },
      {
        name: '🎛️ 4. Administrasi Ekonomi, Leveling, & Peran',
        value:
          '• `/eco <tambah-koin|kurangi-koin|tambah-barang>` — Sesuaikan saldo koin & item toko *(Admin)*\n' +
          '• `/level <tambah-xp|kurangi-xp|set-level|reset-member|reset-server>` — Kelola XP & peringkat *(Manage Server)*\n' +
          '• `/role <add|remove> <target> <role>` — Berikan atau cabut role member langsung *(Izin: Manage Roles)*\n' +
          '• `/manage-channel` & `/manage-category` — Buat & kelola saluran/kategori server *(Izin: Manage Channels)*\n' +
          '• `/judge <open|list|record|cancel>` — Tribunal persidangan kasus pelanggaran *(Moderate Members)*',
        inline: false,
      },
      {
        name: '⚖️ 5. Tribunal Sidang Pengadilan Komunitas',
        value:
          '• `/judge open <terdakwa> <tuduhan> [denda] [durasi]` — Gelar sidang terbuka dengan voting dewan juri *(Moderate Members)*\n' +
          '• `/judge list` — Pantau seluruh sidang perkara yang sedang aktif di server *(Moderate Members)*\n' +
          '• `/judge record <member>` — Periksa buku rekam jejak kriminal & riwayat vonis member *(Moderate Members)*\n' +
          '• `/judge cancel <id_sidang> [alasan]` — Terbitkan SP3 untuk membatalkan perkara *(Moderate Members)*\n' +
          '• `/reports <list|view|stats>` — Investigasi kasus pengaduan pelanggaran *(Moderate Members)*\n' +
          '• `/suggestions <list|review|stats|broadcast>` — Evaluasi & broadcast usulan warga *(Manage Server)*',
        inline: false,
      },
      {
        name: '📢 6. Publikasi, Studio Embed, & Maintenance',
        value:
          '• `/announcement` — Form wizard siaran pengumuman embed resmi *(Mention Everyone)*\n' +
          '• `/giveaway <create|end|reroll>` — Undian giveaway otomatis berhadiah *(Manage Server)*\n' +
          '• `/embed` & `/embed-builder` — Studio visual pembuat pesan embed interaktif *(Manage Messages)*\n' +
          '• `/activity` — Konfigurasi status online & aktivitas bot di server *(Admin)*\n' +
          '• `/backup` — Snapshot cadangan database server ke format JSON *(Admin)*\n' +
          '• `/restart` — Simpan data cache & restart proses bot secara aman *(Admin)*\n' +
          '• **Apps Klik Kanan Staf:** `Peringatkan Member`, `Timeout Member`, `Edit Embed Message`',
        inline: false,
      }
    )
    .setFooter({
      text: `${guild.name} • Seluruh aksi staf dicatat secara real-time di audit logs`,
      iconURL: client.user.displayAvatarURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();
}

/**
 * 4. EMBED DETAIL PER KATEGORI
 */
function buildHelpCategoryEmbed(client, guild, categoryKey, member) {
  const cleanKey = String(categoryKey || '').replace(/^help_/, '').toLowerCase();
  const isStaff = isStaffMember(member);

  const baseEmbed = new EmbedBuilder()
    .setColor(botConfig.colors.primary)
    .setThumbnail(client.user.displayAvatarURL({ dynamic: true, size: 256 }))
    .setFooter({
      text: `${guild.name} • Gunakan tombol atau menu di bawah untuk berpindah panduan`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();

  if (cleanKey === 'moderation') {
    return baseEmbed
      .setColor('#ED4245')
      .setAuthor({
        name: `PANDUAN MODERASI • ${guild.name.toUpperCase()}`,
        iconURL: guild.iconURL({ dynamic: true }) || undefined,
      })
      .setTitle('🛡️ Direktori Perintah Moderasi & Keamanan Server')
      .setDescription(
        'Seluruh tindakan disiplin staf tersimpan ke dalam riwayat audit log server secara real-time.\n' +
        (isStaff ? '✅ *Akses Staf Terverifikasi*' : '⚠️ *Khusus staf dengan izin moderasi terkait*')
      )
      .addFields(
        {
          name: '🔨 `/mod ban <target> [alasan] [hapus_pesan_hari]`',
          value: 'Blokir member permanen dan bersihkan riwayat chat (0-7 hari). *(Izin: Ban Members)*',
        },
        {
          name: '🔓 `/mod unban <user_id> [alasan]`',
          value: 'Buka pemblokiran member menggunakan User ID. *(Izin: Ban Members)*',
        },
        {
          name: '👢 `/mod kick <target> [alasan]`',
          value: 'Keluarkan member dari server dengan notifikasi DM. *(Izin: Kick Members)*',
        },
        {
          name: '⏳ `/mod timeout <target> <durasi> [alasan]` & `/mod untimeout`',
          value: 'Isolasi / mute chat & voice member (60s - 1 minggu) atau cabut lebih awal. *(Izin: Moderate Members)*',
        },
        {
          name: '⚠️ `/mod warn <add|list|remove>`',
          value: 'Sistem peringatan resmi pelanggaran etika member server. *(Izin: Moderate Members)*',
        },
        {
          name: '🧹 `/mod clear <jumlah> [target]`',
          value: 'Hapus massal 1-100 pesan sekaligus dengan filter target pengirim. *(Izin: Manage Messages)*',
        },
        {
          name: '⏱️ `/mod slowmode <detik> [saluran]`',
          value: 'Atur jeda waktu pengiriman pesan pada saluran chat. *(Izin: Manage Channels)*',
        },
        {
          name: '🔒 `/mod lockdown` & `/mod unlock`',
          value: 'Kunci darurat saluran dari pengiriman pesan dan buka kembali saat aman. *(Izin: Manage Channels)*',
        },
        {
          name: '🎭 `/role <add|remove> <target> <role>`',
          value: 'Berikan atau cabut role member secara langsung. *(Izin: Manage Roles)*',
        },
        {
          name: '⚖️ `/judge <open|list|record|cancel>`',
          value: 'Tribunal pengadilan terbuka: sidang perkara, voting dewan juri, saksi, vonis hakim, & catatan kriminal. *(Izin: Moderate Members)*',
        },
        {
          name: '📋 `/reports <list|view|stats>`',
          value: 'Dashboard investigasi & penanganan laporan pengaduan pelanggaran. *(Izin: Moderate Members)*',
        },
        {
          name: '💡 `/suggestions <list|review|stats|broadcast|delete>`',
          value: 'Panel moderasi review usulan ide & kritik warga server. *(Izin: Manage Server)*',
        }
      );
  }

  if (cleanKey === 'setup') {
    return baseEmbed
      .setColor('#5865F2')
      .setAuthor({
        name: `PANDUAN SETUP • ${guild.name.toUpperCase()}`,
        iconURL: guild.iconURL({ dynamic: true }) || undefined,
      })
      .setTitle('⚙️ Konfigurasi & Panel Kontrol Setup Bot')
      .setDescription(
        'Gunakan perintah ini untuk mengatur modul otomatisasi bot di server Anda.\n' +
        (isStaff ? '✅ *Akses Staf Terverifikasi*' : '⚠️ *Hanya dapat dikonfigurasi oleh Administrator / Pengelola Server*')
      )
      .addFields(
        {
          name: '🎛️ `/setup <dashboard|welcome|leave|ticket|voice|stats|reactionrole|report|suggestion|level|games>`',
          value: 'Pusat kontrol navigasi setup untuk seluruh fitur server (tiket, welcome, voice, stats, laporan, saran, leveling, games). *(Administrator)*',
        },
        {
          name: '🛡️ `/verify <setup|settings|analytics>`',
          value: 'Pasang & atur sistem verifikasi member (Image Captcha, Emoji, Math, Text, Direct, Rules, Review Staf) & Analitik. *(Manage Server)*',
        },
        {
          name: '🚨 `/security <antinuke|restricted|permissions|filters|logs>`',
          value: 'Pusat pertahanan Anti-Nuke, Emergency Panic Shield, Restricted Guard, audit permissions, dan audit log terpadu. *(Administrator)*',
        },
        {
          name: '💰 `/eco <balance|daily|shop|tambah-koin|kurangi-koin|tambah-barang>`',
          value: 'Sistem ekonomi koin server, hadiah harian, toko server, dan pengelolaan saldo member. *(Semua / Admin)*',
        },
        {
          name: '⭐ `/level <rank|leaderboard|tambah-xp|kurangi-xp|set-level|reset>`',
          value: 'Kartu peringkat profil Canvas, papan peringkat, dan manajemen level/XP member. *(Semua / Manage Server)*',
        },
        {
          name: 'ℹ️ `/info <server|user|bot|avatar|ping>`',
          value: 'Pusat informasi server, profil pengguna, avatar & banner preview, statistik host bot, dan latensi API. *(Semua Member)*',
        }
      );
  }

  if (cleanKey === 'economy') {
    return baseEmbed
      .setColor('#FEE75C')
      .setAuthor({
        name: `PANDUAN EKONOMI • ${guild.name.toUpperCase()}`,
        iconURL: guild.iconURL({ dynamic: true }) || undefined,
      })
      .setTitle('💰 Direktori Sistem Ekonomi, Koin, & Toko')
      .setDescription(
        'Sistem ekonomi virtual server untuk mengumpulkan koin, bertransaksi, dan belanja hadiah eksklusif.'
      )
      .addFields(
        {
          name: '🎁 `/daily`',
          value: 'Klaim gaji koin harian gratis Anda setiap 24 jam sekali.',
        },
        {
          name: '💳 `/balance [member]`',
          value: 'Cek saldo koin di dompet dan rekening bank Anda atau pengguna lain.',
        },
        {
          name: '🛍️ `/shop`',
          value: 'Beli role kosmetik eksklusif dan item server menggunakan koin yang dikumpulkan.',
        },
        {
          name: '👑 `/admin-eco <add|remove|set> <target> <kategori> <jumlah>`',
          value: '*(Admin)* Tambah, potong, atau sesuaikan saldo koin dompet & bank member.',
        },
        {
          name: '👑 `/setup-shop <add|remove|list>`',
          value: '*(Admin)* Daftarkan item atau role baru ke dalam katalog toko server.',
        }
      );
  }

  if (cleanKey === 'games') {
    return baseEmbed
      .setColor('#57F287')
      .setAuthor({
        name: `PANDUAN GAMES • ${guild.name.toUpperCase()}`,
        iconURL: guild.iconURL({ dynamic: true }) || undefined,
      })
      .setTitle('🎮 Arcade & Mini-Games Interaktif')
      .setDescription(
        'Mainkan mini-games seru langsung di Discord, raih skor tertinggi, dan dapatkan hadiah koin!'
      )
      .addFields(
        {
          name: '🕹️ `/game`',
          value: 'Buka menu utama Arcade Hub interaktif dengan pilihan game lengkap.',
        },
        {
          name: '🃏 `/blackjack [taruhan]`',
          value: 'Main kartu 21 melawan dealer bot dengan pilihan tombol Hit, Stand, dan Double.',
        },
        {
          name: '❌ `/tictactoe <lawan> [taruhan]`',
          value: 'Tantang teman dalam duel strategi papan 3x3 dengan taruhan koin opsional.',
        },
        {
          name: '🎰 `/slot [taruhan]`',
          value: 'Putar mesin slot kasino 3-gulungan keberuntungan berhadiah jackpot koin besar.',
        },
        {
          name: '✊ `/rps [pilihan] [lawan] [taruhan]`',
          value: 'Batu Gunting Kertas interaktif solo melawan bot atau duel tanding antar member.',
        },
        {
          name: '🧠 `/trivia [kategori] [kesulitan]`',
          value: 'Kuis asah otak dengan berbagai kategori pengetahuan umum dan skor cepat.',
        }
      );
  }

  if (cleanKey === 'community') {
    return baseEmbed
      .setColor('#9B59B6')
      .setAuthor({
        name: `PANDUAN KOMUNITAS • ${guild.name.toUpperCase()}`,
        iconURL: guild.iconURL({ dynamic: true }) || undefined,
      })
      .setTitle('📩 Layanan Komunitas & Partisipasi Warga')
      .setDescription(
        'Fasilitas interaksi warga server untuk menyampaikan gagasan, pelaporan, dan aspirasi.'
      )
      .addFields(
        {
          name: '💡 `/suggest <buat|form|list|view|my|batalkan>`',
          value: 'Kirimkan ide/kritik membangun (dukungan upload gambar & mode anonim), dan pantau voting warga.',
        },
        {
          name: '🚨 `/report <user|pesan|form>`',
          value: 'Laporkan pelanggaran member atau isi pesan mencurigakan secara rahasia ke staf server.',
        },
        {
          name: '📊 `/poll <pertanyaan> <opsi_a> <opsi_b> [opsi_c] [opsi_d] [channel]`',
          value: 'Buka jajak pendapat interaktif real-time dengan tombol voting dan progress bar dinamis.',
        },
        {
          name: '🎁 `/giveaway <create|end|reroll>`',
          value: '*(Staf)* Selenggarakan undian berhadiah dengan timer otomatis dan sistem reroll transparan.',
        },
        {
          name: '📢 `/announcement`',
          value: '*(Staf)* Wizard pembuatan siaran pengumuman resmi server berformat embed cantik.',
        }
      );
  }

  if (cleanKey === 'utility') {
    return baseEmbed
      .setColor('#1ABC9C')
      .setAuthor({
        name: `PANDUAN UTILITAS • ${guild.name.toUpperCase()}`,
        iconURL: guild.iconURL({ dynamic: true }) || undefined,
      })
      .setTitle('🔍 Informasi, Live Studio, & Utilitas Server')
      .setDescription(
        'Perangkat bantu lengkap untuk informasi akun, server, pembuatan pesan embed, dan perawatan.'
      )
      .addFields(
        {
          name: '🎨 `/embed` & `/embed-builder`',
          value: 'Live Embed Studio 2.0: buat embed, edit pesan lama, preset server, URL buttons, & import JSON. *(Manage Messages)*',
        },
        {
          name: '📜 `/quests` & 👤 `/profile [member]`',
          value: 'Papan misi harian berhadiah koin & XP, serta kartu profil komprehensif member.',
        },
        {
          name: '🏅 `/badges [member]` & 🔥 `/streak [leaderboard]`',
          value: 'Galeri lencana prestasi profil dan papan peringkat daily streak konsistensi member.',
        },
        {
          name: '👑 `/quest-admin <give-badge|reset-daily|set-streak>`',
          value: '*(Admin)* Anugerahkan lencana prestasi khusus, atur streak, atau reset misi harian member.',
        },
        {
          name: '🏆 `/rank [member]` & `/leaderboard`',
          value: 'Lihat kartu Canvas grafis level & XP Anda serta papan peringkat member teraktif.',
        },
        {
          name: '💤 `/afk [alasan]`',
          value: 'Pasang status AFK otomatis; bot akan memberitahu member lain jika Anda di-mention di chat.',
        },
        {
          name: '🖼️ `/avatar [target]`',
          value: 'Lihat dan unduh foto avatar server, avatar global, atau banner pengguna resolusi tinggi.',
        },
        {
          name: '👤 `/userinfo [target]` & 🌐 `/serverinfo`',
          value: 'Rincian lengkap identitas akun Discord atau statistik lengkap server Anda.',
        },
        {
          name: '🤖 `/botinfo` & 🏓 `/ping`',
          value: 'Statistik latensi bot, uptime sistem, pemakaian memori RAM, dan Web Dashboard.',
        },
        {
          name: '🎬 `/gif <kata_kunci>` & `/tenor-panel`',
          value: 'Cari dan kirim animasi GIF lucu Tenor langsung ke saluran obrolan.',
        },
        {
          name: '📦 `/backup` & 🔄 `/restart`',
          value: '*(Admin)* Buat cadangan arsip database ke format JSON dan restart proses bot secara aman.',
        }
      );
  }

  // Proteksi jika non-staff meminta kategori admin secara paksa
  if (['moderation', 'setup'].includes(cleanKey) && !isStaff) {
    return buildHelpMemberEmbed(client, guild, member);
  }

  // Fallback ke Beranda jika tidak cocok
  return buildHelpHomeEmbed(client, guild, member);
}

/**
 * 5. TOMBOL NAVIGASI CEPAT (HOME, MEMBER, ADMIN)
 */
function buildHelpNavButtons(currentTab = 'home', isStaff = false) {
  const components = [
    new ButtonBuilder()
      .setCustomId('help_nav_home')
      .setLabel('Beranda')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🏠')
      .setDisabled(currentTab === 'home'),
    new ButtonBuilder()
      .setCustomId('help_nav_member')
      .setLabel('Khusus Member Biasa')
      .setStyle(ButtonStyle.Success)
      .setEmoji('👥')
      .setDisabled(currentTab === 'member'),
  ];

  if (isStaff) {
    components.push(
      new ButtonBuilder()
        .setCustomId('help_nav_admin')
        .setLabel('Khusus Admin & Staf')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('👑')
        .setDisabled(currentTab === 'admin')
    );
  }

  return new ActionRowBuilder().addComponents(components);
}

/**
 * 6. DROPDOWN SELECT MENU KATEGORI
 */
function buildHelpSelectMenu(isStaff = false) {
  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('help_category_select')
    .setPlaceholder('📂 Pilih Kategori Panduan Spesifik...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Beranda & Ringkasan')
        .setValue('help_home')
        .setDescription('Kembali ke ringkasan utama pusat bantuan')
        .setEmoji('🏠'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Khusus Member Biasa')
        .setValue('help_member_all')
        .setDescription('Seluruh fitur & perintah publik tanpa izin khusus')
        .setEmoji('👥')
    );

  if (isStaff) {
    selectMenu.addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Khusus Admin & Staf')
        .setValue('help_admin_all')
        .setDescription('Seluruh fitur moderasi, setup, sidang, & sistem staf')
        .setEmoji('👑'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Moderasi & Keamanan')
        .setValue('help_moderation')
        .setDescription('Perintah sanksi, ban, timeout, lockdown, dan keamanan')
        .setEmoji('🛡️'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Konfigurasi & Setup Bot')
        .setValue('help_setup')
        .setDescription('Panel verifikasi, tiket, welcome card, log audit')
        .setEmoji('⚙️')
    );
  }

  selectMenu.addOptions(
    new StringSelectMenuOptionBuilder()
      .setLabel('Ekonomi, Koin, & Toko')
      .setValue('help_economy')
      .setDescription('Perintah /daily, /balance, /shop, dan pasar koin')
      .setEmoji('💰'),
    new StringSelectMenuOptionBuilder()
      .setLabel('Arcade & Mini-Games')
      .setValue('help_games')
      .setDescription('Permainan interaktif solo dan duel PvP di chat')
      .setEmoji('🎮'),
    new StringSelectMenuOptionBuilder()
      .setLabel('Layanan Komunitas')
      .setValue('help_community')
      .setDescription('Kritik & saran, tiket bantuan, polling, & giveaway')
      .setEmoji('📩'),
    new StringSelectMenuOptionBuilder()
      .setLabel('Informasi & Utilitas')
      .setValue('help_utility')
      .setDescription('Statistik bot, info server/user, avatar, & status AFK')
      .setEmoji('🔍')
  );

  return new ActionRowBuilder().addComponents(selectMenu);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Menampilkan pusat panduan resmi seluruh fitur dan perintah bot')
    .addStringOption(opt =>
      opt
        .setName('kategori')
        .setDescription('Pilih kategori panduan spesifik yang ingin dibuka')
        .setRequired(false)
        .addChoices(
          { name: '🏠 Beranda & Ringkasan Umum', value: 'home' },
          { name: '👥 Khusus Member Biasa (Fitur Publik)', value: 'member' },
          { name: '👑 Khusus Admin & Staf (Manajemen Server)', value: 'admin' },
          { name: '🛡️ Moderasi & Keamanan Server', value: 'moderation' },
          { name: '⚙️ Konfigurasi & Panel Setup Bot', value: 'setup' },
          { name: '💰 Ekonomi, Koin, & Toko Server', value: 'economy' },
          { name: '🎮 Arcade & Mini-Games', value: 'games' },
          { name: '📩 Layanan Komunitas (Saran, Tiket, Poll)', value: 'community' },
          { name: '🔍 Informasi & Utilitas Umum', value: 'utility' }
        )
    ),

  async execute(interaction, client) {
    const category = interaction.options.getString('kategori') || 'home';
    const guild = interaction.guild;
    const member = interaction.member;
    const isStaff = isStaffMember(member);

    // Proteksi Keamanan: Blokir jika non-staff mencoba mengakses kategori admin
    if (['admin', 'moderation', 'setup'].includes(category) && !isStaff) {
      return interaction.reply({
        content: '❌ **Akses Ditolak:** Anda tidak memiliki izin untuk mengakses panduan khusus Admin & Staf Server.',
        ephemeral: true,
      });
    }

    let embed;
    let currentTab = 'home';

    if (category === 'member') {
      embed = buildHelpMemberEmbed(client, guild, member);
      currentTab = 'member';
    } else if (category === 'admin') {
      embed = buildHelpAdminEmbed(client, guild, member);
      currentTab = 'admin';
    } else if (['moderation', 'setup'].includes(category)) {
      embed = buildHelpCategoryEmbed(client, guild, category, member);
      currentTab = 'admin';
    } else if (['economy', 'games', 'community', 'utility'].includes(category)) {
      embed = buildHelpCategoryEmbed(client, guild, category, member);
      currentTab = 'member';
    } else {
      embed = buildHelpHomeEmbed(client, guild, member);
      currentTab = 'home';
    }

    const navRow = buildHelpNavButtons(currentTab, isStaff);
    const selectRow = buildHelpSelectMenu(isStaff);

    return interaction.reply({
      embeds: [embed],
      components: [navRow, selectRow],
    });
  },

  isStaffMember,
  buildHelpHomeEmbed,
  buildHelpMemberEmbed,
  buildHelpAdminEmbed,
  buildHelpCategoryEmbed,
  buildHelpNavButtons,
  buildHelpSelectMenu,
};
