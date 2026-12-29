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

const SLOWMODE_OPTIONS = [
  { label: 'Matikan Slowmode (0 detik)', value: '0', desc: 'Bebas mengirim pesan tanpa jeda' },
  { label: '5 Detik', value: '5', desc: 'Jeda 5 detik per pesan' },
  { label: '10 Detik', value: '10', desc: 'Jeda 10 detik per pesan' },
  { label: '15 Detik', value: '15', desc: 'Jeda 15 detik per pesan' },
  { label: '30 Detik', value: '30', desc: 'Jeda 30 detik per pesan' },
  { label: '1 Menit', value: '60', desc: 'Jeda 1 menit per pesan' },
  { label: '2 Menit', value: '120', desc: 'Jeda 2 menit per pesan' },
  { label: '5 Menit', value: '300', desc: 'Jeda 5 menit per pesan' },
  { label: '10 Menit', value: '600', desc: 'Jeda 10 menit per pesan' },
  { label: '15 Menit', value: '900', desc: 'Jeda 15 menit per pesan' },
  { label: '30 Menit', value: '1800', desc: 'Jeda 30 menit per pesan' },
  { label: '1 Jam', value: '3600', desc: 'Jeda 1 jam per pesan' },
  { label: '2 Jam', value: '7200', desc: 'Jeda 2 jam per pesan' },
  { label: '6 Jam (Maksimal)', value: '21600', desc: 'Jeda 6 jam per pesan' },
];

function getChannelTypeName(type) {
  switch (type) {
    case ChannelType.GuildText:
      return 'Text Channel';
    case ChannelType.GuildVoice:
      return 'Voice Channel';
    case ChannelType.GuildAnnouncement:
      return 'Announcement';
    case ChannelType.GuildCategory:
      return 'Kategori';
    case ChannelType.GuildStageVoice:
      return 'Stage Channel';
    case ChannelType.GuildForum:
      return 'Forum Channel';
    default:
      return 'Saluran Discord';
  }
}

