const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const botConfig = require('../../config.json');

/**
 * Direktori Terpusat Seluruh Command Aktif (Sinkron dengan 48 Slash Commands + 10 Context Menus)
 */
const HELP_CATEGORIES = {
  games_eco: {
    key: 'games_eco',
    label: 'Hiburan, Arcade & Ekonomi',
    emoji: '🎮',
    color: '#F43F5E',
    staffOnly: false,
    shortDesc: 'Mini-game arcade, sambung kata, koin, toko, level & quest',
    commands: [
      { name: 'game', usage: '/game <hub|blackjack|tictactoe|slot|rps|trivia|tebakangka|coinflip|daily|leaderboard|profile>', desc: 'Pusat Arcade & 7 mini-game interaktif berhadiah koin.' },
      { name: 'wordchain', usage: '/wordchain <start|stop|stats>', desc: 'Game multiplayer Sambung Kata berantai dengan combo & rekor server.' },
      { name: 'eco', usage: '/eco <menu|balance|daily|weekly|work|transfer|deposit|withdraw|shop|buy|inventory|use|leaderboard|history>', desc: 'Sistem ekonomi koin lengkap, bank, transfer, & toko server.' },
      { name: 'level', usage: '/level <menu|rank|leaderboard>', desc: 'Cek kartu rank XP, level, dan papan peringkat keaktifan server.' },
      { name: 'quests', usage: '/quests', desc: 'Lihat & klaim misi harian/mingguan berhadiah koin & XP.' },
      { name: 'profile', usage: '/profile [user]', desc: 'Tampilkan kartu profil komunitas, level, ekonomi, & pencapaian.' },
      { name: 'badges', usage: '/badges', desc: 'Lihat koleksi lencana (badge) prestasi milikmu.' },
      { name: 'streak', usage: '/streak', desc: 'Cek catatan login/aktivitas harian beruntun (streak).' },
    ],
  },
  community: {
    key: 'community',
    label: 'Komunitas, Menfess & Utilitas',
    emoji: '💬',
    color: '#38BDF8',
    staffOnly: false,
    shortDesc: 'Menfess anonim, saran, pengingat, AFK, tiket, voice, & info',
    commands: [
      { name: 'confess', usage: '/confess pesan:<isi> [kategori] [gambar]', desc: 'Kirim pesan Menfess / Confession 100% anonim (bisa dibalas di Thread).' },
      { name: 'suggest', usage: '/suggest <buat|form|list|view|my|batalkan>', desc: 'Kirim saran & kritik server dengan voting, milestone populer, & hadiah.' },
      { name: 'remind', usage: '/remind <buat|daftar|hapus|jadwal|jadwal_daftar>', desc: 'Buat pengingat pribadi (DM/channel) atau pesan terjadwal rutin.' },
      { name: 'info', usage: '/info <menu|server|user|bot|avatar|ping>', desc: 'Cek info server, profil member, avatar HD, status bot, & ping.' },
      { name: 'afk', usage: '/afk [alasan]', desc: 'Aktifkan status AFK dengan ringkasan otomatis siapa saja yang me-mention kamu.' },
      { name: 'ticket', usage: '/ticket <panel|claim|unclaim|close|reopen|add|remove|transcript|stats|cleanup|config>', desc: 'Layanan tiket bantuan pribadi & manajemen tiket staf.' },
      { name: 'voice', usage: '/voice <lock|unlock|limit|rename|claim|permit|reject|transfer|info>', desc: 'Kelola room Temp Voice pribadi (kunci, limit, rename, izin).' },
      { name: 'poll', usage: '/poll', desc: 'Buat jajak pendapat / voting cepat interaktif.' },
      { name: 'report', usage: '/report <user|pesan|form>', desc: 'Laporkan pelanggaran member atau pesan bermasalah ke staf.' },
      { name: 'gif', usage: '/gif <cari|trending|reaksi|panel>', desc: 'Cari dan kirim GIF reaksi keren dari Tenor.' },
      { name: 'faq', usage: '/faq <search|list|add|delete>', desc: 'Cari jawaban cepat dari daftar FAQ server.' },
      { name: 'menu', usage: '/menu', desc: 'Buka menu pintasan interaktif semua fitur utama bot.' },
    ],
  },
  apps: {
    key: 'apps',
    label: 'Menu Klik Kanan (Apps)',
    emoji: '🖱️',
    color: '#A855F7',
    staffOnly: false,
    shortDesc: 'Aksi cepat tanpa mengetik — cukup klik kanan pesan atau profil user',
    commands: [
      { name: 'Get Avatar', usage: 'Klik Kanan User → Apps → Get Avatar', desc: 'Ambil foto profil HD milik member secara instan.' },
      { name: 'Lihat Info Member', usage: 'Klik Kanan User → Apps → Lihat Info Member', desc: 'Tampilkan detail akun, tanggal join, dan role member.' },
      { name: 'Laporkan Member', usage: 'Klik Kanan User → Apps → Laporkan Member', desc: 'Buka form laporan cepat untuk member tersebut.' },
      { name: 'Simpan ke DM', usage: 'Klik Kanan Pesan → Apps → Simpan ke DM', desc: 'Bookmark pesan penting langsung ke DM kamu.' },
      { name: 'Kutip Pesan', usage: 'Klik Kanan Pesan → Apps → Kutip Pesan', desc: 'Ubah pesan menjadi kartu kutipan rapi.' },
      { name: 'Report Message', usage: 'Klik Kanan Pesan → Apps → Report Message', desc: 'Laporkan pesan pelanggaran beserta link bukti ke staf.' },
      { name: 'Jadikan Saran / Kritik', usage: 'Klik Kanan Pesan → Apps → Jadikan Saran / Kritik', desc: 'Konversi ide bagus di chat menjadi entri Saran resmi.' },
      { name: 'Peringatkan Member (Staf)', usage: 'Klik Kanan User → Apps → Peringatkan Member', desc: '[Staf] Berikan warning resmi ke member secara instan.' },
      { name: 'Timeout Member (Staf)', usage: 'Klik Kanan User → Apps → Timeout Member', desc: '[Staf] Berikan timeout cepat ke member pelanggar.' },
      { name: 'Edit Embed Message (Staf)', usage: 'Klik Kanan Pesan Bot → Apps → Edit Embed Message', desc: '[Staf] Edit pesan embed bot secara langsung.' },
    ],
  },
  moderation: {
    key: 'moderation',
    label: 'Moderasi & Keamanan',
    emoji: '🛡️',
    color: '#EF4444',
    staffOnly: true,
    shortDesc: 'Moderasi terpadu, Anti-Nuke, Anti-Raid, Verifikasi Ketat, & Sidang',
    commands: [
      { name: 'mod', usage: '/mod <menu|ban|unban|kick|timeout|untimeout|warn|clear|purge|slowmode|lockdown|unlock|case|history|appeal|modlog|config>', desc: 'Pusat komando moderasi lengkap dengan penomoran Case & sistem banding.' },
      { name: 'security', usage: '/security <menu|antinuke|restricted|permissions|filters|logs>', desc: 'Panel Anti-Nuke, AutoMod (Phishing, Spam, Badwords, Raid), Audit Log & Izin.' },
      { name: 'verify', usage: '/verify <menu|setup|settings|analytics>', desc: 'Verifikasi 2.0 (Captcha, Math, Emoji, Strict Step-Up & Raid Gate).' },
      { name: 'judge', usage: '/judge <open|list|record|cancel>', desc: 'Sistem Sidang Pengadilan Rakyat interaktif dengan voting & vonis.' },
      { name: 'reports', usage: '/reports <list|view|stats>', desc: 'Kelola antrean laporan pelanggaran masuk dari member.' },
      { name: 'suggestions', usage: '/suggestions <list|review|stats|broadcast|delete>', desc: 'Tinjau, terima, rilis, atau kelola saran & kritik komunitas.' },
      { name: 'role', usage: '/role <add|remove>', desc: 'Tambahkan atau cabut role member dengan pengecekan hierarki aman.' },
      { name: 'protect', usage: '/protect <menu>', desc: 'Panel perlindungan cepat & kontrol darurat server.' },
    ],
  },
  setup: {
    key: 'setup',
    label: 'Setup Cepat & Pengaturan Server',
    emoji: '⚙️',
    color: '#10B981',
    staffOnly: true,
    shortDesc: 'Quick Setup 1-Klik, Setup Modul, Starboard, Chat Drop, Menfess, & Sticky',
    commands: [
      { name: 'quick-setup', usage: '/quick-setup [preset]', desc: '⭐ Wizard 1-Klik untuk setup server baru maupun konfigurasi cepat bot!' },
      { name: 'setup', usage: '/setup <menu|dashboard|welcome|leave|ticket|voice|reactionrole|report|suggestion|level|games>', desc: 'Dashboard pengaturan lengkap seluruh modul inti server.' },
      { name: 'setup-confession', usage: '/setup-confession <set|panel|off|ban|unban|status>', desc: 'Atur channel Menfess Anonim, log rahasia staf, & blokir pelaku.' },
      { name: 'setup-starboard', usage: '/setup-starboard <set|off|status>', desc: 'Atur papan sorotan pesan populer (Starboard ⭐).' },
      { name: 'setup-chatdrop', usage: '/setup-chatdrop <on|off|spawn|status>', desc: 'Atur event Random Chat Drop (peti harta karun acak di chat).' },
      { name: 'sticky', usage: '/sticky <set|off|status>', desc: 'Pasang Sticky Message yang selalu menempel di paling bawah channel.' },
      { name: 'reactionrole', usage: '/reactionrole <setup|quick|list|edit|add|remove|delete|attach|audit|clean>', desc: 'Buat & kelola panel Reaction Roles (Tombol, Dropdown, & Emoji).' },
      { name: 'manage-channel', usage: '/manage-channel', desc: 'Kelola channel (lock, nuke, slowmode, edit izin) secara cepat.' },
      { name: 'manage-category', usage: '/manage-category', desc: 'Kunci/buka massal seluruh channel dalam satu kategori.' },
      { name: 'socialembed', usage: '/socialembed <status|toggle|platform|limits|channel>', desc: 'Atur auto-embed video/post TikTok, Instagram, X/Twitter, Reddit, & YouTube.' },
      { name: 'webhook', usage: '/webhook <add|list|remove|test|history|github|rss>', desc: 'Integrasi Webhook, notifikasi GitHub, dan feed RSS otomatis.' },
    ],
  },
  admin_tools: {
    key: 'admin_tools',
    label: 'Event, Studio & Maintenance',
    emoji: '📢',
    color: '#F59E0B',
    staffOnly: true,
    shortDesc: 'Pengumuman, Giveaway, Embed Studio, Admin Ekonomi/Level, Backup & Restart',
    commands: [
      { name: 'announcement', usage: '/announcement', desc: 'Wizard pembuatan pengumuman resmi dengan embed estetik.' },
      { name: 'giveaway', usage: '/giveaway', desc: 'Buat, akhiri, atau reroll undian giveaway otomatis berhadiah.' },
      { name: 'embed-studio', usage: '/embed-studio <studio|edit|buat|template|presets|json|panduan>', desc: 'Studio visual pembuat & editor pesan embed interaktif.' },
      { name: 'eco-admin', usage: '/eco-admin <menu|tambah-koin|kurangi-koin|tambah-barang|hapus-barang|riwayat-ledger>', desc: 'Kelola saldo koin member, item toko, & audit transaksi.' },
      { name: 'level-admin', usage: '/level-admin <menu|tambah-xp|kurangi-xp|set-level|reset-member|reset-server>', desc: 'Kelola XP dan level member atau reset musiman.' },
      { name: 'quest-admin', usage: '/quest-admin <give-badge|reset-daily|set-streak>', desc: 'Berikan badge eksklusif, reset quest harian, atau atur streak.' },
      { name: 'backup', usage: '/backup <export|status|verify|validate|restore>', desc: 'Cadangkan, verifikasi, atau pulihkan database & konfigurasi server.' },
      { name: 'restart', usage: '/restart', desc: 'Simpan semua cache ke disk dan restart bot secara aman.' },
    ],
  },
};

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

