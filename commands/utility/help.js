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
 * Direktori Terpusat Seluruh Command Aktif (16 Slash Commands Ringkas + 10 Context Menus)
 */
const HELP_CATEGORIES = {
  games_eco: {
    key: 'games_eco',
    label: 'Hiburan, Level & Ekonomi',
    emoji: '🎮',
    color: '#F43F5E',
    staffOnly: false,
    shortDesc: 'Arcade mini-games, sambung kata, koin, rank card & leaderboard',
    commands: [
      { emoji: '🕹️', name: 'game', usage: '/game <hub|buckshot|uno|blackjack|tictactoe|slot|rps|trivia|tebakangka|coinflip|daily|leaderboard>', desc: 'Pusat Arcade 14 mini-game visual HD (Buckshot Roulette, UNO, Hangman, dll) berhadiah koin.' },
      { emoji: '🎉', name: 'fun', usage: '/fun <hub|pet|mancing|boss|quests|tod|wyr|khodam|ship|ramalan|8ball|impostor>', desc: 'Virtual Pet, Mancing Mania, Co-Op World Boss Raid, Misi Harian, ToD, Pilih Mana, Cek Khodam, Ship & Tebak Impostor!' },
      { emoji: '🔤', name: 'wordchain', usage: '/wordchain <start|stop|stats>', desc: 'Game multiplayer Sambung Kata berantai dengan combo & rekor server.' },
      { emoji: '💰', name: 'eco', usage: '/eco <menu|balance|daily|weekly|work|transfer|deposit|withdraw|shop|buy|inventory|leaderboard>', desc: 'Sistem ekonomi koin lengkap, bank, transfer, & toko server.' },
      { emoji: '🏆', name: 'level', usage: '/level <rank|leaderboard|rewards|menu>', desc: 'Kartu Rank XP, streak harian (+50% XP), Leaderboard 3 mode, & hadiah role.' },
    ],
  },
  community: {
    key: 'community',
    label: 'Komunitas & Utilitas',
    emoji: '💬',
    color: '#38BDF8',
    staffOnly: false,
    shortDesc: 'Menfess 4.0, Temp Voice 2.0, tiket, pengingat, AFK, polling & info',
    commands: [
      { emoji: '💌', name: 'confess', usage: '/confess pesan:<isi> [kategori] [tag] [untuk] [gambar]', desc: 'Menfess 4.0: Studio Tag Member (Ping/Senyap), 8 kategori, Spoiler, OP Badge, & Reaksi Suka/Relate.' },
      { emoji: '🎙️', name: 'voice', usage: '/voice <lock|unlock|limit|rename|claim|permit|reject|transfer|info>', desc: 'Kelola room Temp Voice pribadi (atau langsung pakai Control Deck di chat voice).' },
      { emoji: '🎫', name: 'ticket', usage: '/ticket <panel|claim|unclaim|close|reopen|add|remove|transcript|stats>', desc: 'Layanan tiket bantuan pribadi & manajemen tiket staf.' },
      { emoji: '🚨', name: 'report', usage: '/report [target] [kategori] [alasan] [bukti]', desc: 'Laporkan pelanggaran member ke tim staf secara aman & rahasia (mendukung lampiran bukti).' },
      { emoji: '⏰', name: 'remind', usage: '/remind <buat|daftar|hapus|jadwal|jadwal_daftar>', desc: 'Buat pengingat pribadi (DM/channel) atau pesan terjadwal rutin.' },
      { emoji: '💤', name: 'afk', usage: '/afk [alasan]', desc: 'Aktifkan status AFK dengan ringkasan otomatis siapa saja yang me-mention kamu.' },
      { emoji: '📊', name: 'poll', usage: '/poll', desc: 'Buat jajak pendapat / voting cepat interaktif.' },
      { emoji: 'ℹ️', name: 'info', usage: '/info <menu|server|user|bot|avatar|ping>', desc: 'Cek info server, profil member, avatar HD, status bot, & latensi ping.' },
      { emoji: '🧭', name: 'menu', usage: '/menu', desc: 'Buka menu pintasan interaktif semua fitur utama bot.' },
    ],
  },
  apps: {
    key: 'apps',
    label: 'Menu Klik Kanan (Apps)',
    emoji: '🖱️',
    color: '#A855F7',
    staffOnly: false,
    shortDesc: '10 aksi instan tanpa mengetik — cukup klik kanan pesan atau profil',
    commands: [
      { emoji: '🖼️', name: 'Get Avatar', usage: 'Klik Kanan User → Apps → Get Avatar', desc: 'Ambil foto profil HD milik member secara instan.' },
      { emoji: '👤', name: 'Lihat Info Member', usage: 'Klik Kanan User → Apps → Lihat Info Member', desc: 'Tampilkan detail akun, tanggal join, dan role member.' },
      { emoji: '🚨', name: 'Laporkan Member', usage: 'Klik Kanan User → Apps → Laporkan Member', desc: 'Buka form laporan cepat untuk member tersebut.' },
      { emoji: '🔖', name: 'Simpan ke DM', usage: 'Klik Kanan Pesan → Apps → Simpan ke DM', desc: 'Bookmark pesan penting langsung ke DM kamu.' },
      { emoji: '💬', name: 'Kutip Pesan', usage: 'Klik Kanan Pesan → Apps → Kutip Pesan', desc: 'Ubah pesan menjadi kartu kutipan rapi.' },
      { emoji: '🚩', name: 'Report Message', usage: 'Klik Kanan Pesan → Apps → Report Message', desc: 'Laporkan pesan pelanggaran beserta link bukti ke staf.' },
      { emoji: '💡', name: 'Jadikan Saran / Kritik', usage: 'Klik Kanan Pesan → Apps → Jadikan Saran / Kritik', desc: 'Konversi ide bagus di chat menjadi entri Saran resmi.' },
      { emoji: '⚠️', name: 'Peringatkan Member', usage: 'Klik Kanan User → Apps → Peringatkan Member', desc: '[Staf] Berikan warning resmi ke member secara instan.' },
      { emoji: '⏳', name: 'Timeout Member', usage: 'Klik Kanan User → Apps → Timeout Member', desc: '[Staf] Berikan timeout cepat ke member pelanggar.' },
      { emoji: '✏️', name: 'Edit Embed Message', usage: 'Klik Kanan Pesan Bot → Apps → Edit Embed Message', desc: '[Staf] Edit pesan embed bot secara langsung.' },
    ],
  },
  quickstart: {
    key: 'quickstart',
    label: 'Panduan Mulai Cepat',
    emoji: '📖',
    color: '#F59E0B',
    staffOnly: false,
    shortDesc: 'Cara cepat memakai fitur unggulan Silhouette Bot dalam 1 menit',
    commands: [
      { emoji: '💌', name: 'Kirim Menfess Anonim', usage: 'Pilih kategori di Panel #kirim-menfess atau ketik /confess', desc: 'Bisa pilih 6 kategori, isi kolom "Untuk", upload gambar langsung, Like, & Balas di Thread.' },
      { emoji: '🎙️', name: 'Buat Voice Room Pribadi', usage: 'Masuk ke channel Hub Voice (➕ Buat Voice)', desc: 'Room otomatis dibuat lengkap dengan Control Deck (Preset Duo/Squad, Bitrate, Invite, & Simpan Template).' },
      { emoji: '🏆', name: 'Naik Level & Klaim Streak', usage: 'Aktif chat & voice tiap hari → cek /level rank', desc: 'Chat harian berturut-turut memberi bonus Streak hingga +50% XP! Cek hadiah role lewat /level rewards.' },
      { emoji: '🎁', name: 'Rebutan Chat Drop', usage: 'Klik tombol klaim saat Peti Harta Karun muncul di chat', desc: 'Ada 5 tier hadiah hingga Mythic & 3 mode (Tercepat, Party 5 Pemenang, & 3 Kunci).' },
      { emoji: '⚙️', name: 'Setup Server (Admin)', usage: 'Ketik /setup lalu pilih modul yang diinginkan', desc: 'Semua 18 modul (Quick Setup 1-Klik, Security, Verify, Activity Log, Menfess, Temp Voice, dll) ada di 1 perintah /setup!' },
    ],
  },
  admin_setup: {
    key: 'admin_setup',
    label: 'Setup Per Modul & Moderasi',
    emoji: '⚙️',
    color: '#10B981',
    staffOnly: true,
    shortDesc: '1 perintah /setup untuk semua 18 modul + /mod & /giveaway',
    commands: [
      { emoji: '🛠️', name: 'setup', usage: '/setup [modul]', desc: '⭐ Pusat Setup 1-Pintu untuk 18 modul interaktif: Quick Setup 1-Klik, Security & Anti-Raid, Verifikasi, Activity Log 2.0, Menfess 3.0, Chat Drop 2.0, Temp Voice 2.0, Tiket, Welcome/Leave, Leveling 2.0, Saran, Laporan, Reaction Roles, Channels & Izin.' },
      { emoji: '⚖️', name: 'mod', usage: '/mod [target]', desc: 'Pusat Kendali Moderasi 1-Menu interaktif (Warn, Timeout/Untimeout, Kick, Ban, Unban, Riwayat, Clear Chat, Slowmode, & Kunci Channel).' },
      { emoji: '🎉', name: 'giveaway', usage: '/giveaway', desc: 'Buat, akhiri, dan reroll undian Giveaway interaktif.' },
    ],
  },
};

