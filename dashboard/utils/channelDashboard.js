const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ChannelType,
  PermissionsBitField,
} = require('discord.js');
const config = require('../config.json');

// Daftar Pilihan Durasi Slowmode Standar
const SLOWMODE_OPTIONS = [
  { label: 'Matikan Slowmode (0 detik)', value: '0', desc: 'Member dapat mengirim pesan bebas tanpa jeda', emoji: '🟢' },
  { label: '5 Detik', value: '5', desc: 'Jeda 5 detik per pesan', emoji: '⏱️' },
  { label: '10 Detik', value: '10', desc: 'Jeda 10 detik per pesan', emoji: '⏱️' },
  { label: '15 Detik', value: '15', desc: 'Jeda 15 detik per pesan', emoji: '⏱️' },
  { label: '30 Detik', value: '30', desc: 'Jeda 30 detik per pesan', emoji: '⏱️' },
  { label: '1 Menit', value: '60', desc: 'Jeda 1 menit per pesan', emoji: '⏳' },
  { label: '2 Menit', value: '120', desc: 'Jeda 2 menit per pesan', emoji: '⏳' },
  { label: '5 Menit', value: '300', desc: 'Jeda 5 menit per pesan', emoji: '⏳' },
  { label: '10 Menit', value: '600', desc: 'Jeda 10 menit per pesan', emoji: '⏳' },
  { label: '15 Menit', value: '900', desc: 'Jeda 15 menit per pesan', emoji: '⏳' },
  { label: '30 Menit', value: '1800', desc: 'Jeda 30 menit per pesan', emoji: '⏳' },
  { label: '1 Jam', value: '3600', desc: 'Jeda 1 jam per pesan', emoji: '🛑' },
  { label: '2 Jam', value: '7200', desc: 'Jeda 2 jam per pesan', emoji: '🛑' },
  { label: '6 Jam (Maksimal)', value: '21600', desc: 'Jeda 6 jam per pesan', emoji: '🛑' },
];

/**
 * Format teks tipe saluran
 * @param {number} type
 */
function getChannelTypeName(type) {
  switch (type) {
    case ChannelType.GuildText:
      return '💬 Saluran Teks (Text Channel)';
    case ChannelType.GuildVoice:
      return '🔊 Saluran Suara (Voice Channel)';
    case ChannelType.GuildAnnouncement:
      return '📢 Saluran Pengumuman (Announcement)';
    case ChannelType.GuildCategory:
      return '📁 Kategori (Category)';
    case ChannelType.GuildStageVoice:
      return '🎭 Saluran Panggung (Stage Channel)';
    case ChannelType.GuildForum:
      return '📋 Saluran Forum (Forum Channel)';
    default:
      return '🌐 Saluran Discord';
  }
}

/**
 * Format teks durasi detik ke waktu manusiawi
 * @param {number} seconds
 */