function formatSeconds(seconds) {
  if (!seconds || seconds <= 0) return 'Nonaktif';
  if (seconds < 60) return `${seconds} detik`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} menit`;
  const hrs = seconds / 3600;
  return `${Number.isInteger(hrs) ? hrs : hrs.toFixed(1)} jam`;
}

function buildCreateChannelView(guild, parentCategory = null) {
  const parentId = parentCategory ? parentCategory.id : 'root';
  const parentLabel = parentCategory ? `Kategori **${parentCategory.name}**` : 'Root (tanpa kategori)';

  const embed = new EmbedBuilder()
    .setColor('#2B2D31')
    .setTitle('Buat Saluran Baru')
    .setDescription(
      `Tujuan penempatan: ${parentLabel}\n` +
      'Pilih tipe saluran yang ingin dibuat di menu bawah untuk membuka formulir konfigurasi.'
    )
    .setFooter({ text: guild.name });

  const typeSelect = new StringSelectMenuBuilder()
    .setCustomId(`chan_flow_select_type|${parentId}`)
    .setPlaceholder('Pilih tipe saluran baru...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Text Channel')
        .setValue(String(ChannelType.GuildText))
        .setDescription('Saluran obrolan teks standar'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Voice Channel')
        .setValue(String(ChannelType.GuildVoice))
        .setDescription('Saluran suara & live stream'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Announcement Channel')
        .setValue(String(ChannelType.GuildAnnouncement))
        .setDescription('Saluran pengumuman resmi (khusus server Community)'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Forum Channel')
        .setValue(String(ChannelType.GuildForum))
        .setDescription('Saluran diskusi berbasis thread (khusus server Community)'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Stage Channel')
        .setValue(String(ChannelType.GuildStageVoice))
        .setDescription('Saluran panggung podcast & acara suara')
    );

  const backCustomId = parentCategory ? `chan_del_cancel|${parentCategory.id}` : 'chan_refresh|overview';

  const rowBack = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(backCustomId)
      .setLabel('Batal & Kembali')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embed,
    components: [new ActionRowBuilder().addComponents(typeSelect), rowBack],
  };
}

/**
 * Membangun Dashboard Saluran atau Kategori Secara Dinamis
 * @param {string} guildId
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').GuildChannel|null} [channel=null]
 * @param {string} [subView='main'] 'main' | 'slowmode' | 'category' | 'voice_move' | 'create_channel' | 'delete_confirm' | 'nuke_confirm' | 'clone_confirm'
 * @param {string|null} [notice=null]
 */
function buildChannelDashboard(guildId, guild, channel = null, subView = 'main', notice = null) {
  if (!channel) {
    if (subView === 'create_channel') {
      return buildCreateChannelView(guild, null);
    }
    return buildChannelOverviewDashboard(guild, notice);
  }

  if (channel.type === ChannelType.GuildCategory) {
    if (subView === 'create_channel') {
      return buildCreateChannelView(guild, channel);
    }
    return buildCategoryDashboard(guildId, guild, channel, subView, notice);
  }

  const everyoneRole = guild.roles.everyone;
  const overwrites = channel.permissionOverwrites?.cache?.get(everyoneRole.id);
  const isVoiceType = channel.isVoiceBased();

  const isSendDenied = overwrites ? overwrites.deny.has(PermissionsBitField.Flags.SendMessages) : false;
  const isConnectDenied = overwrites ? overwrites.deny.has(PermissionsBitField.Flags.Connect) : false;
  const isLocked = isVoiceType ? isConnectDenied : isSendDenied;
  const isHidden = overwrites ? overwrites.deny.has(PermissionsBitField.Flags.ViewChannel) : false;
  const isNsfw = Boolean(channel.nsfw);
  const slowmodeSecs = channel.rateLimitPerUser || 0;
  const syncLabel = channel.parent
    ? channel.permissionsLocked
      ? 'Sinkron dengan kategori'
      : 'Kustom (tidak sinkron)'
    : 'Tanpa kategori induk';

  // Sub-view: Konfirmasi Hapus Saluran
  if (subView === 'delete_confirm') {
    const confirmEmbed = new EmbedBuilder()
      .setColor('#ED4245')
      .setTitle(`Konfirmasi Hapus Permanen: #${channel.name}`)
      .setDescription(
        `Anda akan menghapus saluran <#${channel.id}> (\`${channel.id}\`) secara permanen.\n` +
        `Seluruh riwayat pesan dan lampiran di dalamnya tidak dapat dipulihkan.`
      )
      .addFields(
        { name: 'Tipe', value: `\`${getChannelTypeName(channel.type)}\``, inline: true },
        { name: 'Kategori', value: channel.parent ? `\`${channel.parent.name}\`` : '`Root`', inline: true }
      )
      .setFooter({ text: guild.name });

    const confirmRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`chan_del_confirm|${channel.id}`)
        .setLabel('Hapus Permanen')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(`chan_del_cancel|${channel.id}`)
        .setLabel('Batal')
        .setStyle(ButtonStyle.Secondary)
    );

    return { embed: confirmEmbed, components: [confirmRow] };
  }

  // Sub-view: Konfirmasi Nuke / Reset Bersih
  if (subView === 'nuke_confirm') {
    const nukeEmbed = new EmbedBuilder()
      .setColor('#F59E0B')
      .setTitle(`Konfirmasi Reset Bersih (Nuke): #${channel.name}`)
      .setDescription(
        `Saluran <#${channel.id}> akan diduplikasi dengan seluruh izin, posisi, kategori, dan topiknya, lalu saluran lama dihapus agar riwayat obrolan kembali bersih.\n\n` +
        `Catatan: ID saluran akan berubah. Jika saluran ini dipakai oleh modul bot lain (log/welcome/tiket), perbarui referensinya setelah reset.`
      )
      .setFooter({ text: guild.name });

    const nukeRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`chan_nuke_confirm|${channel.id}`)
        .setLabel('Eksekusi Reset Bersih')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(`chan_del_cancel|${channel.id}`)
        .setLabel('Batal')
        .setStyle(ButtonStyle.Secondary)
    );

    return { embed: nukeEmbed, components: [nukeRow] };
  }

  // Sub-view: Pindahkan Semua Member Voice ke Saluran Lain
  if (subView === 'voice_move' && isVoiceType) {
    const activeMembers = channel.members ? channel.members.size : 0;
    const moveEmbed = new EmbedBuilder()
      .setColor('#2B2D31')
      .setTitle(`Pindahkan Semua Anggota: ${channel.name}`)
      .setDescription(
        `Terdapat **${activeMembers} anggota** di dalam <#${channel.id}>.\n` +
        'Pilih saluran suara tujuan di bawah untuk memindahkan seluruh anggota secara serentak.'
      )
      .setFooter({ text: guild.name });

    const targetSelect = new ChannelSelectMenuBuilder()
      .setCustomId(`chan_vc_move_target|${channel.id}`)
      .setPlaceholder('Pilih saluran voice tujuan...')
      .setChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice)
      .setMaxValues(1);

    const rowBack = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`chan_del_cancel|${channel.id}`)
        .setLabel('Kembali')
        .setStyle(ButtonStyle.Secondary)
    );

    return {
      embed: moveEmbed,
      components: [new ActionRowBuilder().addComponents(targetSelect), rowBack],
    };
  }

  // Embed Utama Pengelolaan Saluran
  const embed = new EmbedBuilder()
    .setColor(isLocked ? '#ED4245' : '#2B2D31')
    .setAuthor({
      name: `${guild.name} • Manajemen Saluran`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(`${isVoiceType ? 'Voice' : 'Saluran'}: ${isVoiceType ? channel.name : `#${channel.name}`}`)
    .setDescription(
      (notice ? `> ${notice}\n\n` : '') +
      `Kelola konfigurasi, akses \`@everyone\`, posisi, dan tindakan cepat untuk <#${channel.id}>.`
    )
    .addFields(
      {
        name: 'Informasi',
        value:
          `**Tipe:** \`${getChannelTypeName(channel.type)}\`\n` +
          `**ID:** \`${channel.id}\`\n` +
          `**Kategori:** ${channel.parent ? `\`${channel.parent.name}\`` : '`Root`'}\n` +
          `**Posisi:** \`#${channel.rawPosition + 1}\`  •  Dibuat <t:${Math.floor(channel.createdTimestamp / 1000)}:R>`,
        inline: true,
      },
      {
        name: 'Akses & Status',
        value:
          `**Kunci:** \`${isLocked ? 'Terkunci' : 'Terbuka'}\`\n` +
          `**Visibilitas:** \`${isHidden ? 'Tersembunyi' : 'Publik'}\`\n` +
          (isVoiceType
            ? `**Bitrate:** \`${Math.round((channel.bitrate || 64000) / 1000)} kbps\`\n**Kapasitas:** \`${channel.members?.size || 0} / ${channel.userLimit || '∞'}\``
            : `**Slowmode:** \`${formatSeconds(slowmodeSecs)}\`\n**NSFW:** \`${isNsfw ? 'Aktif' : 'Nonaktif'}\``) +
          `\n**Sinkronisasi:** \`${syncLabel}\``,
        inline: true,
      }
    )
    .setFooter({ text: 'Pilih saluran/kategori lain di menu atas atau gunakan tombol kontrol di bawah.' });

  if (!isVoiceType && channel.topic) {
    embed.addFields({
      name: 'Topik Saluran',
      value: channel.topic.length > 400 ? `${channel.topic.slice(0, 400)}...` : channel.topic,
      inline: false,
    });
  }

  if (isVoiceType) {
    const vcMembers = channel.members ? Array.from(channel.members.values()) : [];
    const memberPreview =
      vcMembers.length > 0
        ? vcMembers.slice(0, 10).map((m) => `<@${m.id}>`).join(', ') +
          (vcMembers.length > 10 ? ` *(+${vcMembers.length - 10} lainnya)*` : '')
        : '*Tidak ada anggota di dalam saluran ini.*';

    embed.addFields({
      name: `Anggota Aktif (${vcMembers.length})`,
      value: memberPreview,
      inline: false,
    });
  }

  // Row 1: Channel / Category Selector
  const row1ChannelSelect = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('chan_select_menu')
      .setPlaceholder('Pilih saluran atau kategori lain...')
      .setChannelTypes(
        ChannelType.GuildText,
        ChannelType.GuildVoice,
        ChannelType.GuildAnnouncement,
        ChannelType.GuildStageVoice,
        ChannelType.GuildForum,
        ChannelType.GuildCategory
      )
  );

  // Row 2: Contextual Action Dropdown (Slowmode / Move Category / Actions)
  let row2Action;
  if (subView === 'slowmode') {
    row2Action = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`chan_slow_menu|${channel.id}`)
        .setPlaceholder('Pilih durasi slowmode...')
        .addOptions(
          SLOWMODE_OPTIONS.map((opt) =>
            new StringSelectMenuOptionBuilder()
              .setLabel(opt.label)
              .setValue(opt.value)
              .setDescription(opt.desc)
              .setDefault(String(slowmodeSecs) === opt.value)
          )
        )
    );
  } else if (subView === 'category') {
    const categories = guild.channels.cache
      .filter((c) => c.type === ChannelType.GuildCategory)
      .sort((a, b) => a.rawPosition - b.rawPosition);

    const catOptions = [
      new StringSelectMenuOptionBuilder()
        .setLabel('Lepaskan dari Kategori (Root)')
        .setValue('none')
        .setDescription('Pindahkan saluran ke tingkat atas tanpa kategori')
        .setDefault(!channel.parentId),
    ];

    categories.forEach((cat) => {
      if (catOptions.length < 25) {
        catOptions.push(
          new StringSelectMenuOptionBuilder()
            .setLabel(cat.name.slice(0, 100))
            .setValue(cat.id)
            .setDescription(`Pindahkan ke kategori ${cat.name.slice(0, 75)}`)
            .setDefault(channel.parentId === cat.id)
        );
      }
    });

    row2Action = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`chan_cat_menu|${channel.id}`)
        .setPlaceholder('Pilih kategori tujuan...')
        .addOptions(catOptions)
    );
  } else {
    const actionOptions = [];

    if (!isVoiceType) {
      actionOptions.push(
        new StringSelectMenuOptionBuilder()
          .setLabel('Atur Slowmode')
          .setValue('open_slowmode')
          .setDescription(`Saat ini: ${formatSeconds(slowmodeSecs)}`)
      );
    } else {
      actionOptions.push(
        new StringSelectMenuOptionBuilder()
          .setLabel('Pindahkan Semua Anggota Voice')
          .setValue('vc_open_move')
          .setDescription('Pindahkan seluruh peserta ke saluran suara lain'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Mute Semua di Voice')
          .setValue('vc_mute_all')
          .setDescription('Server-mute seluruh anggota di saluran ini'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Unmute Semua di Voice')
          .setValue('vc_unmute_all')
          .setDescription('Cabut server-mute seluruh anggota di saluran ini'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Keluarkan Semua (Disconnect All)')
          .setValue('vc_disconnect_all')
          .setDescription('Putuskan koneksi seluruh anggota di saluran ini')
      );
    }

    actionOptions.push(
      new StringSelectMenuOptionBuilder()
        .setLabel('Pindahkan Kategori')
        .setValue('open_category')
        .setDescription('Ubah kategori induk saluran ini'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Geser Posisi ke Atas')
        .setValue('move_up')
        .setDescription('Naikkan urutan saluran 1 posisi'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Geser Posisi ke Bawah')
        .setValue('move_down')
        .setDescription('Turunkan urutan saluran 1 posisi'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Sinkronkan Izin Kategori')
        .setValue('sync_permissions')
        .setDescription('Samakan izin saluran dengan kategori induk'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Duplikasi Saluran (Clone)')
        .setValue('clone_channel')
        .setDescription('Buat salinan saluran beserta pengaturannya')
    );

    if (!isVoiceType) {
      actionOptions.push(
        new StringSelectMenuOptionBuilder()
          .setLabel('Arsipkan Saluran (Read-Only)')
          .setValue('archive_channel')
          .setDescription('Kunci penulisan dan beri awalan archived-'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Reset Bersih Obrolan (Nuke)')
          .setValue('open_nuke')
          .setDescription('Duplikasi saluran & hapus seluruh pesan lama')
      );
    }

    row2Action = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`chan_action_menu|${channel.id}`)
        .setPlaceholder('Pilih tindakan lanjutan saluran...')
        .addOptions(actionOptions)
    );
  }

  // Row 3: Kontrol Utama Saluran
  const row3Buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${isLocked ? 'chan_unlock' : 'chan_lock'}|${channel.id}`)
      .setLabel(isLocked ? 'Buka Kunci' : 'Kunci')
      .setStyle(isLocked ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`${isHidden ? 'chan_unhide' : 'chan_hide'}|${channel.id}`)
      .setLabel(isHidden ? 'Tampilkan' : 'Sembunyikan')
      .setStyle(isHidden ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`chan_edit_name|${channel.id}`)
      .setLabel('Ubah Nama')
      .setStyle(ButtonStyle.Primary),
    isVoiceType
      ? new ButtonBuilder()
          .setCustomId(`chan_edit_voice|${channel.id}`)
          .setLabel('Bitrate & Limit')
          .setStyle(ButtonStyle.Secondary)
      : new ButtonBuilder()
          .setCustomId(`chan_edit_topic|${channel.id}`)
          .setLabel('Ubah Topik')
          .setStyle(ButtonStyle.Secondary),
    isVoiceType
      ? new ButtonBuilder()
          .setCustomId(`chan_vc_disconnect_all|${channel.id}`)
          .setLabel('Kosongkan Voice')
          .setStyle(ButtonStyle.Danger)
          .setDisabled(!channel.members || channel.members.size === 0)
      : new ButtonBuilder()
          .setCustomId(`chan_nsfw|${channel.id}`)
          .setLabel(isNsfw ? 'NSFW: ON' : 'NSFW: OFF')
          .setStyle(isNsfw ? ButtonStyle.Danger : ButtonStyle.Secondary)
  );

  // Row 4: Navigasi & Zona Bahaya
  const row4Buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`chan_refresh|${channel.id}`)
      .setLabel('Segarkan')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`chan_delete|${channel.id}`)
      .setLabel('Hapus Saluran')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('chan_refresh|overview')
      .setLabel('Ringkasan')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('chan_back_main')
      .setLabel('Setup Utama')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embed,
    components: [row1ChannelSelect, row2Action, row3Buttons, row4Buttons],
  };
}

/**
 * Membangun Dashboard Pengelolaan Kategori (Bulk Actions, Sort A-Z, Sync, Clone, Delete)
 */
function buildCategoryDashboard(guildId, guild, category, subView = 'main', notice = null) {
  const everyoneRole = guild.roles.everyone;
  const overwrites = category.permissionOverwrites?.cache?.get(everyoneRole.id);

  const isCatLocked = overwrites
    ? overwrites.deny.has(PermissionsBitField.Flags.SendMessages) ||
      overwrites.deny.has(PermissionsBitField.Flags.Connect)
    : false;
  const isCatHidden = overwrites ? overwrites.deny.has(PermissionsBitField.Flags.ViewChannel) : false;

  const children = guild.channels.cache
    .filter((c) => c.parentId === category.id)
    .sort((a, b) => a.rawPosition - b.rawPosition);

  const textChildren = children.filter(
    (c) => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement
  );
  const voiceChildren = children.filter((c) => c.isVoiceBased());
  const forumChildren = children.filter((c) => c.type === ChannelType.GuildForum);
  const totalChildren = children.size;
  const syncedCount = children.filter((c) => c.permissionsLocked).size;
  const desyncedCount = totalChildren - syncedCount;

  // Sub-view: Konfirmasi Hapus Kategori
  if (subView === 'delete_confirm') {
    const confirmEmbed = new EmbedBuilder()
      .setColor('#ED4245')
      .setTitle(`Konfirmasi Hapus Kategori: ${category.name}`)
      .setDescription(
        `Kategori **${category.name}** memiliki **${totalChildren} saluran** di dalamnya.\n\n` +
        '**Pilih metode penghapusan:**\n' +
        `- **Hapus Kategori Saja:** Saluran di dalamnya dipindahkan aman ke Root.\n` +
        `- **Hapus Kategori + Semua Saluran:** Kategori beserta seluruh ${totalChildren} saluran dihapus permanen.`
      )
      .setFooter({ text: guild.name });

    const deleteRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`cat_del_keep_children|${category.id}`)
        .setLabel('Hapus Kategori Saja')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`cat_del_all_children|${category.id}`)
        .setLabel('Hapus + Semua Saluran')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(`chan_del_cancel|${category.id}`)
        .setLabel('Batal')
        .setStyle(ButtonStyle.Secondary)
    );

    return { embed: confirmEmbed, components: [deleteRow] };
  }

  // Sub-view: Konfirmasi Kloning Kategori
  if (subView === 'clone_confirm') {
    const cloneEmbed = new EmbedBuilder()
      .setColor('#2B2D31')
      .setTitle(`Duplikasi Kategori: ${category.name}`)
      .setDescription(
        `Pilih mode duplikasi untuk kategori **${category.name}** (${totalChildren} saluran):\n\n` +
        '- **Kategori Kosong:** Hanya menyalin kategori beserta izinnya.\n' +
        '- **Duplikasi Lengkap:** Menyalin kategori beserta seluruh saluran di dalamnya.'
      )
      .setFooter({ text: guild.name });

    const cloneRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`cat_clone_empty|${category.id}`)
        .setLabel('Kategori Kosong')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`cat_clone_full|${category.id}`)
        .setLabel('Duplikasi Lengkap')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`chan_del_cancel|${category.id}`)
        .setLabel('Batal')
        .setStyle(ButtonStyle.Secondary)
    );

    return { embed: cloneEmbed, components: [cloneRow] };
  }

  let childrenSummary = '*Belum ada saluran di dalam kategori ini.*';
  if (totalChildren > 0) {
    const items = children.map((c) => {
      const typeTag = c.isVoiceBased() ? 'VC' : c.type === ChannelType.GuildForum ? 'Forum' : 'Text';
      const syncTag = c.permissionsLocked ? 'Sync' : 'Kustom';
      return `<#${c.id}> — \`${typeTag}\` • \`${syncTag}\``;
    });
    childrenSummary =
      items.slice(0, 15).join('\n') +
      (items.length > 15 ? `\n*...dan ${items.length - 15} saluran lainnya.*` : '');
  }

  const embed = new EmbedBuilder()
    .setColor(isCatLocked ? '#ED4245' : '#2B2D31')
    .setAuthor({
      name: `${guild.name} • Manajemen Kategori`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(`Kategori: ${category.name}`)
    .setDescription(
      (notice ? `> ${notice}\n\n` : '') +
      'Kelola akses massal untuk seluruh saluran teks maupun voice di dalam kategori ini.'
    )
    .addFields(
      {
        name: 'Informasi',
        value:
          `**ID:** \`${category.id}\`\n` +
          `**Posisi:** \`#${category.rawPosition + 1}\`\n` +
          `**Isi:** \`${totalChildren} saluran\` (${textChildren.size} teks, ${voiceChildren.size} voice${forumChildren.size > 0 ? `, ${forumChildren.size} forum` : ''})`,
        inline: true,
      },
      {
        name: 'Status Akses (@everyone)',
        value:
          `**Kunci:** \`${isCatLocked ? 'Terkunci' : 'Terbuka'}\`\n` +
          `**Visibilitas:** \`${isCatHidden ? 'Tersembunyi' : 'Publik'}\`\n` +
          `**Sinkron:** \`${syncedCount}/${totalChildren}\`${desyncedCount > 0 ? ` (${desyncedCount} kustom)` : ''}`,
        inline: true,
      },
      {
        name: `Daftar Saluran (${totalChildren})`,
        value: childrenSummary,
        inline: false,
      }
    )
    .setFooter({ text: 'Bulk Lock/Unlock berlaku untuk saluran teks maupun voice di dalam kategori.' });

  const row1ChannelSelect = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('chan_select_menu')
      .setPlaceholder('Pilih saluran atau kategori lain...')
      .setChannelTypes(
        ChannelType.GuildText,
        ChannelType.GuildVoice,
        ChannelType.GuildAnnouncement,
        ChannelType.GuildStageVoice,
        ChannelType.GuildForum,
        ChannelType.GuildCategory
      )
  );

  const row2CatMenu = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`cat_action_menu|${category.id}`)
      .setPlaceholder('Pilih tindakan massal kategori...')
      .addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel('Kunci Massal (Teks & Voice)')
          .setValue('bulk_lock')
          .setDescription('Kunci kirim pesan & koneksi voice di seluruh kategori'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Buka Kunci Massal (Teks & Voice)')
          .setValue('bulk_unlock')
          .setDescription('Buka kembali akses di seluruh saluran kategori'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Sembunyikan Massal')
          .setValue('bulk_hide')
          .setDescription('Sembunyikan kategori & seluruh isinya dari @everyone'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Tampilkan Massal')
          .setValue('bulk_unhide')
          .setDescription('Munculkan kembali kategori & seluruh isinya'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Sinkronkan Izin Semua Saluran')
          .setValue('bulk_sync')
          .setDescription(`Samakan izin ${totalChildren} saluran dengan kategori induk`),
        new StringSelectMenuOptionBuilder()
          .setLabel('Urutkan Saluran A–Z')
          .setValue('sort_az')
          .setDescription('Rapikan urutan saluran teks & voice secara alfabetis'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Geser Kategori ke Atas')
          .setValue('cat_move_up')
          .setDescription('Naikkan posisi kategori 1 tingkat'),
        new StringSelectMenuOptionBuilder()
          .setLabel('Geser Kategori ke Bawah')
          .setValue('cat_move_down')
          .setDescription('Turunkan posisi kategori 1 tingkat')
      )
  );

  const row3Buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`${isCatLocked ? 'cat_bulk_unlock' : 'cat_bulk_lock'}|${category.id}`)
      .setLabel(isCatLocked ? 'Buka Kunci' : 'Kunci Massal')
      .setStyle(isCatLocked ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`${isCatHidden ? 'cat_bulk_unhide' : 'cat_bulk_hide'}|${category.id}`)
      .setLabel(isCatHidden ? 'Tampilkan' : 'Sembunyikan')
      .setStyle(isCatHidden ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`cat_bulk_sync|${category.id}`)
      .setLabel('Sync Semua')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(totalChildren === 0),
    new ButtonBuilder()
      .setCustomId(`cat_edit_name|${category.id}`)
      .setLabel('Ubah Nama')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`cat_add_child|${category.id}`)
      .setLabel('Tambah Saluran')
      .setStyle(ButtonStyle.Success)
  );

  const row4Buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`cat_clone|${category.id}`)
      .setLabel('Duplikasi')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`cat_refresh|${category.id}`)
      .setLabel('Segarkan')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`cat_delete|${category.id}`)
      .setLabel('Hapus Kategori')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('chan_refresh|overview')
      .setLabel('Ringkasan')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('chan_back_main')
      .setLabel('Setup Utama')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embed,
    components: [row1ChannelSelect, row2CatMenu, row3Buttons, row4Buttons],
  };
}