function getAllSearchableCommands(isStaff) {
  const results = [];
  for (const cat of Object.values(HELP_CATEGORIES)) {
    if (cat.staffOnly && !isStaff) continue;
    for (const cmd of cat.commands) {
      results.push({ ...cmd, category: cat });
    }
  }
  return results;
}

function buildHelpHomeEmbed(client, guild, member) {
  const isStaff = isStaffMember(member);
  const totalCmds = client?.commands?.size || 58;

  const embed = new EmbedBuilder()
    .setColor(botConfig.colors?.primary || '#5865F2')
    .setAuthor({
      name: `PUSAT BANTUAN • ${guild.name.toUpperCase()}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(`✨ Panduan Lengkap ${client.user.username}`)
    .setThumbnail(client.user.displayAvatarURL({ dynamic: true, size: 256 }))
    .setDescription(
      `Selamat datang! Semua perintah bot kini telah dirapikan agar lebih **ringkas, cepat, dan mudah digunakan**.\n\n` +
      `• **Mode Tampilan:** ${isStaff ? '👑 Admin & Staf (Akses Penuh)' : '👥 Member Komunitas'}\n` +
      `• **Total Perintah Aktif:** \`${totalCmds}\` perintah terpadu\n` +
      `• **Cari Cepat:** Ketik \`/help cari:<nama>\` untuk langsung melihat detail perintah apa pun!`
    )
    .addFields(
      {
        name: '🎮 Hiburan & Ekonomi',
        value: '`/game` • `/wordchain` • `/eco` • `/level` • `/quests` • `/profile` • `/badges` • `/streak`',
        inline: false,
      },
      {
        name: '💬 Komunitas & Utilitas',
        value: '`/confess` • `/suggest` • `/remind` • `/info` • `/afk` • `/ticket` • `/voice` • `/poll` • `/report` • `/gif` • `/faq`',
        inline: false,
      }
    )
    .setFooter({
      text: 'Gunakan tombol cepat atau menu dropdown di bawah untuk membuka detail kategori',
      iconURL: client.user.displayAvatarURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();

  if (isStaff) {
    embed.addFields(
      {
        name: '⚡ Mulai Cepat untuk Admin Server',
        value:
          '• **Baru pasang bot?** Jalankan **`/quick-setup`** untuk setup otomatis 1-klik!\n' +
          '• **Moderasi & Keamanan:** `/mod` • `/security` • `/verify` • `/judge`\n' +
          '• **Pengaturan & Event:** `/setup` • `/setup-confession` • `/setup-starboard` • `/setup-chatdrop` • `/sticky` • `/embed-studio`',
        inline: false,
      }
    );
  }

  return embed;
}

function buildHelpCategoryEmbed(client, guild, categoryKey) {
  const cat = HELP_CATEGORIES[categoryKey];
  if (!cat) return buildHelpHomeEmbed(client, guild, null);

  const lines = cat.commands.map((c) => {
    const prefix = cat.key === 'apps' ? `**${c.name}**` : `**\`/${c.name}\`**`;
    return `${prefix} — ${c.desc}\n└ \`${c.usage}\``;
  });

  return new EmbedBuilder()
    .setColor(cat.color)
    .setAuthor({
      name: `PUSAT BANTUAN • ${guild.name.toUpperCase()}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(`${cat.emoji} ${cat.label}`)
    .setDescription(`${cat.shortDesc}\n\n${lines.join('\n\n')}`.substring(0, 4000))
    .setFooter({
      text: `Total ${cat.commands.length} perintah di kategori ini • Gunakan /help cari:<nama> untuk pencarian cepat`,
    })
    .setTimestamp();
}

function buildHelpMemberEmbed(client, guild) {
  return buildHelpCategoryEmbed(client, guild, 'community');
}

function buildHelpAdminEmbed(client, guild) {
  return buildHelpCategoryEmbed(client, guild, 'setup');
}

function buildCommandDetailEmbed(client, guild, entry) {
  return new EmbedBuilder()
    .setColor(entry.category.color)
    .setAuthor({
      name: `DETAIL PERINTAH • ${entry.category.emoji} ${entry.category.label}`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(entry.category.key === 'apps' ? `🖱️ ${entry.name}` : `⚡ /${entry.name}`)
    .setDescription(entry.desc)
    .addFields(
      { name: '📌 Format & Subcommand', value: `\`${entry.usage}\``, inline: false },
      { name: '🔐 Akses', value: entry.category.staffOnly ? '👑 Khusus Admin / Staf' : '👥 Semua Member', inline: true },
      { name: '📂 Kategori', value: `${entry.category.emoji} ${entry.category.label}`, inline: true }
    )
    .setFooter({ text: 'Gunakan /help tanpa argumen untuk membuka seluruh menu interaktif' })
    .setTimestamp();
}

function buildHelpNavButtons(activeTab = 'home', isStaff = false) {
  const buttons = [
    new ButtonBuilder()
      .setCustomId('help_nav_home')
      .setLabel('Beranda')
      .setStyle(activeTab === 'home' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🏠'),
    new ButtonBuilder()
      .setCustomId('help_nav_games')
      .setLabel('Hiburan & Eco')
      .setStyle(activeTab === 'games_eco' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🎮'),
    new ButtonBuilder()
      .setCustomId('help_nav_member')
      .setLabel('Komunitas')
      .setStyle(activeTab === 'community' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('💬'),
    new ButtonBuilder()
      .setCustomId('help_nav_apps')
      .setLabel('Klik Kanan')
      .setStyle(activeTab === 'apps' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🖱️'),
  ];

  if (isStaff) {
    buttons.push(
      new ButtonBuilder()
        .setCustomId('help_nav_admin')
        .setLabel('Admin & Setup')
        .setStyle(activeTab === 'setup' || activeTab === 'moderation' || activeTab === 'admin_tools' ? ButtonStyle.Danger : ButtonStyle.Secondary)
        .setEmoji('👑')
    );
  }

  return new ActionRowBuilder().addComponents(buttons);
}

function buildHelpSelectMenu(isStaff = false, activeCategory = 'home') {
  const options = [
    new StringSelectMenuOptionBuilder()
      .setLabel('Beranda & Ringkasan')
      .setValue('help_home')
      .setDescription('Tampilan utama & daftar cepat perintah bot')
      .setEmoji('🏠')
      .setDefault(activeCategory === 'home'),
  ];

  for (const cat of Object.values(HELP_CATEGORIES)) {
    if (cat.staffOnly && !isStaff) continue;
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel(cat.label)
        .setValue(`help_cat_${cat.key}`)
        .setDescription(cat.shortDesc.substring(0, 95))
        .setEmoji(cat.emoji)
        .setDefault(activeCategory === cat.key)
    );
  }

  const select = new StringSelectMenuBuilder()
    .setCustomId('help_category_select')
    .setPlaceholder('📂 Pilih kategori panduan yang ingin dilihat...')
    .addOptions(options);

  return new ActionRowBuilder().addComponents(select);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Buka Pusat Bantuan interaktif atau cari detail perintah tertentu')
    .addStringOption((opt) =>
      opt
        .setName('cari')
        .setDescription('Cari nama perintah atau kata kunci (contoh: menfess, mod, quick-setup)')
        .setAutocomplete(true)
        .setRequired(false)
    ),

  async autocomplete(interaction) {
    const focused = (interaction.options.getFocused() || '').toLowerCase().trim();
    const isStaff = isStaffMember(interaction.member);
    const all = getAllSearchableCommands(isStaff);

    const filtered = all
      .filter((c) => {
        if (!focused) return true;
        return (
          c.name.toLowerCase().includes(focused) ||
          c.desc.toLowerCase().includes(focused) ||
          c.usage.toLowerCase().includes(focused) ||
          c.category.label.toLowerCase().includes(focused)
        );
      })
      .slice(0, 25);

    await interaction.respond(
      filtered.map((c) => ({
        name: `${c.category.emoji} ${c.category.key === 'apps' ? c.name : '/' + c.name} — ${c.desc}`.substring(0, 100),
        value: c.name,
      }))
    );
  },

  async execute(interaction, client) {
    const query = interaction.options.getString('cari');
    const isStaff = isStaffMember(interaction.member);

    if (query) {
      const q = query.trim().toLowerCase().replace(/^\//, '');
      const all = getAllSearchableCommands(isStaff);
      const exact = all.find((c) => c.name.toLowerCase() === q);
      const match =
        exact ||
        all.find(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.desc.toLowerCase().includes(q) ||
            c.usage.toLowerCase().includes(q)
        );

      if (!match) {
        return interaction.reply({
          content: `❌ Perintah **"${query}"** tidak ditemukan. Coba ketik \`/help\` untuk melihat semua kategori!`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const embed = buildCommandDetailEmbed(client, interaction.guild, match);
      const navRow = buildHelpNavButtons(match.category.key, isStaff);
      const selectRow = buildHelpSelectMenu(isStaff, match.category.key);
      return interaction.reply({
        embeds: [embed],
        components: [navRow, selectRow],
        flags: MessageFlags.Ephemeral,
      });
    }

    const embed = buildHelpHomeEmbed(client, interaction.guild, interaction.member);
    const navRow = buildHelpNavButtons('home', isStaff);
    const selectRow = buildHelpSelectMenu(isStaff, 'home');

    return interaction.reply({
      embeds: [embed],
      components: [navRow, selectRow],
      flags: MessageFlags.Ephemeral,
    });
  },

  HELP_CATEGORIES,
  isStaffMember,
  buildHelpHomeEmbed,
  buildHelpMemberEmbed,
  buildHelpAdminEmbed,
  buildHelpCategoryEmbed,
  buildHelpNavButtons,
  buildHelpSelectMenu,
};
