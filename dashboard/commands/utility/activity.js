const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
  EmbedBuilder,
} = require('discord.js');
const {
  buildActivityDashboard,
  updateActivity,
  resetActivity,
  getActivityConfig,
  applyPreset,
  nextActivity,
  prevActivity,
  addItemToRotate,
  removeItemFromRotate,
  formatActivityPlaceholders,
  getAvailablePlaceholders,
  PRESETS,
} = require('../../utils/activityManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('activity')
    .setDescription('Studio kendali lengkap status & aktivitas (presence) bot Discord modern')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand((sub) =>
      sub
        .setName('panel')
        .setDescription('Buka Studio Dashboard interaktif untuk mengatur aktivitas & status bot')
    )
    .addSubcommand((sub) =>
      sub
        .setName('set')
        .setDescription('Ubah status atau aktivitas bot secara langsung')
        .addStringOption((opt) =>
          opt
            .setName('type')
            .setDescription('Tipe aktivitas bot')
            .setRequired(true)
            .addChoices(
              { name: '💬 Custom Status', value: 'Custom' },
              { name: '🎮 Playing (Bermain)', value: 'Playing' },
              { name: '🟣 Streaming (Siaran)', value: 'Streaming' },
              { name: '🎧 Listening (Mendengarkan)', value: 'Listening' },
              { name: '📺 Watching (Menonton)', value: 'Watching' },
              { name: '🏆 Competing (Bertanding)', value: 'Competing' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('name')
            .setDescription('Teks status (Mendukung {guildCount}, {memberCount}, {ping}, {uptime}, {ram}, dll.)')
            .setRequired(true)
            .setMaxLength(128)
        )
        .addStringOption((opt) =>
          opt
            .setName('status')
            .setDescription('Status online bot')
            .setRequired(false)
            .addChoices(
              { name: '🟢 Online', value: 'online' },
              { name: '🟡 Idle / AFK', value: 'idle' },
              { name: '🔴 Do Not Disturb', value: 'dnd' },
              { name: '⚪ Invisible', value: 'invisible' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('streaming_url')
            .setDescription('URL Twitch / YouTube (Hanya jika tipe aktivitas Streaming)')
            .setRequired(false)
        )
        .addBooleanOption((opt) =>
          opt
            .setName('timestamp')
            .setDescription('Tampilkan durasi elapsed bot aktif di Discord profile?')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('preset')
        .setDescription('Terapkan salah satu preset aktivitas lengkap siap pakai')
        .addStringOption((opt) =>
          opt
            .setName('name')
            .setDescription('Pilih paket preset status')
            .setRequired(true)
            .addChoices(
              { name: '🛡️ Keamanan & Moderasi', value: 'security' },
              { name: '📊 Statistik & Performa', value: 'stats' },
              { name: '🎮 Arcade & Hiburan', value: 'arcade' },
              { name: '🌟 Komunitas & Interaktif', value: 'community' },
              { name: '🔴 Live Streaming', value: 'stream' },
              { name: '⚡ Minimalis & Ringkas', value: 'minimal' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('rotate')
        .setDescription('Konfigurasi sistem rotasi status otomatis berkala')
        .addBooleanOption((opt) =>
          opt
            .setName('enabled')
            .setDescription('Nyalakan atau matikan rotasi status?')
            .setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('interval')
            .setDescription('Durasi rotasi per status dalam detik (Minimal 10, Maksimal 600)')
            .setRequired(false)
            .setMinValue(10)
            .setMaxValue(600)
        )
        .addStringOption((opt) =>
          opt
            .setName('mode')
            .setDescription('Mode alur pergantian status')
            .setRequired(false)
            .addChoices(
              { name: '➡️ Berurutan (Sequential)', value: 'sequential' },
              { name: '🔀 Acak Pintar (Random / Shuffle)', value: 'random' },
              { name: '🧠 Cerdas (Adaptive - Prioritas Musik)', value: 'adaptive' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub.setName('next').setDescription('Lompat langsung ke status rotasi berikutnya sekarang')
    )
    .addSubcommand((sub) =>
      sub.setName('prev').setDescription('Lompat langsung ke status rotasi sebelumnya')
    )
    .addSubcommand((sub) =>
      sub.setName('list').setDescription('Tampilkan daftar status rotasi terdaftar beserta live preview-nya')
    )
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Tambahkan status baru ke dalam daftar rotasi bot')
        .addStringOption((opt) =>
          opt
            .setName('type')
            .setDescription('Tipe aktivitas')
            .setRequired(true)
            .addChoices(
              { name: '💬 Custom Status', value: 'Custom' },
              { name: '🎮 Playing', value: 'Playing' },
              { name: '🟣 Streaming', value: 'Streaming' },
              { name: '🎧 Listening', value: 'Listening' },
              { name: '📺 Watching', value: 'Watching' },
              { name: '🏆 Competing', value: 'Competing' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('name')
            .setDescription('Teks status (Mendukung {guildCount}, {memberCount}, dll.)')
            .setRequired(true)
            .setMaxLength(128)
        )
        .addStringOption((opt) =>
          opt
            .setName('streaming_url')
            .setDescription('URL Streaming Twitch/YouTube (Opsional)')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Hapus status dari daftar rotasi berdasarkan nomor urut')
        .addIntegerOption((opt) =>
          opt
            .setName('index')
            .setDescription('Nomor urut status yang ingin dihapus (1, 2, ...)')
            .setRequired(true)
            .setMinValue(1)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('placeholders').setDescription('Lihat daftar lengkap variabel placeholder dinamis yang dapat digunakan')
    )
    .addSubcommand((sub) =>
      sub
        .setName('reset')
        .setDescription('Kembalikan status dan aktivitas bot ke setelan awal default')
    ),

  async execute(interaction, client) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        embeds: [BotEmbed.error('Akses Ditolak', 'Hanya Administrator yang dapat mengatur aktivitas bot!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const sub = interaction.options.getSubcommand(false) || 'panel';

    // 1. Panel Studio
    if (sub === 'panel') {
      const dashboard = buildActivityDashboard(client);
      return interaction.reply({
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Set Manual
    if (sub === 'set') {
      const type = interaction.options.getString('type');
      const name = interaction.options.getString('name');
      const status = interaction.options.getString('status');
      const streamingUrl = interaction.options.getString('streaming_url');
      const timestamp = interaction.options.getBoolean('timestamp');

      const patch = {
        type,
        name,
        autoRotate: false,
      };
      if (status) patch.status = status;
      if (streamingUrl) patch.streamingUrl = streamingUrl;
      if (timestamp !== null && timestamp !== undefined) patch.showTimestamp = timestamp;

      updateActivity(patch, client);

      const dashboard = buildActivityDashboard(client);
      return interaction.reply({
        content: '✅ **Aktivitas bot berhasil diperbarui secara langsung!** (Rotasi otomatis dinonaktifkan)',
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 3. Preset
    if (sub === 'preset') {
      const presetKey = interaction.options.getString('name');
      try {
        applyPreset(presetKey, client);
        const presetObj = PRESETS[presetKey];
        const dashboard = buildActivityDashboard(client);
        return interaction.reply({
          content: `✅ **Preset "${presetObj?.label || presetKey}" berhasil diterapkan!** Rotasi otomatis telah diaktifkan.`,
          embeds: [dashboard.embed],
          components: dashboard.components,
          flags: MessageFlags.Ephemeral,
        });
      } catch (err) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Memuat Preset', err.message)],
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // 4. Rotate
    if (sub === 'rotate') {
      const enabled = interaction.options.getBoolean('enabled');
      const interval = interaction.options.getInteger('interval');
      const mode = interaction.options.getString('mode');

      const patch = { autoRotate: enabled };
      if (interval) patch.rotateInterval = interval;
      if (mode) patch.rotateMode = mode;

      updateActivity(patch, client);

      const currentCfg = getActivityConfig();
      const dashboard = buildActivityDashboard(client);
      return interaction.reply({
        content: enabled
          ? `✅ **Rotasi status otomatis berhasil diaktifkan!** Pergantian tiap **${
              patch.rotateInterval || currentCfg.rotateInterval
            } detik** (Mode: \`${patch.rotateMode || currentCfg.rotateMode}\`).`
          : '✅ **Rotasi status otomatis berhasil dinonaktifkan.** Bot menggunakan status statis.',
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 5. Next
    if (sub === 'next') {
      const result = nextActivity(client);
      if (!result) {
        return interaction.reply({
          content: '⚠️ Daftar rotasi bot kosong.',
          flags: MessageFlags.Ephemeral,
        });
      }
      const preview = formatActivityPlaceholders(result.item.name, client);
      return interaction.reply({
        content: `⏩ **Status bot digeser ke Slide #${result.index + 1} dari ${result.total}:**\n[**${
          result.item.type
        }**] *"${preview}"*`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 6. Prev
    if (sub === 'prev') {
      const result = prevActivity(client);
      if (!result) {
        return interaction.reply({
          content: '⚠️ Daftar rotasi bot kosong.',
          flags: MessageFlags.Ephemeral,
        });
      }
      const preview = formatActivityPlaceholders(result.item.name, client);
      return interaction.reply({
        content: `⏪ **Status bot dikembalikan ke Slide #${result.index + 1} dari ${result.total}:**\n[**${
          result.item.type
        }**] *"${preview}"*`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 7. List
    if (sub === 'list') {
      const cfg = getActivityConfig();
      const list = cfg.rotateList || [];

      if (list.length === 0) {
        return interaction.reply({
          embeds: [BotEmbed.info('Daftar Rotasi', 'Belum ada item rotasi yang terdaftar.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const lines = list.map((item, idx) => {
        const preview = formatActivityPlaceholders(item.name, client);
        return `**${idx + 1}.** [**${item.type}**] \`${item.name}\`${item.streamingUrl ? ' *(Stream)*' : ''}\n└─ Preview: *"${preview}"*`;
      });

      const embed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle(`📋 Daftar Rotasi Status Bot (${list.length} Item)`)
        .setDescription(
          `⏱️ Interval: **${cfg.rotateInterval}s** • 🔄 Status Rotasi: **${
            cfg.autoRotate ? 'AKTIF' : 'NONAKTIF'
          }** • 🔀 Mode: **${cfg.rotateMode || 'sequential'}**\n\n` + lines.join('\n\n')
        )
        .setFooter({ text: 'Gunakan /activity add atau /activity remove untuk mengelola daftar.' });

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 8. Add
    if (sub === 'add') {
      const type = interaction.options.getString('type');
      const name = interaction.options.getString('name');
      const streamingUrl = interaction.options.getString('streaming_url');

      const newItem = { type, name };
      if (streamingUrl) newItem.streamingUrl = streamingUrl;

      addItemToRotate(newItem, client);
      const preview = formatActivityPlaceholders(name, client);

      return interaction.reply({
        content: `✅ **Status baru berhasil ditambahkan ke rotasi:**\n[**${type}**] *"${preview}"*`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 9. Remove
    if (sub === 'remove') {
      const indexNum = interaction.options.getInteger('index');
      try {
        removeItemFromRotate(indexNum - 1, client);
        return interaction.reply({
          content: `🗑️ **Item nomor #${indexNum} berhasil dihapus dari daftar rotasi.**`,
          flags: MessageFlags.Ephemeral,
        });
      } catch (err) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Menghapus Status', err.message)],
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // 10. Placeholders Cheatsheet
    if (sub === 'placeholders') {
      const placeholders = getAvailablePlaceholders();
      const listText = placeholders
        .map((p) => `• \`${p.key}\` : **${p.label}** *(Contoh: ${p.example})*`)
        .join('\n');

      const embed = new EmbedBuilder()
        .setColor('#5865F2')
        .setTitle('💡 Cheatsheet Variabel Placeholder Dinamis')
        .setDescription(
          'Gunakan variabel ini di teks status Anda. Nilai variabel akan secara otomatis disesuaikan dengan data real-time bot Discord:\n\n' +
            listText
        )
        .setFooter({ text: 'Dapat digunakan pada /activity set, /activity add, dan dashboard.' });

      return interaction.reply({
        embeds: [embed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 11. Reset
    if (sub === 'reset') {
      resetActivity(client);
      const dashboard = buildActivityDashboard(client);
      return interaction.reply({
        content: '🔄 **Status dan aktivitas bot berhasil direset ke pengaturan bawaan default!**',
        embeds: [dashboard.embed],
        components: dashboard.components,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