/**
 * Tampilan Overview Server saat belum ada saluran yang dipilih
 */
function buildChannelOverviewDashboard(guild, notice = null) {
  const allChannels = guild.channels.cache;
  const textCount = allChannels.filter((c) => c.type === ChannelType.GuildText).size;
  const voiceCount = allChannels.filter((c) => c.isVoiceBased()).size;
  const annCount = allChannels.filter((c) => c.type === ChannelType.GuildAnnouncement).size;
  const catCount = allChannels.filter((c) => c.type === ChannelType.GuildCategory).size;
  const forumCount = allChannels.filter((c) => c.type === ChannelType.GuildForum).size;
  const totalCount = allChannels.size;

  const activeVoiceMembers = allChannels
    .filter((c) => c.isVoiceBased())
    .reduce((sum, c) => sum + (c.members?.size || 0), 0);

  const categories = allChannels
    .filter((c) => c.type === ChannelType.GuildCategory)
    .sort((a, b) => a.rawPosition - b.rawPosition);

  const catListLines = categories.map((cat) => {
    const childCount = allChannels.filter((c) => c.parentId === cat.id).size;
    return `\`${cat.name}\` (${childCount})`;
  });

  const catSummary =
    catListLines.length > 0
      ? catListLines.slice(0, 10).join('  •  ') +
        (catListLines.length > 10 ? `\n*+${catListLines.length - 10} kategori lainnya*` : '')
      : '*Belum ada kategori di server ini.*';

  const embed = new EmbedBuilder()
    .setColor('#2B2D31')
    .setAuthor({
      name: `${guild.name} • Saluran & Kategori`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle('Manajemen Saluran, Kategori & Voice')
    .setDescription(
      (notice ? `> ${notice}\n\n` : '') +
      'Pilih saluran atau kategori di menu bawah untuk mengatur akses, posisi, slowmode, bulk lock, urutan A–Z, atau kontrol saluran suara.'
    )
    .addFields(
      {
        name: 'Ringkasan Server',
        value:
          `**Teks:** \`${textCount}\`  •  **Voice:** \`${voiceCount}\`  •  **Kategori:** \`${catCount}\`\n` +
          `**Pengumuman:** \`${annCount}\`  •  **Forum:** \`${forumCount}\`  •  **Total:** \`${totalCount}\`\n` +
          `**Aktif di Voice:** \`${activeVoiceMembers} anggota\``,
        inline: false,
      },
      {
        name: `Kategori (${catCount})`,
        value: catSummary,
        inline: false,
      }
    )
    .setFooter({ text: 'Pilih saluran atau kategori di bawah, atau buat baru dengan tombol aksi.' });

  const row1ChannelSelect = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('chan_select_menu')
      .setPlaceholder('Pilih saluran atau kategori untuk dikelola...')
      .setChannelTypes(
        ChannelType.GuildText,
        ChannelType.GuildVoice,
        ChannelType.GuildAnnouncement,
        ChannelType.GuildStageVoice,
        ChannelType.GuildForum,
        ChannelType.GuildCategory
      )
  );

  const row2Buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('chan_create_btn')
      .setLabel('Buat Saluran')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('cat_create_btn')
      .setLabel('Buat Kategori')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('chan_refresh|overview')
      .setLabel('Segarkan')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('chan_back_main')
      .setLabel('Setup Utama')
      .setStyle(ButtonStyle.Secondary)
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
  buildCreateChannelView,
  getChannelTypeName,
  formatSeconds,
  SLOWMODE_OPTIONS,
};