function formatUptime(ms) {
  const sec = Math.floor((ms || 0) / 1000);
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const parts = [];
  if (d > 0) parts.push(`${d}h`);
  if (h > 0) parts.push(`${h}j`);
  parts.push(`${m}m`);
  return parts.join(' ');
}

function getAllCommandsFlat(isStaff) {
  const result = [];
  for (const cat of Object.values(HELP_CATEGORIES)) {
    if (cat.staffOnly && !isStaff) continue;
    if (cat.key === 'quickstart') continue;
    for (const cmd of cat.commands) {
      result.push({ ...cmd, category: cat });
    }
  }
  return result;
}

function isMemberStaff(interactionOrMember) {
  const member = interactionOrMember?.member || interactionOrMember;
  const perms = member?.permissions;
  if (!perms || typeof perms.has !== 'function') return false;
  return (
    perms.has(PermissionFlagsBits.Administrator) ||
    perms.has(PermissionFlagsBits.ManageGuild) ||
    perms.has(PermissionFlagsBits.ModerateMembers)
  );
}

function buildHelpHome(interaction, isStaff) {
  const client = interaction.client;
  const ping = client?.ws?.ping > 0 ? `${client.ws.ping}ms` : 'Cepat';
  const uptime = formatUptime(client?.uptime || 0);
  const userMention = interaction.user ? `<@${interaction.user.id}>` : 'Member';

  const embed = new EmbedBuilder()
    .setColor(botConfig.colors?.primary || '#5865F2')
    .setAuthor({
      name: `Pusat Bantuan • ${client?.user?.username || 'Silhouette Bot'}`,
      iconURL: client?.user?.displayAvatarURL?.({ dynamic: true }) || undefined,
    })
    .setTitle('✨ Silhouette Bot — Help Center')
    .setDescription(
      `Halo ${userMention}! Selamat datang di pusat panduan **Silhouette Bot**.\n` +
      `Seluruh fitur sudah diringkas menjadi **16 slash command utama** + **10 menu klik kanan** agar simpel & nyaman dipakai.\n\n` +
      `> 🟢 **Status:** Online • ⚡ **Ping:** \`${ping}\` • ⏱️ **Uptime:** \`${uptime}\` • ${isStaff ? '👑 **Mode Staf**' : '👥 **Mode Member**'}`
    )
    .addFields(
      {
        name: '🎮 Hiburan, Level & Ekonomi',
        value: '`/game` • `/wordchain`\n`/eco` • `/level`\n*Arcade, koin, rank & streak*',
        inline: true,
      },
      {
        name: '💬 Komunitas & Utilitas',
        value: '`/confess` • `/voice` • `/ticket`\n`/remind` • `/afk` • `/poll` • `/info`\n*Menfess, VC & alat harian*',
        inline: true,
      },
      {
        name: '🖱️ Menu Klik Kanan (Apps)',
        value: 'Klik kanan **Pesan / User** → **Apps**\n*10 aksi cepat tanpa mengetik!*',
        inline: true,
      },
      ...(isStaff
        ? [
            {
              name: '⚙️ Setup & Moderasi (Khusus Staf)',
              value:
                '• **`/setup`** — Atur **seluruh 18 modul** lewat 1 panel interaktif!\n' +
                '• **`/mod`** — Ban, kick, timeout, warn, purge & lockdown.\n' +
                '• **`/giveaway`** — Buat & kelola undian giveaway.',
              inline: false,
            },
          ]
        : [
            {
              name: '🚀 Tips Cepat untuk Member',
              value:
                '• Ketik **`/level rank`** untuk lihat kartu peringkat & streak harianmu.\n' +
                '• Ketik **`/confess`** untuk kirim menfess anonim (bisa upload gambar!).\n' +
                '• Ketik **`/help cari:<kata>`** untuk langsung mencari fitur tertentu.',
              inline: false,
            },
          ])
    )
    .setThumbnail(interaction.guild?.iconURL({ dynamic: true }) || client?.user?.displayAvatarURL?.({ dynamic: true }) || null)
    .setFooter({ text: 'Pilih kategori di dropdown atau klik tombol pintasan di bawah • Silhouette Bot' })
    .setTimestamp();

  return { embed, components: buildHelpComponents('home', isStaff) };
}