function formatSeconds(seconds) {
  if (!seconds || seconds <= 0) return 'Nonaktif (0s)';
  if (seconds < 60) return `${seconds} Detik`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} Menit`;
  return `${(seconds / 3600).toFixed(1)} Jam`;
}

/**
 * Membangun Dashboard Saluran atau Kategori Secara Dinamis
 * @param {string} guildId
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').GuildChannel|null} [channel=null]
 * @param {string} [subView='main'] Sub-view: 'main' | 'slowmode' | 'category' | 'delete_confirm' | 'nuke_confirm'
 */
function buildChannelDashboard(guildId, guild, channel = null, subView = 'main') {
  if (!channel) {
    return buildChannelOverviewDashboard(guild);
  }

  // Jika yang dipilih adalah Kategori, arahkan langsung ke Category Dashboard khusus!
  if (channel.type === ChannelType.GuildCategory) {
    return buildCategoryDashboard(guildId, guild, channel, subView);
  }

  // ==========================================
  // VIEW: KELOLA SALURAN SPESIFIK (Text / Voice / Announcement)
  // ==========================================
  const everyoneRole = guild.roles.everyone;
  const overwrites = channel.permissionOverwrites?.cache?.get(everyoneRole.id);

  // Status Terkunci (SendMessages denied untuk text, Connect denied untuk voice)
  const isSendDenied = overwrites ? overwrites.deny.has(PermissionsBitField.Flags.SendMessages) : false;
  const isConnectDenied = overwrites ? overwrites.deny.has(PermissionsBitField.Flags.Connect) : false;
  const isLocked = channel.isVoiceBased() ? isConnectDenied : isSendDenied;

  // Status Tersembunyi (ViewChannel denied)
  const isHidden = overwrites ? overwrites.deny.has(PermissionsBitField.Flags.ViewChannel) : false;
  const isNsfw = Boolean(channel.nsfw);
  const slowmodeSecs = channel.rateLimitPerUser || 0;
  const isCategorySynced = channel.parent
    ? channel.permissionsLocked
      ? '🟢 Sinkron dengan Kategori'
      : '🟡 Kustom (Desynced)'
    : '⚪ Tanpa Kategori Induk';

  // Sub-view: Konfirmasi Hapus Saluran
  if (subView === 'delete_confirm') {
    const confirmEmbed = new EmbedBuilder()
      .setColor(config.colors.danger || '#EF4444')
      .setTitle(`⚠️ Konfirmasi Hapus Permanen: #${channel.name}`)
      .setDescription(
        `Apakah Anda benar-benar yakin ingin **menghapus permanen** saluran ini?\n\n` +
        `• **Nama Saluran:** \`${channel.name}\` (<#${channel.id}>)\n` +
        `• **ID Saluran:** \`${channel.id}\`\n` +
        `• **Tipe:** ${getChannelTypeName(channel.type)}\n` +
        `• **Kategori:** ${channel.parent ? channel.parent.name : '_Tidak Ada_'}\n\n` +
        `🚨 **PENTING:** Seluruh riwayat percakapan, berkas, dan sematan akan terhapus selamanya dari Discord!`
      )
      .setFooter({ text: `${guild.name} • Saluran Kontrol Terpadu`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    const confirmRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`chan_del_confirm|${channel.id}`)
        .setLabel('Hapus Permanen Sekarang')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🗑️'),
      new ButtonBuilder()
        .setCustomId(`chan_del_cancel|${channel.id}`)
        .setLabel('Batal & Kembali ke Panel')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('❌')
    );

    return { embed: confirmEmbed, components: [confirmRow] };
  }

  // Sub-view: Konfirmasi Nuke / Reset Bersih Saluran
  if (subView === 'nuke_confirm') {
    const nukeEmbed = new EmbedBuilder()
      .setColor('#8B5CF6')
      .setTitle(`💥 Konfirmasi Nuke / Reset Bersih: #${channel.name}`)
      .setDescription(
        `Fitur **Channel Nuke** akan menduplikasi saluran ini beserta seluruh hak akses, topik, kategori, dan konfigurasinya, lalu **menghapus saluran lama** sehingga riwayat obrolan kembali bersih seperti baru.\n\n` +
        `• **Target Nuke:** <#${channel.id}> (\`${channel.id}\`)\n` +
        `• **Posisi & Kategori:** Akan dipertahankan persis seperti semula.\n` +
        `• **Riwayat Chat:** Seluruh pesan lampau akan dibersihkan tuntas.\n\n` +
        `👉 Apakah Anda yakin ingin mengeksekusi Nuke sekarang?`
      )
      .setFooter({ text: `${guild.name} • Clean Reset Channel`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    const nukeRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`chan_nuke_confirm|${channel.id}`)
        .setLabel('Eksekusi Nuke Saluran!')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('💥'),
      new ButtonBuilder()
        .setCustomId(`chan_del_cancel|${channel.id}`)
        .setLabel('Batal & Kembali ke Panel')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('❌')
    );

    return { embed: nukeEmbed, components: [nukeRow] };
  }

  // Embed Utama Pengelolaan Saluran
  const embed = new EmbedBuilder()
    .setColor(isLocked ? (config.colors.danger || '#EF4444') : (config.colors.primary || '#5865F2'))
    .setTitle(`📁 Pengaturan Saluran: #${channel.name}`)
    .setDescription(
      `Kelola konfigurasi, hak akses, slowmode, dan keamanan saluran <#${channel.id}> secara instan melalui panel di bawah ini.`
    )
    .addFields(
      {
        name: '📌 Informasi Saluran',
        value:
          `• **Nama:** \`#${channel.name}\`\n` +
          `• **ID Saluran:** \`${channel.id}\`\n` +
          `• **Tipe:** ${getChannelTypeName(channel.type)}\n` +
          `• **Kategori Induk:** ${channel.parent ? `📂 **${channel.parent.name}**` : '_Root (Tidak berkategori)_'}\n` +
          `• **Dibuat Pada:** <t:${Math.floor(channel.createdTimestamp / 1000)}:R>`,
        inline: true,
      },
      {
        name: '🛡️ Status Keamanan & Akses (@everyone)',
        value:
          `• **Status Kunci:** ${isLocked ? '🔒 **Terkunci (Lockdown)**' : '🔓 **Terbuka (Bebas Kirim)**'}\n` +
          `• **Visibilitas:** ${isHidden ? '🕶️ **Tersembunyi (Hidden)**' : '👁️ **Publik (Bisa Dilihat)**'}\n` +
          `• **Konten Dewasa (NSFW):** ${isNsfw ? '🔞 **Aktif (18+)**' : '✅ **Ramah Semua Umur**'}\n` +
          `• **Jeda Slowmode:** ⏱️ **${formatSeconds(slowmodeSecs)}**\n` +
          `• **Izin Kategori:** ${isCategorySynced}`,
        inline: true,
      }
    );

  if (channel.topic) {
    embed.addFields({
      name: '📝 Topik / Deskripsi Saluran',
      value: `>>> ${channel.topic.length > 500 ? channel.topic.substring(0, 500) + '...' : channel.topic}`,
      inline: false,
    });
  }

  if (channel.isVoiceBased()) {
    const bitrateKbps = channel.bitrate ? Math.round(channel.bitrate / 1000) : 64;
    const userLimitText = channel.userLimit ? `${channel.userLimit} Anggota` : 'Tanpa Batas (Bebas)';
    embed.addFields({
      name: '🎙️ Konfigurasi Suara (Voice Channel)',
      value: `• **Kualitas Bitrate:** \`${bitrateKbps} kbps\`\n• **Batas Pengguna (User Limit):** \`${userLimitText}\``,
      inline: false,
    });
  }

  embed
    .setFooter({
      text: `${guild.name} • Manajemen Saluran Discord`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();

  // Komponen 1: Channel Selector
  const channelSelectMenu = new ChannelSelectMenuBuilder()
    .setCustomId('chan_select_menu')
    .setPlaceholder('🔍 Pilih Saluran atau Kategori Lain...')
    .setChannelTypes(
      ChannelType.GuildText,
      ChannelType.GuildVoice,
      ChannelType.GuildAnnouncement,
      ChannelType.GuildStageVoice,
      ChannelType.GuildForum,
      ChannelType.GuildCategory
    );
  const row1ChannelSelect = new ActionRowBuilder().addComponents(channelSelectMenu);

  // Komponen 2: Sub-View Menu Selector
  let row2Action;

  if (subView === 'slowmode') {
    const slowmodeSelect = new StringSelectMenuBuilder()
      .setCustomId(`chan_slow_menu|${channel.id}`)
      .setPlaceholder('⏱️ Pilih Durasi Jeda Pesan (Slowmode)...')
      .addOptions(
        SLOWMODE_OPTIONS.map((opt) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(opt.label)
            .setValue(opt.value)
            .setDescription(opt.desc)
            .setEmoji(opt.emoji)
            .setDefault(String(slowmodeSecs) === opt.value)
        )
      );
    row2Action = new ActionRowBuilder().addComponents(slowmodeSelect);
  } else if (subView === 'category') {
    const categories = guild.channels.cache
      .filter((c) => c.type === ChannelType.GuildCategory)
      .sort((a, b) => a.rawPosition - b.rawPosition);

    const catOptions = [
      new StringSelectMenuOptionBuilder()
        .setLabel('❌ Lepaskan dari Kategori (Jadikan Root)')
        .setValue('none')
        .setDescription('Pindahkan saluran ke tingkat atas tanpa kategori induk')
        .setEmoji('📂')
        .setDefault(!channel.parentId),
    ];

    categories.forEach((cat) => {
      if (catOptions.length < 25) {
        catOptions.push(
          new StringSelectMenuOptionBuilder()
            .setLabel(cat.name.substring(0, 100))
            .setValue(cat.id)
            .setDescription(`Pindahkan ke kategori [${cat.name}]`)
            .setEmoji('📁')
            .setDefault(channel.parentId === cat.id)
        );
      }
    });

    const categorySelect = new StringSelectMenuBuilder()
      .setCustomId(`chan_cat_menu|${channel.id}`)
      .setPlaceholder('📁 Pilih Kategori Tujuan Saluran...')
      .addOptions(catOptions);
    row2Action = new ActionRowBuilder().addComponents(categorySelect);
  } else {
    // Menu Aksi Dropdown
    const actionSelect = new StringSelectMenuBuilder()
      .setCustomId(`chan_action_menu|${channel.id}`)
      .setPlaceholder('⚙️ Pilih Tindakan Konfigurasi Saluran...')
      .addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel('Atur Slowmode Saluran')
          .setValue('open_slowmode')
          .setDescription('Pilih jeda waktu pengiriman pesan (0s s/d 6 jam)')
          .setEmoji('⏱️'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Pindahkan ke Kategori Lain')
          .setValue('open_category')
          .setDescription('Pindahkan posisi saluran ke dalam kategori tertentu')
          .setEmoji('📁'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Sinkronkan Izin Kategori (Sync Permissions)')
          .setValue('sync_permissions')
          .setDescription('Sesuaikan izin saluran agar persis dengan kategori induk')
          .setEmoji('🔀'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Arsipkan Saluran (Archive Channel)')
          .setValue('archive_channel')
          .setDescription('Jadikan saluran Read-Only dan tandai sebagai arsip')
          .setEmoji('📦'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Nuke / Reset Bersih Obrolan')
          .setValue('open_nuke')
          .setDescription('Bersihkan riwayat percakapan saluran dari awal')
          .setEmoji('💥'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Duplikasi Saluran Ini (Clone)')
          .setValue('clone_channel')
          .setDescription('Buat salinan baru dengan permission & setting yang sama')
          .setEmoji('📋')
      );
    row2Action = new ActionRowBuilder().addComponents(actionSelect);
  }

  // Komponen 3: Baris Tombol Aksi Cepat
  const isVoiceType = channel.isVoiceBased();

  const btnLock = new ButtonBuilder()
    .setCustomId(`${isLocked ? 'chan_unlock' : 'chan_lock'}|${channel.id}`)
    .setLabel(isLocked ? 'Buka Kunci' : 'Kunci Saluran')
    .setStyle(isLocked ? ButtonStyle.Success : ButtonStyle.Secondary)
    .setEmoji(isLocked ? '🔓' : '🔒');

  const btnHide = new ButtonBuilder()
    .setCustomId(`${isHidden ? 'chan_unhide' : 'chan_hide'}|${channel.id}`)
    .setLabel(isHidden ? 'Tampilkan' : 'Sembunyikan')
    .setStyle(isHidden ? ButtonStyle.Success : ButtonStyle.Secondary)
    .setEmoji(isHidden ? '👁️' : '🕶️');

  const btnNsfw = new ButtonBuilder()
    .setCustomId(`chan_nsfw|${channel.id}`)
    .setLabel(isNsfw ? 'Nonaktif NSFW' : 'Aktifkan NSFW')
    .setStyle(isNsfw ? ButtonStyle.Danger : ButtonStyle.Secondary)
    .setEmoji('🔞')
    .setDisabled(isVoiceType);

  const btnRename = new ButtonBuilder()
    .setCustomId(`chan_edit_name|${channel.id}`)
    .setLabel('Ubah Nama')
    .setStyle(ButtonStyle.Primary)
    .setEmoji('✏️');

  let btnExtra;
  if (isVoiceType) {
    btnExtra = new ButtonBuilder()
      .setCustomId(`chan_edit_voice|${channel.id}`)
      .setLabel('Voice Setting')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🎙️');
  } else {
    btnExtra = new ButtonBuilder()
      .setCustomId(`chan_edit_topic|${channel.id}`)
      .setLabel('Ubah Topik')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('📝');
  }

  const row3Buttons = new ActionRowBuilder().addComponents(btnLock, btnHide, btnNsfw, btnRename, btnExtra);

  // Komponen 4: Baris Tombol Utilitas & Zona Bahaya
  const btnNuke = new ButtonBuilder()
    .setCustomId(`chan_nuke|${channel.id}`)
    .setLabel('Nuke Saluran')
    .setStyle(ButtonStyle.Danger)
    .setEmoji('💥');

  const btnArchive = new ButtonBuilder()
    .setCustomId(`chan_archive|${channel.id}`)
    .setLabel('Arsipkan')
    .setStyle(ButtonStyle.Secondary)
    .setEmoji('📦');

  const btnClone = new ButtonBuilder()
    .setCustomId(`chan_clone|${channel.id}`)
    .setLabel('Duplikasi')
    .setStyle(ButtonStyle.Secondary)
    .setEmoji('📋');

  const btnDelete = new ButtonBuilder()
    .setCustomId(`chan_delete|${channel.id}`)
    .setLabel('Hapus')
    .setStyle(ButtonStyle.Danger)
    .setEmoji('🗑️');

  const btnBackMain = new ButtonBuilder()
    .setCustomId('chan_back_main')
    .setLabel('Menu Setup')
    .setStyle(ButtonStyle.Secondary)
    .setEmoji('🏠');

  const row4Buttons = new ActionRowBuilder().addComponents(btnNuke, btnArchive, btnClone, btnDelete, btnBackMain);

  return {
    embed,
    components: [row1ChannelSelect, row2Action, row3Buttons, row4Buttons],
  };
}

/**
 * Membangun Dashboard Pengelolaan Kategori Tingkat Lanjut (Category Management)
 * @param {string} guildId
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').CategoryChannel} category
 * @param {string} [subView='main']
 */
function buildCategoryDashboard(guildId, guild, category, subView = 'main') {
  const everyoneRole = guild.roles.everyone;
  const overwrites = category.permissionOverwrites?.cache?.get(everyoneRole.id);

  // Status Kategori
  const isSendDenied = overwrites ? overwrites.deny.has(PermissionsBitField.Flags.SendMessages) : false;
  const isViewDenied = overwrites ? overwrites.deny.has(PermissionsBitField.Flags.ViewChannel) : false;
  const isCatLocked = isSendDenied;
  const isCatHidden = isViewDenied;

  // Dapatkan seluruh saluran anak (Children channels)
  const children = guild.channels.cache
    .filter((c) => c.parentId === category.id)
    .sort((a, b) => a.rawPosition - b.rawPosition);

  const textChildren = children.filter((c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement);
  const voiceChildren = children.filter((c) => c.isVoiceBased());
  const forumChildren = children.filter((c) => c.type === ChannelType.GuildForum);
  const totalChildren = children.size;

  // Hitung sinkronisasi izin anak
  const syncedCount = children.filter((c) => c.permissionsLocked).size;
  const desyncedCount = totalChildren - syncedCount;

  // Sub-view: Konfirmasi Hapus Kategori
  if (subView === 'delete_confirm') {
    const confirmEmbed = new EmbedBuilder()
      .setColor(config.colors.danger || '#EF4444')
      .setTitle(`⚠️ Konfirmasi Hapus Kategori: ${category.name}`)
      .setDescription(
        `Anda sedang dalam proses **menghapus kategori** \`${category.name}\`.\n\n` +
        `• **Total Saluran di Dalamnya:** **${totalChildren} Saluran**\n\n` +
        `👉 **Pilih Cara Penghapusan:**\n` +
        `1. **Hapus Kategori Saja (Simpan Saluran):** Kategori dihapus, tetapi semua ${totalChildren} saluran di dalamnya akan diselamatkan dan dipindah ke Root (tanpa kategori).\n` +
        `2. **Hapus Kategori & Seluruh Isinya:** Kategori DAN seluruh ${totalChildren} saluran di dalamnya akan **dihapus permanen** sekaligus dari Discord!`
      )
      .setFooter({ text: `${guild.name} • Manajemen Kategori`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    const deleteRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`cat_del_keep_children|${category.id}`)
        .setLabel('Hapus Kategori Saja (Simpan Saluran)')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('📂'),
      new ButtonBuilder()
        .setCustomId(`cat_del_all_children|${category.id}`)
        .setLabel('Hapus Kategori & Semua Salurannya')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🗑️'),
      new ButtonBuilder()
        .setCustomId(`chan_del_cancel|${category.id}`)
        .setLabel('Batal')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('❌')
    );

    return { embed: confirmEmbed, components: [deleteRow] };
  }

  // Sub-view: Konfirmasi Kloning Kategori
  if (subView === 'clone_confirm') {
    const cloneEmbed = new EmbedBuilder()
      .setColor('#3B82F6')
      .setTitle(`📋 Duplikasi / Kloning Kategori: ${category.name}`)
      .setDescription(
        `Anda sedang menggandakan kategori **${category.name}**.\n\n` +
        `👉 **Pilih Mode Duplikasi:**\n` +
        `1. **Kloning Kategori Kosong:** Membuat kategori baru dengan izin dan nama yang sama, tanpa membuat saluran di dalamnya.\n` +
        `2. **Kloning Kategori Lengkap:** Membuat kategori baru DAN menduplikasi seluruh ${totalChildren} saluran yang ada di dalamnya!`
      )
      .setFooter({ text: `${guild.name} • Duplikasi Kategori`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTimestamp();

    const cloneRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`cat_clone_empty|${category.id}`)
        .setLabel('Kloning Kategori Kosong')
        .setStyle(ButtonStyle.Primary)
        .setEmoji('📁'),
      new ButtonBuilder()
        .setCustomId(`cat_clone_full|${category.id}`)
        .setLabel('Kloning Lengkap (+ Saluran)')
        .setStyle(ButtonStyle.Success)
        .setEmoji('📋'),
      new ButtonBuilder()
        .setCustomId(`chan_del_cancel|${category.id}`)
        .setLabel('Batal')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('❌')
    );

    return { embed: cloneEmbed, components: [cloneRow] };
  }

  // Format Daftar Saluran Anak
  let childrenSummary = '_Tidak ada saluran di dalam kategori ini._';
  if (totalChildren > 0) {
    const items = children.map((c) => {
      const icon = c.isVoiceBased() ? '🔊' : c.type === ChannelType.GuildForum ? '📋' : '💬';
      const syncStatus = c.permissionsLocked ? '`[🟢 Sync]`' : '`[🟡 Desync]`';
      return `${icon} <#${c.id}> ${syncStatus}`;
    });
    childrenSummary = items.slice(0, 15).join('\n') + (items.length > 15 ? `\n*...dan ${items.length - 15} saluran lainnya*` : '');
  }

  const embed = new EmbedBuilder()
    .setColor(isCatLocked ? (config.colors.danger || '#EF4444') : '#3B82F6')
    .setTitle(`📂 Panel Pengelolaan Kategori: ${category.name}`)
    .setDescription(
      `Kelola kategori induk, lakukan **Bulk Action (Kunci/Buka Massal)** pada seluruh saluran anak, dan sinkronkan izin secara menyeluruh.`
    )
    .addFields(
      {
        name: '📌 Informasi Kategori',
        value:
          `• **Nama Kategori:** \`${category.name}\`\n` +
          `• **ID Kategori:** \`${category.id}\`\n` +
          `• **Posisi:** #${category.rawPosition}\n` +
          `• **Total Saluran:** **${totalChildren} saluran** (\`${textChildren.size} Teks\`, \`${voiceChildren.size} Voice\`, \`${forumChildren.size} Forum\`)`,
        inline: true,
      },
      {
        name: '🛡️ Status Keamanan & Akses Kategori',
        value:
          `• **Status Kunci:** ${isCatLocked ? '🔒 **Terkunci (Lockdown)**' : '🔓 **Terbuka**'}\n` +
          `• **Visibilitas:** ${isCatHidden ? '🕶️ **Tersembunyi (Hidden)**' : '👁️ **Publik**'}\n` +
          `• **Sinkronisasi Saluran:** **${syncedCount}/${totalChildren} Tersinkron** ${desyncedCount > 0 ? `(⚠️ ${desyncedCount} Kustom)` : '✅'}\n` +
          `• **Status Relasi:** Kategori Induk Aktif`,
        inline: true,
      },
      {
        name: `📋 Saluran di Dalam Kategori Ini (${totalChildren})`,
        value: childrenSummary,
        inline: false,
      }
    )
    .setFooter({ text: `${guild.name} • Manajemen Kategori Discord`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
    .setTimestamp();

  // Komponen 1: Channel/Category Selector
  const channelSelectMenu = new ChannelSelectMenuBuilder()
    .setCustomId('chan_select_menu')
    .setPlaceholder('🔍 Pilih Saluran atau Kategori Lain...')
    .setChannelTypes(
      ChannelType.GuildText,
      ChannelType.GuildVoice,
      ChannelType.GuildAnnouncement,
      ChannelType.GuildStageVoice,
      ChannelType.GuildForum,
      ChannelType.GuildCategory
    );
  const row1ChannelSelect = new ActionRowBuilder().addComponents(channelSelectMenu);

  // Komponen 2: Dropdown Menu Aksi Kategori
  const catActionMenu = new StringSelectMenuBuilder()
    .setCustomId(`cat_action_menu|${category.id}`)
    .setPlaceholder('⚙️ Pilih Tindakan Massal (Bulk Action) Kategori...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Kunci Massal Kategori & Saluran')
        .setValue('bulk_lock')
        .setDescription('Kunci izin kirim pesan di kategori dan seluruh saluran anaknya')
        .setEmoji('🔒'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Buka Kunci Massal Kategori & Saluran')
        .setValue('bulk_unlock')
        .setDescription('Buka kembali izin kirim pesan pada kategori & seluruh saluran')
        .setEmoji('🔓'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Sembunyikan Massal Kategori (Hide)')
        .setValue('bulk_hide')
        .setDescription('Sembunyikan kategori & seluruh isinya dari @everyone')
        .setEmoji('🕶️'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Tampilkan Massal Kategori (Unhide)')
        .setValue('bulk_unhide')
        .setDescription('Munculkan kembali kategori & isinya untuk @everyone')
        .setEmoji('👁️'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Sinkronkan Semua Saluran Anak (Bulk Sync)')
        .setValue('bulk_sync')
        .setDescription(`Paksa ${totalChildren} saluran menyelaraskan izin dengan kategori`)
        .setEmoji('🔀'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Buat Saluran Baru di Kategori Ini')
        .setValue('create_child_channel')
        .setDescription('Tambah saluran teks atau suara langsung di bawah kategori ini')
        .setEmoji('➕')
    );
  const row2CatMenu = new ActionRowBuilder().addComponents(catActionMenu);

  // Komponen 3: Baris Tombol Aksi Massal Kategori
  const btnCatLock = new ButtonBuilder()
    .setCustomId(`${isCatLocked ? 'cat_bulk_unlock' : 'cat_bulk_lock'}|${category.id}`)
    .setLabel(isCatLocked ? 'Buka Kunci Massal' : 'Kunci Massal')
    .setStyle(isCatLocked ? ButtonStyle.Success : ButtonStyle.Secondary)
    .setEmoji(isCatLocked ? '🔓' : '🔒');

  const btnCatHide = new ButtonBuilder()
    .setCustomId(`${isCatHidden ? 'cat_bulk_unhide' : 'cat_bulk_hide'}|${category.id}`)
    .setLabel(isCatHidden ? 'Munculkan Massal' : 'Sembunyikan Massal')
    .setStyle(isCatHidden ? ButtonStyle.Success : ButtonStyle.Secondary)
    .setEmoji(isCatHidden ? '👁️' : '🕶️');

  const btnCatSync = new ButtonBuilder()
    .setCustomId(`cat_bulk_sync|${category.id}`)
    .setLabel('Sinkronkan Semua')
    .setStyle(ButtonStyle.Primary)
    .setEmoji('🔀')
    .setDisabled(totalChildren === 0);

  const btnCatRename = new ButtonBuilder()
    .setCustomId(`cat_edit_name|${category.id}`)
    .setLabel('Ubah Nama Kategori')
    .setStyle(ButtonStyle.Secondary)
    .setEmoji('✏️');

  const btnCatAddChild = new ButtonBuilder()
    .setCustomId(`cat_add_child|${category.id}`)
    .setLabel('Tambah Saluran')
    .setStyle(ButtonStyle.Success)
    .setEmoji('➕');

  const row3Buttons = new ActionRowBuilder().addComponents(btnCatLock, btnCatHide, btnCatSync, btnCatRename, btnCatAddChild);

  // Komponen 4: Utilitas & Hapus Kategori
  const btnCatClone = new ButtonBuilder()
    .setCustomId(`cat_clone|${category.id}`)
    .setLabel('Duplikasi Kategori')
    .setStyle(ButtonStyle.Secondary)
    .setEmoji('📋');

  const btnCatRefresh = new ButtonBuilder()
    .setCustomId(`cat_refresh|${category.id}`)
    .setLabel('Segarkan')
    .setStyle(ButtonStyle.Secondary)
    .setEmoji('🔄');

  const btnCatDelete = new ButtonBuilder()
    .setCustomId(`cat_delete|${category.id}`)
    .setLabel('Hapus Kategori')
    .setStyle(ButtonStyle.Danger)
    .setEmoji('🗑️');

  const btnCatBackMain = new ButtonBuilder()
    .setCustomId('chan_back_main')
    .setLabel('Menu Setup')
    .setStyle(ButtonStyle.Secondary)
    .setEmoji('🏠');

  const row4Buttons = new ActionRowBuilder().addComponents(btnCatClone, btnCatRefresh, btnCatDelete, btnCatBackMain);

  return {
    embed,
    components: [row1ChannelSelect, row2CatMenu, row3Buttons, row4Buttons],
  };
}

/**
 * Membangun Tampilan Overview Server saat belum ada saluran yang dipilih
 * @param {import('discord.js').Guild} guild
 */
function buildChannelOverviewDashboard(guild) {
  const allChannels = guild.channels.cache;
  const textCount = allChannels.filter((c) => c.type === ChannelType.GuildText).size;
  const voiceCount = allChannels.filter((c) => c.isVoiceBased()).size;
  const annCount = allChannels.filter((c) => c.type === ChannelType.GuildAnnouncement).size;
  const catCount = allChannels.filter((c) => c.type === ChannelType.GuildCategory).size;
  const stageCount = allChannels.filter((c) => c.type === ChannelType.GuildStageVoice).size;
  const forumCount = allChannels.filter((c) => c.type === ChannelType.GuildForum).size;
  const totalCount = allChannels.size;

  // Ambil Kategori Utama dengan Ringkasan Salurannya
  const categories = allChannels
    .filter((c) => c.type === ChannelType.GuildCategory)
    .sort((a, b) => a.rawPosition - b.rawPosition);

  const catListLines = categories.map((cat) => {
    const childCount = allChannels.filter((c) => c.parentId === cat.id).size;
    return `• 📂 **${cat.name}** (\`${childCount} saluran\`)`;
  });

  const catSummary = catListLines.length > 0
    ? catListLines.slice(0, 8).join('\n') + (catListLines.length > 8 ? `\n*...dan ${catListLines.length - 8} kategori lainnya*` : '')
    : '_Belum ada kategori yang dibuat di server ini._';

  const embed = new EmbedBuilder()
    .setColor(config.colors.primary || '#5865F2')
    .setTitle(`📁 Pusat Manajemen Saluran & Kategori — ${guild.name}`)
    .setDescription(
      `Selamat datang di **Pusat Pengaturan Saluran & Kategori Terpadu**!\n\n` +
      `Gunakan panel interaktif ini untuk mengelola saluran teks, suara, dan kategori:\n` +
      `• 📂 **Manajemen Kategori:** Kunci/buka massal, sembunyikan massal, dan sinkronkan izin seluruh kategori.\n` +
      `• 🔒 **Kunci / Buka Saluran (Lockdown):** Penguncian cepat tanpa merusak hak akses role lain.\n` +
      `• 💥 **Channel Nuke:** Reset dan bersihkan riwayat obrolan saluran dalam 1-klik.\n` +
      `• 📦 **Arsip Saluran (Archive):** Kunci dan amankan saluran lampau ke mode Read-Only.\n` +
      `• ⏱️ **Slowmode & Voice Settings:** Ubah jeda pesan, kualitas audio bitrate, dan batas anggota.\n` +
      `• ➕ **Buat Saluran & Kategori Baru** langsung melalui formulir popup.`
    )
    .addFields(
      {
        name: '📊 Ringkasan Saluran Server',
        value:
          `• 💬 **Saluran Teks:** \`${textCount}\` channel\n` +
          `• 🔊 **Saluran Suara:** \`${voiceCount}\` channel\n` +
          `• 📢 **Pengumuman:** \`${annCount}\` channel\n` +
          `• 📁 **Kategori:** \`${catCount}\` kategori\n` +
          (stageCount > 0 ? `• 🎭 **Panggung (Stage):** \`${stageCount}\` channel\n` : '') +
          (forumCount > 0 ? `• 📋 **Forum:** \`${forumCount}\` forum\n` : '') +
          `• 🌐 **Total Saluran Keseluruhan:** \`${totalCount}\` saluran`,
        inline: true,
      },
      {
        name: `📂 Daftar Kategori Server (${catCount})`,
        value: catSummary,
        inline: true,
      },
      {
        name: '👉 Langkah Penggunaan',
        value:
          `1. Pilih salah satu **saluran atau kategori** melalui dropdown di bawah.\n` +
          `2. Atau klik tombol hijau **Buat Saluran** atau **Buat Kategori** untuk menambah baru.\n` +
          `3. Seluruh kontrol tombol dan menu opsi otomatis menyesuaikan dengan tipe yang dipilih.`,
        inline: false,
      }
    )
    .setThumbnail(guild.iconURL({ dynamic: true }))
    .setFooter({
      text: `${guild.name} • Pilih saluran atau kategori di bawah untuk memulai`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();

  // Channel Select Menu
  const channelSelectMenu = new ChannelSelectMenuBuilder()
    .setCustomId('chan_select_menu')
    .setPlaceholder('🔍 Pilih Saluran atau Kategori yang Ingin Dikelola...')
    .setChannelTypes(
      ChannelType.GuildText,
      ChannelType.GuildVoice,
      ChannelType.GuildAnnouncement,
      ChannelType.GuildStageVoice,
      ChannelType.GuildForum,
      ChannelType.GuildCategory
    );
  const row1ChannelSelect = new ActionRowBuilder().addComponents(channelSelectMenu);

  // Quick Action Buttons
  const row2Buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('chan_create_btn')
      .setLabel('Buat Saluran Baru')
      .setStyle(ButtonStyle.Success)
      .setEmoji('➕'),
    new ButtonBuilder()
      .setCustomId('cat_create_btn')
      .setLabel('Buat Kategori Baru')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('📁'),
    new ButtonBuilder()
      .setCustomId('chan_refresh|overview')
      .setLabel('Segarkan Status')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄'),
    new ButtonBuilder()
      .setCustomId('chan_back_main')
      .setLabel('Setup Utama')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🏠')
  );

  return {
    embed,
    components: [row1ChannelSelect, row2Buttons],
  };
}

module.exports = {
  buildChannelDashboard,
  buildCategoryDashboard,
  buildChannelOverviewDashboard,
  getChannelTypeName,
  formatSeconds,
  SLOWMODE_OPTIONS,
};
