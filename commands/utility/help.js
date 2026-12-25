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
 * Direktori Terpusat Seluruh Command Aktif (15 Slash Commands Ringkas + 10 Context Menus)
 */
const HELP_CATEGORIES = {
  games_eco: {
    key: 'games_eco',
    label: 'Hiburan, Level & Ekonomi',
    emoji: '🎮',
    color: '#F43F5E',
    staffOnly: false,
    shortDesc: 'Mini-game arcade, ekonomi koin, rank card, leaderboard & role rewards',
    commands: [
      { name: 'game', usage: '/game <menu|hub|blackjack|tictactoe|slot|rps|trivia|tebakangka|coinflip|daily|leaderboard|profile>', desc: 'Pusat Arcade & mini-game interaktif berhadiah koin.' },
      { name: 'eco', usage: '/eco <menu|balance|daily|weekly|work|transfer|deposit|withdraw|shop|buy|inventory|use|leaderboard|history>', desc: 'Sistem ekonomi koin lengkap, bank, transfer, & toko server.' },
      { name: 'level', usage: '/level <rank|leaderboard|rewards|menu>', desc: 'Cek Kartu Rank XP, streak harian, Leaderboard 3 mode, & hadiah role.' },
    ],
  },
  community: {
    key: 'community',
    label: 'Komunitas, Menfess & Utilitas',
    emoji: '💬',
    color: '#38BDF8',
    staffOnly: false,
    shortDesc: 'Menfess anonim, temp voice, tiket, pengingat, AFK, polling, & info',
    commands: [
      { name: 'confess', usage: '/confess pesan:<isi> [kategori] [untuk] [gambar]', desc: 'Kirim pesan Menfess / Confession 100% anonim (bisa upload gambar & balas di Thread).' },
      { name: 'voice', usage: '/voice <lock|unlock|limit|rename|claim|permit|reject|transfer|info>', desc: 'Kelola room Temp Voice pribadi (atau pakai Control Deck langsung di voice chat).' },
      { name: 'ticket', usage: '/ticket <panel|claim|unclaim|close|reopen|add|remove|transcript|stats>', desc: 'Layanan tiket bantuan pribadi & manajemen tiket staf.' },
      { name: 'remind', usage: '/remind <buat|daftar|hapus|jadwal|jadwal_daftar>', desc: 'Buat pengingat pribadi (DM/channel) atau pesan terjadwal rutin.' },
      { name: 'afk', usage: '/afk [alasan]', desc: 'Aktifkan status AFK dengan ringkasan otomatis siapa saja yang me-mention kamu.' },
      { name: 'poll', usage: '/poll', desc: 'Buat jajak pendapat / voting cepat interaktif.' },
      { name: 'info', usage: '/info <menu|server|user|bot|avatar|ping>', desc: 'Cek info server, profil member, avatar HD, status bot, & ping.' },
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
  admin_setup: {
    key: 'admin_setup',
    label: 'Setup Per Modul & Moderasi (Staf)',
    emoji: '⚙️',
    color: '#10B981',
    staffOnly: true,
    shortDesc: 'Semua setup terpusat di 1 perintah /setup + /mod & /giveaway',
    commands: [
      { name: 'setup', usage: '/setup [modul]', desc: '⭐ 1 perintah terpadu untuk mengatur SEMUA 18 modul bot lewat panel interaktif (Quick Setup, Security, Verify, Activity Log, Menfess, Chat Drop, Temp Voice, Ticket, Welcome/Leave, Level, dll).' },
      { name: 'mod', usage: '/mod <menu|ban|unban|kick|timeout|untimeout|warn|clear|purge|slowmode|lockdown|unlock|case|history>', desc: 'Pusat komando moderasi lengkap dengan penomoran Case & sistem banding.' },
      { name: 'giveaway', usage: '/giveaway', desc: 'Buat, akhiri, dan reroll undian Giveaway interaktif.' },
    ],
  },
};

function getAllCommandsFlat(isStaff) {
  const result = [];
  for (const cat of Object.values(HELP_CATEGORIES)) {
    if (cat.staffOnly && !isStaff) continue;
    for (const cmd of cat.commands) {
      result.push({ ...cmd, category: cat });
    }
  }
  return result;
}

function isMemberStaff(interaction) {
  const perms = interaction.member?.permissions;
  if (!perms) return false;
  return (
    perms.has(PermissionFlagsBits.Administrator) ||
    perms.has(PermissionFlagsBits.ManageGuild) ||
    perms.has(PermissionFlagsBits.ModerateMembers)
  );
}

function buildHelpHome(interaction, isStaff) {
  const visibleCats = Object.values(HELP_CATEGORIES).filter((c) => !c.staffOnly || isStaff);
  const totalSlash = visibleCats
    .filter((c) => c.key !== 'apps')
    .reduce((acc, c) => acc + c.commands.length, 0);

  const catOverview = visibleCats
    .map((c) => `${c.emoji} **${c.label}** — *${c.shortDesc}*`)
    .join('\n');

  const embed = new EmbedBuilder()
    .setColor(botConfig.colors?.primary || '#5865F2')
    .setAuthor({
      name: `Pusat Bantuan • ${interaction.client.user.username}`,
      iconURL: interaction.client.user.displayAvatarURL({ dynamic: true }),
    })
    .setTitle('✨ Panduan Ringkas Silhouette Bot')
    .setDescription(
      `Semua perintah sudah disederhanakan menjadi **${totalSlash} slash command utama** + **10 menu klik kanan** agar tidak membingungkan!\n\n` +
      '**📂 Pilih Kategori di Dropdown Bawah:**\n' +
      `${catOverview}\n\n` +
      (isStaff
        ? '💡 **Khusus Admin:** Cukup ketik **`/setup`** untuk mengatur **seluruh 18 modul** lewat menu interaktif!'
        : '💡 **Tips:** Ketik `/help cari:<nama>` untuk mencari fitur spesifik secara instan.')
    )
    .setThumbnail(interaction.guild?.iconURL({ dynamic: true }) || interaction.client.user.displayAvatarURL({ dynamic: true }))
    .setFooter({ text: 'Silhouette Bot • Simpel, Cepat & Terpadu' })
    .setTimestamp();

  return { embed, components: buildHelpComponents('home', isStaff) };
}

function buildHelpCategory(interaction, categoryKey, isStaff) {
  const cat = HELP_CATEGORIES[categoryKey];
  if (!cat || (cat.staffOnly && !isStaff)) {
    return buildHelpHome(interaction, isStaff);
  }

  const lines = cat.commands.map((c) => `**\`${c.usage}\`**\n> ${c.desc}`);

  const embed = new EmbedBuilder()
    .setColor(cat.color)
    .setAuthor({
      name: `Panduan ${cat.label} • ${interaction.client.user.username}`,
      iconURL: interaction.client.user.displayAvatarURL({ dynamic: true }),
    })
    .setTitle(`${cat.emoji} ${cat.label}`)
    .setDescription(lines.join('\n\n').substring(0, 4000))
    .setFooter({ text: `${cat.commands.length} fitur dalam kategori ini • Pilih kategori lain di bawah` })
    .setTimestamp();

  return { embed, components: buildHelpComponents(categoryKey, isStaff) };
}

function buildHelpComponents(activeKey, isStaff) {
  const visibleCats = Object.values(HELP_CATEGORIES).filter((c) => !c.staffOnly || isStaff);

  const select = new StringSelectMenuBuilder()
    .setCustomId('help_sel_cat')
    .setPlaceholder('📂 Pilih kategori panduan...')
    .addOptions([
      new StringSelectMenuOptionBuilder()
        .setLabel('Beranda Panduan')
        .setValue('home')
        .setDescription('Ringkasan cepat semua kategori')
        .setEmoji('🏠')
        .setDefault(activeKey === 'home'),
      ...visibleCats.map((c) =>
        new StringSelectMenuOptionBuilder()
          .setLabel(c.label)
          .setValue(c.key)
          .setDescription(c.shortDesc.substring(0, 95))
          .setEmoji(c.emoji)
          .setDefault(activeKey === c.key)
      ),
    ]);

  const row1 = new ActionRowBuilder().addComponents(select);
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('help_btn_home')
      .setLabel('Beranda')
      .setStyle(activeKey === 'home' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🏠'),
    new ButtonBuilder()
      .setCustomId('help_btn_cat|community')
      .setLabel('Komunitas')
      .setStyle(activeKey === 'community' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('💬'),
    new ButtonBuilder()
      .setCustomId('help_btn_cat|games_eco')
      .setLabel('Game & Level')
      .setStyle(activeKey === 'games_eco' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🎮'),
    ...(isStaff
      ? [
          new ButtonBuilder()
            .setCustomId('help_btn_cat|admin_setup')
            .setLabel('Setup & Mod')
            .setStyle(activeKey === 'admin_setup' ? ButtonStyle.Success : ButtonStyle.Secondary)
            .setEmoji('⚙️'),
        ]
      : [])
  );

  return [row1, row2];
}

module.exports = {
  HELP_CATEGORIES,
  isMemberStaff,
  buildHelpHome,
  buildHelpCategory,

  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('📖 Panduan ringkas & pencarian fitur Silhouette Bot')
    .addStringOption((opt) =>
      opt
        .setName('cari')
        .setDescription('Cari nama perintah atau fitur tertentu (contoh: setup, confess, level, mod)')
        .setAutocomplete(true)
        .setRequired(false)
    ),

  async autocomplete(interaction) {
    const focused = (interaction.options.getFocused() || '').toLowerCase().trim();
    const isStaff = isMemberStaff(interaction);
    const all = getAllCommandsFlat(isStaff);

    const filtered = all
      .filter(
        (c) =>
          !focused ||
          c.name.toLowerCase().includes(focused) ||
          c.desc.toLowerCase().includes(focused)
      )
      .slice(0, 25)
      .map((c) => ({
        name: `${c.category.emoji} ${c.name} — ${c.desc}`.substring(0, 100),
        value: c.name,
      }));

    await interaction.respond(filtered).catch(() => {});
  },

  async execute(interaction) {
    const isStaff = isMemberStaff(interaction);
    const query = (interaction.options.getString('cari') || '').trim().toLowerCase();

    if (query) {
      const all = getAllCommandsFlat(isStaff);
      const exact = all.find((c) => c.name.toLowerCase() === query);
      const matches = exact
        ? [exact]
        : all.filter(
            (c) =>
              c.name.toLowerCase().includes(query) ||
              c.desc.toLowerCase().includes(query) ||
              c.usage.toLowerCase().includes(query)
          );

      if (matches.length === 0) {
        return interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setColor('#EF4444')
              .setTitle('🔍 Fitur Tidak Ditemukan')
              .setDescription(`Tidak ada perintah yang cocok dengan \`${query}\`. Coba ketik \`/help\` tanpa kata kunci untuk melihat semua kategori.`),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const top = matches.slice(0, 6);
      const embed = new EmbedBuilder()
        .setColor(top[0].category.color)
        .setTitle(`🔍 Hasil Pencarian: "${query}"`)
        .setDescription(
          top
            .map((c) => `${c.category.emoji} **\`${c.usage}\`**\n> ${c.desc}`)
            .join('\n\n')
        )
        .setFooter({ text: `Menampilkan ${top.length} dari ${matches.length} hasil • Silhouette Bot` })
        .setTimestamp();

      return interaction.reply({
        embeds: [embed],
        components: buildHelpComponents('home', isStaff),
        flags: MessageFlags.Ephemeral,
      });
    }

    const home = buildHelpHome(interaction, isStaff);
    return interaction.reply({
      embeds: [home.embed],
      components: home.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