function buildHelpCategory(interaction, categoryKey, isStaff) {
  const cat = HELP_CATEGORIES[categoryKey];
  if (!cat || (cat.staffOnly && !isStaff)) {
    return buildHelpHome(interaction, isStaff);
  }

  const lines = cat.commands.map(
    (c) => `${c.emoji || '•'} **\`${c.usage}\`**\n> ${c.desc}`
  );

  const embed = new EmbedBuilder()
    .setColor(cat.color)
    .setAuthor({
      name: `Silhouette Bot • ${cat.label}`,
      iconURL: interaction.client?.user?.displayAvatarURL?.({ dynamic: true }) || undefined,
    })
    .setTitle(`${cat.emoji} ${cat.label}`)
    .setDescription(`*${cat.shortDesc}*\n\n${lines.join('\n\n')}`.substring(0, 4000))
    .setFooter({ text: `${cat.commands.length} panduan di kategori ini • Gunakan menu di bawah untuk berpindah` })
    .setTimestamp();

  return { embed, components: buildHelpComponents(categoryKey, isStaff) };
}

function buildHelpComponents(activeKey, isStaff) {
  const visibleCats = Object.values(HELP_CATEGORIES).filter((c) => !c.staffOnly || isStaff);

  const select = new StringSelectMenuBuilder()
    .setCustomId('help_sel_cat')
    .setPlaceholder('📂 Pilih kategori panduan yang ingin dibaca...')
    .addOptions([
      new StringSelectMenuOptionBuilder()
        .setLabel('Beranda Help Center')
        .setValue('home')
        .setDescription('Ringkasan seluruh fitur & status bot')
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
    new ButtonBuilder()
      .setCustomId('help_btn_cat|quickstart')
      .setLabel('Mulai Cepat')
      .setStyle(activeKey === 'quickstart' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('📖'),
    isStaff
      ? new ButtonBuilder()
          .setCustomId('help_btn_cat|admin_setup')
          .setLabel('Setup & Mod')
          .setStyle(activeKey === 'admin_setup' ? ButtonStyle.Success : ButtonStyle.Secondary)
          .setEmoji('⚙️')
      : new ButtonBuilder()
          .setCustomId('help_btn_cat|apps')
          .setLabel('Klik Kanan')
          .setStyle(activeKey === 'apps' ? ButtonStyle.Primary : ButtonStyle.Secondary)
          .setEmoji('🖱️')
  );

  return [row1, row2];
}

module.exports = {
  HELP_CATEGORIES,
  isMemberStaff,
  buildHelpHome,
  buildHelpCategory,
  buildHelpComponents,

  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('📖 Pusat bantuan interaktif & pencarian fitur Silhouette Bot')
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
        name: `${c.emoji || c.category.emoji} ${c.name} — ${c.desc}`.substring(0, 100),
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
          components: buildHelpComponents('home', isStaff),
          flags: MessageFlags.Ephemeral,
        });
      }

      const top = matches.slice(0, 6);
      const embed = new EmbedBuilder()
        .setColor(top[0].category.color)
        .setTitle(`🔍 Hasil Pencarian: "${query}"`)
        .setDescription(
          top
            .map((c) => `${c.emoji || c.category.emoji} **\`${c.usage}\`**\n> ${c.desc}`)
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
