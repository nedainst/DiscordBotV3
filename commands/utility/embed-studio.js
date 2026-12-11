const {
  SlashCommandBuilder,
  ChannelType,
  PermissionFlagsBits,
  MessageFlags,
  AttachmentBuilder,
  EmbedBuilder,
} = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const {
  getOrCreateDraft,
  loadMessageIntoDraft,
  buildStudioView,
  resolveColor,
  TEMPLATES,
  COLOR_PRESETS,
  exportDraftToJson,
  importJsonIntoDraft,
  buildFinalMessage,
} = require('../../utils/embedBuilderStudio.js');
const {
  getGuildPresets,
  getGuildPreset,
  deleteGuildPreset,
} = require('../../utils/embedPresetManager.js');
const { resolveDirectMediaUrl } = require('../../utils/mediaResolver.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('embed-studio')
    .setDescription('Fitur pembuat dan perancang pesan Embed mutakhir dengan live studio, foto, GIF, & tombol')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    // 1. Subcommand: Live Interactive Studio Builder
    .addSubcommand((sub) =>
      sub
        .setName('studio')
        .setDescription('Buka Live Interactive Studio untuk mendesain embed secara visual dan real-time')
        .addStringOption((opt) =>
          opt
            .setName('pesan_diedit')
            .setDescription('Tautan pesan atau ID pesan bot yang ingin dimuat & diedit live (Opsional)')
            .setRequired(false)
        )
    )
    // 2. Subcommand: Edit Pesan Lama
    .addSubcommand((sub) =>
      sub
        .setName('edit')
        .setDescription('Muat pesan embed yang sudah terkirim ke dalam Studio untuk diedit secara live')
        .addStringOption((opt) =>
          opt
            .setName('tautan_atau_id')
            .setDescription('Tautan pesan Discord (https://discord.com/channels/...) atau ID Pesan')
            .setRequired(true)
        )
    )
    // 3. Subcommand: Buat Cepat (Instant Quick Embed)
    .addSubcommand((sub) =>
      sub
        .setName('buat')
        .setDescription('Buat dan kirim pesan embed secara cepat dalam satu baris perintah')
        .addStringOption((opt) =>
          opt
            .setName('judul')
            .setDescription('Judul utama embed')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('deskripsi')
            .setDescription('Isi teks deskripsi embed (mendukung markdown discord)')
            .setRequired(true)
        )
        .addStringOption((opt) =>
          opt
            .setName('warna')
            .setDescription('Warna tepi embed (pilih preset atau ketik kode hex)')
            .setRequired(false)
            .addChoices(
              { name: '🔵 Blurple (Default)', value: 'blurple' },
              { name: '🟢 Emerald Green', value: 'emerald' },
              { name: '🔴 Crimson Red', value: 'crimson' },
              { name: '🟡 Gold / Yellow', value: 'gold' },
              { name: '💠 Sky Cyan', value: 'cyan' },
              { name: '🌸 Fuchsia Pink', value: 'fuchsia' },
              { name: '🟣 Royal Purple', value: 'purple' },
              { name: '⚫ Midnight Dark', value: 'dark' },
              { name: '⚪ Pure White', value: 'white' },
              { name: '🟠 Sunset Orange', value: 'orange' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('gambar')
            .setDescription('URL Foto atau Animasi GIF untuk banner utama')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('thumbnail')
            .setDescription('URL Foto atau GIF kecil di pojok kanan atas')
            .setRequired(false)
        )
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Saluran tujuan pengiriman embed (default: saluran saat ini)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('pesan')
            .setDescription('Teks pesan biasa di luar embed (misal: mention @everyone)')
            .setRequired(false)
        )
        .addStringOption((opt) =>
          opt
            .setName('footer')
            .setDescription('Teks footer di bagian paling bawah embed')
            .setRequired(false)
        )
    )
    // 4. Subcommand: Terapkan Template Siap Pakai Langsung
    .addSubcommand((sub) =>
      sub
        .setName('template')
        .setDescription('Kirimkan template desain profesional siap pakai ke saluran tertentu')
        .addStringOption((opt) =>
          opt
            .setName('nama')
            .setDescription('Pilih template yang ingin dikirim')
            .setRequired(true)
            .addChoices(
              { name: '📢 Pengumuman Resmi Server', value: 'template_announcement' },
              { name: '📜 Peraturan & Tata Tertib', value: 'template_rules' },
              { name: '🎉 Sambutan Member Baru', value: 'template_welcome' },
              { name: '🎁 Giveaway & Event Spesial', value: 'template_giveaway' },
              { name: '🚀 Catatan Pembaruan (Changelog)', value: 'template_changelog' },
              { name: '💎 Keuntungan Server Booster', value: 'template_booster' },
              { name: '🛡️ Panduan Verifikasi', value: 'template_verify' },
              { name: '🤝 Pengajuan Kerjasama', value: 'template_partner' },
              { name: '💳 Donasi & Toko Server', value: 'template_store' },
              { name: '❓ Tanya Jawab (FAQ)', value: 'template_faq' },
              { name: '⚠️ Pemeliharaan Sistem', value: 'template_maintenance' },
              { name: '🎙️ Jadwal Acara / Stage Voice', value: 'template_event' }
            )
        )
        .addChannelOption((opt) =>
          opt
            .setName('channel')
            .setDescription('Saluran tujuan (default: saluran saat ini)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
    )
    // 5. Subcommand: Kelola Preset Kustom Server
    .addSubcommand((sub) =>
      sub
        .setName('presets')
        .setDescription('Kelola daftar desain preset kustom yang disimpan di server ini')
        .addStringOption((opt) =>
          opt
            .setName('aksi')
            .setDescription('Aksi yang ingin dilakukan')
            .setRequired(true)
            .addChoices(
              { name: '📋 Lihat Daftar Preset', value: 'list' },
              { name: '📥 Muat Preset ke Studio', value: 'load' },
              { name: '🗑️ Hapus Preset', value: 'delete' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('nama')
            .setDescription('Nama preset (wajib diisi untuk aksi muat atau hapus)')
            .setRequired(false)
        )
    )
    // 6. Subcommand: Import/Export JSON Discohook
    .addSubcommand((sub) =>
      sub
        .setName('json')
        .setDescription('Import atau Export kode JSON embed yang kompatibel dengan Discohook')
        .addStringOption((opt) =>
          opt
            .setName('aksi')
            .setDescription('Export JSON saat ini atau Import JSON baru')
            .setRequired(true)
            .addChoices(
              { name: '📤 Export JSON Draft Saat Ini', value: 'export' },
              { name: '📥 Import JSON ke Studio', value: 'import' }
            )
        )
        .addStringOption((opt) =>
          opt
            .setName('data')
            .setDescription('String kode JSON (wajib jika memilih Import)')
            .setRequired(false)
        )
    )
    // 7. Subcommand: Panduan Lengkap
    .addSubcommand((sub) =>
      sub
        .setName('panduan')
        .setDescription('Buka buku panduan interaktif cara merancang embed estetik, tombol link, & markdown')
    ),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();
    const draft = getOrCreateDraft(interaction.guildId, interaction.user.id);

    // 1. Subcommand: Studio
    if (subcommand === 'studio') {
      const editMsgInput = interaction.options.getString('pesan_diedit');
      if (editMsgInput) {
        const parsed = await fetchTargetMessage(interaction, editMsgInput);
        if (parsed.error) {
          return interaction.reply({
            embeds: [BotEmbed.error('Gagal Memuat Pesan', parsed.error)],
            flags: MessageFlags.Ephemeral,
          });
        }
        loadMessageIntoDraft(parsed.message, draft);
      }

      const studioView = buildStudioView(draft);
      return interaction.reply({
        ...studioView,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Subcommand: Edit Pesan Lama
    if (subcommand === 'edit') {
      const msgInput = interaction.options.getString('tautan_atau_id');
      const parsed = await fetchTargetMessage(interaction, msgInput);
      if (parsed.error) {
        return interaction.reply({
          embeds: [BotEmbed.error('Gagal Memuat Pesan', parsed.error)],
          flags: MessageFlags.Ephemeral,
        });
      }

      loadMessageIntoDraft(parsed.message, draft);
      const studioView = buildStudioView(draft);
      return interaction.reply({
        ...studioView,
        flags: MessageFlags.Ephemeral,
      });
    }

    // 3. Subcommand: Buat Cepat (Instant Quick Embed)
    if (subcommand === 'buat') {
      const title = interaction.options.getString('judul');
      const description = interaction.options.getString('deskripsi');
      const colorInput = interaction.options.getString('warna');
      const image = interaction.options.getString('gambar');
      const thumbnail = interaction.options.getString('thumbnail');
      const targetChannel = interaction.options.getChannel('channel') || interaction.channel;
      const content = interaction.options.getString('pesan');
      const footer = interaction.options.getString('footer');

      const botMember = interaction.guild.members.me;
      const permissions = targetChannel.permissionsFor(botMember);
      if (!permissions.has(PermissionFlagsBits.SendMessages) || !permissions.has(PermissionFlagsBits.EmbedLinks)) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Izin Bot Kurang',
              `Bot tidak memiliki izin **Send Messages** dan **Embed Links** di saluran ${targetChannel}!`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const quickDraft = {
        title,
        description,
        color: colorInput || '#5865F2',
        image,
        thumbnail,
        content,
        footerText: footer,
        timestamp: true,
        fields: [],
        buttons: [],
      };

      try {
        const payload = await buildFinalMessage(quickDraft);
        const sent = await targetChannel.send(payload);

        return interaction.editReply({
          embeds: [
            BotEmbed.success(
              'Embed Berhasil Dipublikasikan',
              `Pesan embed berhasil dikirim ke saluran ${targetChannel} ([Buka Pesan](${sent.url}))!`
            ),
          ],
        });
      } catch (err) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error('Gagal Mengirim Embed', `Terjadi kesalahan teknis: \`${err.message}\``),
          ],
        });
      }
    }

    // 4. Subcommand: Terapkan Template Siap Pakai Langsung
    if (subcommand === 'template') {
      const templateKey = interaction.options.getString('nama');
      const targetChannel = interaction.options.getChannel('channel') || interaction.channel;
      const template = TEMPLATES[templateKey];

      if (!template) {
        return interaction.reply({
          embeds: [BotEmbed.error('Template Tidak Valid', 'Template yang dipilih tidak ditemukan.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const botMember = interaction.guild.members.me;
      const permissions = targetChannel.permissionsFor(botMember);
      if (!permissions.has(PermissionFlagsBits.SendMessages) || !permissions.has(PermissionFlagsBits.EmbedLinks)) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Izin Kurang',
              `Bot tidak memiliki izin **Send Messages** dan **Embed Links** di saluran ${targetChannel}!`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      try {
        const payload = await buildFinalMessage(template.data);
        const sent = await targetChannel.send(payload);

        return interaction.editReply({
          embeds: [
            BotEmbed.success(
              'Template Berhasil Dipasang',
              `Template **${template.label}** telah dipublikasikan di saluran ${targetChannel} ([Buka Pesan](${sent.url}))!`
            ),
          ],
        });
      } catch (err) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error('Gagal Memasang Template', `Terjadi kesalahan: \`${err.message}\``),
          ],
        });
      }
    }

    // 5. Subcommand: Presets Kustom Server
    if (subcommand === 'presets') {
      const action = interaction.options.getString('aksi');
      const name = interaction.options.getString('nama');

      if (action === 'list') {
        const presets = getGuildPresets(interaction.guildId);
        const presetKeys = Object.keys(presets);

        if (presetKeys.length === 0) {
          return interaction.reply({
            embeds: [
              BotEmbed.info(
                'Belum Ada Preset Kustom',
                'Server ini belum memiliki preset desain yang tersimpan.\nAnda dapat menyimpan desain embed dari Live Studio dengan mengklik tombol **💾 Simpan Preset**.'
              ),
            ],
            flags: MessageFlags.Ephemeral,
          });
        }

        const embed = new EmbedBuilder()
          .setColor(config.colors.primary)
          .setTitle(`💾 Daftar Preset Desain Embed Server (${presetKeys.length})`)
          .setDescription(
            `Berikut adalah preset embed yang tersimpan di server **${interaction.guild.name}**:\nGunakan \`/embed presets aksi:muat nama:<nama>\` untuk memuatnya ke studio.`
          )
          .setTimestamp();

        for (const key of presetKeys) {
          const item = presets[key];
          embed.addFields({
            name: `🏷️ \`${item.name}\``,
            value: `• **Judul:** ${item.data.title || '_Tanpa Judul_'}\n• **Disimpan Oleh:** \`${item.savedBy || 'Staff'}\`\n• **Warna:** \`${item.data.color}\` • Fields: \`${item.data.fields?.length || 0}\``,
            inline: false,
          });
        }

        return interaction.reply({
          embeds: [embed],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (action === 'load') {
        if (!name) {
          return interaction.reply({
            content: '⚠️ Harap masukkan nama preset yang ingin dimuat!',
            flags: MessageFlags.Ephemeral,
          });
        }

        const item = getGuildPreset(interaction.guildId, name);
        if (!item) {
          return interaction.reply({
            embeds: [BotEmbed.error('Preset Tidak Ditemukan', `Preset dengan nama \`${name}\` tidak ditemukan di database server.`)],
            flags: MessageFlags.Ephemeral,
          });
        }

        // Terapkan ke draft
        draft.title = item.data.title;
        draft.titleUrl = item.data.titleUrl;
        draft.description = item.data.description;
        draft.color = item.data.color;
        draft.authorName = item.data.authorName;
        draft.authorIcon = item.data.authorIcon;
        draft.authorUrl = item.data.authorUrl;
        draft.thumbnail = item.data.thumbnail;
        draft.image = item.data.image;
        draft.footerText = item.data.footerText;
        draft.footerIcon = item.data.footerIcon;
        draft.timestamp = item.data.timestamp;
        draft.fields = JSON.parse(JSON.stringify(item.data.fields || []));
        draft.content = item.data.content || '';
        draft.buttons = JSON.parse(JSON.stringify(item.data.buttons || []));
        draft.notice = `Preset server \`${item.name}\` berhasil dimuat ke studio!`;

        const studioView = buildStudioView(draft);
        return interaction.reply({
          ...studioView,
          flags: MessageFlags.Ephemeral,
        });
      }

      if (action === 'delete') {
        if (!name) {
          return interaction.reply({
            content: '⚠️ Harap masukkan nama preset yang ingin dihapus!',
            flags: MessageFlags.Ephemeral,
          });
        }

        const deleted = deleteGuildPreset(interaction.guildId, name);
        if (!deleted) {
          return interaction.reply({
            embeds: [BotEmbed.error('Preset Tidak Ditemukan', `Preset dengan nama \`${name}\` tidak ditemukan.`)],
            flags: MessageFlags.Ephemeral,
          });
        }

        return interaction.reply({
          embeds: [BotEmbed.success('Preset Dihapus', `Preset \`${name}\` berhasil dihapus dari server ini.`)],
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // 6. Subcommand: JSON Import/Export
    if (subcommand === 'json') {
      const action = interaction.options.getString('aksi');
      const dataStr = interaction.options.getString('data');

      if (action === 'export') {
        const jsonStr = exportDraftToJson(draft);
        const attachment = new AttachmentBuilder(Buffer.from(jsonStr, 'utf-8'), {
          name: 'discohook-embed.json',
        });

        return interaction.reply({
          content: '📤 **Kode JSON Embed Berhasil Dibuat!**\nFormat ini kompatibel langsung dengan Discohook dan Discord API.',
          files: [attachment],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (action === 'import') {
        if (!dataStr) {
          return interaction.reply({
            content: '⚠️ Masukkan teks kode JSON pada opsi `data` untuk diimpor!',
            flags: MessageFlags.Ephemeral,
          });
        }

        try {
          importJsonIntoDraft(dataStr, draft);
          draft.notice = 'Kode JSON berhasil diimpor ke Studio!';

          const studioView = buildStudioView(draft);
          return interaction.reply({
            ...studioView,
            flags: MessageFlags.Ephemeral,
          });
        } catch (err) {
          return interaction.reply({
            embeds: [BotEmbed.error('Format JSON Tidak Valid', err.message)],
            flags: MessageFlags.Ephemeral,
          });
        }
      }
    }

    // 7. Subcommand: Panduan Lengkap
    if (subcommand === 'panduan') {
      const { buildEmbedGuide } = require('../../utils/embedGuideBuilder.js');
      const guidePayload = buildEmbedGuide('overview');
      return interaction.reply({
        ...guidePayload,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};

/**
 * Helper untuk mengambil pesan target dari URL Discord atau ID
 */
async function fetchTargetMessage(interaction, input) {
  const clean = input.trim();
  const urlMatch = clean.match(/channels\/(\d+)\/(\d+)\/(\d+)/);

  if (urlMatch) {
    const [, , cId, mId] = urlMatch;
    const chan = interaction.guild.channels.cache.get(cId);
    if (!chan) return { error: `Saluran dengan ID \`${cId}\` tidak ditemukan di server ini.` };

    const msg = await chan.messages.fetch(mId).catch(() => null);
    if (!msg) return { error: `Pesan dengan ID \`${mId}\` tidak ditemukan di saluran ${chan}.` };
    if (msg.author.id !== interaction.client.user.id) {
      return { error: 'Bot hanya dapat mengedit pesan yang dikirimkan oleh bot itu sendiri!' };
    }
    return { message: msg };
  }

  if (/^\d{17,20}$/.test(clean)) {
    const msg = await interaction.channel.messages.fetch(clean).catch(() => null);
    if (!msg) {
      return { error: `Pesan ID \`${clean}\` tidak ditemukan di saluran saat ini. Gunakan tautan pesan jika pesan berada di saluran lain.` };
    }
    if (msg.author.id !== interaction.client.user.id) {
      return { error: 'Bot hanya dapat mengedit pesan yang dikirimkan oleh bot itu sendiri!' };
    }
    return { message: msg };
  }

  return { error: 'Format tautan atau ID pesan tidak valid. Gunakan format link: `https://discord.com/channels/...`' };
}
