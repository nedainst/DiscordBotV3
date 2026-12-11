/**
 * Slash Command: /socialembed
 * Perintah kontrol dan konfigurasi server untuk fitur Social Media Embedder
 */

const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { PLATFORM_META } = require('../../utils/socialEmbed/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('socialembed')
    .setDescription('Pengaturan fitur Social Media Embedder di server ini')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    // 1. Subcommand: Status & Ringkasan Konfigurasi
    .addSubcommand((sub) =>
      sub
        .setName('status')
        .setDescription('Lihat status aktif dan konfigurasi Social Media Embedder di server ini')
    )
    // 2. Subcommand: Toggle Aktif / Nonaktif
    .addSubcommand((sub) =>
      sub
        .setName('toggle')
        .setDescription('Aktifkan atau nonaktifkan auto-embed media sosial secara menyeluruh di server ini')
        .addBooleanOption((opt) =>
          opt
            .setName('aktif')
            .setDescription('Pilih True untuk mengaktifkan, False untuk menonaktifkan')
            .setRequired(true)
        )
    )
    // 3. Subcommand: Toggle Platform Spesifik
    .addSubcommand((sub) =>
      sub
        .setName('platform')
        .setDescription('Aktifkan atau nonaktifkan platform media sosial tertentu')
        .addStringOption((opt) =>
          opt
            .setName('nama')
            .setDescription('Platform yang ingin diatur')
            .setRequired(true)
            .addChoices(
              { name: '📺 YouTube', value: 'youtube' },
              { name: '🐦 X / Twitter', value: 'twitter' },
              { name: '📱 TikTok', value: 'tiktok' },
              { name: '🤖 Reddit', value: 'reddit' },
              { name: '📸 Instagram', value: 'instagram' }
            )
        )
        .addBooleanOption((opt) =>
          opt
            .setName('status')
            .setDescription('Status platform (True: aktif, False: nonaktif)')
            .setRequired(true)
        )
    )
    // 4. Subcommand: Batas URL & Cooldown
    .addSubcommand((sub) =>
      sub
        .setName('limits')
        .setDescription('Atur batas maksimal URL per pesan dan durasi cooldown spam')
        .addIntegerOption((opt) =>
          opt
            .setName('max_urls')
            .setDescription('Maksimal URL yang diproses per pesan (1 - 5)')
            .setMinValue(1)
            .setMaxValue(5)
            .setRequired(false)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('cooldown_detik')
            .setDescription('Jeda waktu cooldown antar postingan per user (1 - 60 detik)')
            .setMinValue(1)
            .setMaxValue(60)
            .setRequired(false)
        )
    )
    // 5. Subcommand: Saluran yang Diizinkan / Dikecualikan
    .addSubcommand((sub) =>
      sub
        .setName('channel')
        .setDescription('Atur saluran yang diizinkan (allowlist) atau dilarang (denylist)')
        .addStringOption((opt) =>
          opt
            .setName('tipe')
            .setDescription('Tipe daftar saluran')
            .setRequired(true)
            .addChoices(
              { name: '✅ Allowlist (Hanya saluran ini)', value: 'allow' },
              { name: '🚫 Denylist (Kecualikan saluran ini)', value: 'deny' },
              { name: '🔄 Reset Saluran (Hapus semua batasan saluran)', value: 'reset' }
            )
        )
        .addChannelOption((opt) =>
          opt
            .setName('target')
            .setDescription('Saluran yang ingin ditambahkan/dikelola (wajib untuk allow/deny)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(false)
        )
    )
    // 6. Subcommand: Hapus Pesan Asli (Auto-Delete)
    .addSubcommand((sub) =>
      sub
        .setName('autodelete')
        .setDescription('Otomatis hapus pesan link asli pengguna dan ganti dengan embed bot')
        .addBooleanOption((opt) =>
          opt
            .setName('aktif')
            .setDescription('Pilih True untuk menghapus pesan asli, False untuk membiarkannya')
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    if (!interaction.guildId) {
      return interaction.reply({
        content: 'Perintah ini hanya dapat dijalankan di dalam server Discord.',
        ephemeral: true,
      });
    }

    const subcommand = interaction.options.getSubcommand();
    const currentConfig = getServerConfig(interaction.guildId);

    // 1. Status
    if (subcommand === 'status') {
      const isEnabled = currentConfig.socialEmbedEnabled !== false;
      const deleteOriginal = currentConfig.socialEmbedDeleteOriginal !== false;
      const platforms = currentConfig.socialEmbedPlatforms || {};
      const maxUrls = currentConfig.socialEmbedMaxUrls || 3;
      const cooldownSec = currentConfig.socialEmbedCooldownSec || 5;

      const allowedList = (currentConfig.socialEmbedAllowedChannels || [])
        .map((id) => `<#${id}>`)
        .join(', ') || '_Semua Saluran Diizinkan_';
      const deniedList = (currentConfig.socialEmbedDeniedChannels || [])
        .map((id) => `<#${id}>`)
        .join(', ') || '_Tidak Ada_';

      const platformStatus = Object.entries(PLATFORM_META)
        .map(([key, meta]) => {
          const active = platforms[key] !== false;
          return `${active ? '🟢' : '🔴'} **${meta.name}**: ${active ? 'Aktif' : 'Nonaktif'}`;
        })
        .join('\n');

      const embed = new EmbedBuilder()
        .setColor(isEnabled ? '#57F287' : '#ED4245')
        .setTitle('⚙️ Konfigurasi Social Media Embedder')
        .setDescription(
          `**Status Global:** ${isEnabled ? '🟢 **AKTIF**' : '🔴 **NONAKTIF**'}\n` +
          `**Hapus Pesan Asli (Auto-Delete):** ${deleteOriginal ? '🟢 **AKTIF**' : '🔴 **NONAKTIF**'}\n` +
          `**Maksimal URL Per Pesan:** ${maxUrls}\n` +
          `**Cooldown Pengguna:** ${cooldownSec} detik\n\n` +
          `**Status Platform:**\n${platformStatus}\n\n` +
          `**Saluran Khusus (Allowlist):**\n${allowedList}\n\n` +
          `**Saluran Dikecualikan (Denylist):**\n${deniedList}`
        )
        .setFooter({ text: interaction.guild.name, iconURL: interaction.guild.iconURL() });

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // 2. Toggle Global
    if (subcommand === 'toggle') {
      const aktif = interaction.options.getBoolean('aktif');
      updateServerConfig(interaction.guildId, { socialEmbedEnabled: aktif });
      return interaction.reply({
        content: `✅ Fitur Social Media Embedder sekarang **${aktif ? 'DIAKTIFKAN' : 'DINONAKTIFKAN'}** di server ini.`,
        ephemeral: true,
      });
    }

    // 3. Toggle Platform
    if (subcommand === 'platform') {
      const platformName = interaction.options.getString('nama');
      const status = interaction.options.getBoolean('status');
      const updatedPlatforms = {
        ...(currentConfig.socialEmbedPlatforms || {
          youtube: true,
          twitter: true,
          tiktok: true,
          reddit: true,
          instagram: true,
        }),
        [platformName]: status,
      };

      updateServerConfig(interaction.guildId, { socialEmbedPlatforms: updatedPlatforms });
      return interaction.reply({
        content: `✅ Platform **${platformName.toUpperCase()}** sekarang telah **${status ? 'DIAKTIFKAN' : 'DINONAKTIFKAN'}**.`,
        ephemeral: true,
      });
    }

    // 4. Limits
    if (subcommand === 'limits') {
      const maxUrls = interaction.options.getInteger('max_urls');
      const cooldownSec = interaction.options.getInteger('cooldown_detik');

      const updates = {};
      if (maxUrls !== null) updates.socialEmbedMaxUrls = maxUrls;
      if (cooldownSec !== null) updates.socialEmbedCooldownSec = cooldownSec;

      if (Object.keys(updates).length === 0) {
        return interaction.reply({
          content: '⚠️ Harap tentukan salah satu opsi: `max_urls` atau `cooldown_detik`.',
          ephemeral: true,
        });
      }

      updateServerConfig(interaction.guildId, updates);
      return interaction.reply({
        content: `✅ Batasan Social Media Embedder berhasil diperbarui: ${JSON.stringify(updates)}`,
        ephemeral: true,
      });
    }

    // 5. Channel Restrictions
    if (subcommand === 'channel') {
      const tipe = interaction.options.getString('tipe');
      const targetChannel = interaction.options.getChannel('target');

      if (tipe === 'reset') {
        updateServerConfig(interaction.guildId, {
          socialEmbedAllowedChannels: [],
          socialEmbedDeniedChannels: [],
        });
        return interaction.reply({
          content: '🔄 Seluruh batasan saluran (allowlist & denylist) telah berhasil direset.',
          ephemeral: true,
        });
      }

      if (!targetChannel) {
        return interaction.reply({
          content: '⚠️ Harap pilih saluran tujuan pada opsi `target`.',
          ephemeral: true,
        });
      }

      if (tipe === 'allow') {
        const allowed = new Set(currentConfig.socialEmbedAllowedChannels || []);
        allowed.add(targetChannel.id);
        // Hapus dari denied jika ada
        const denied = new Set(currentConfig.socialEmbedDeniedChannels || []);
        denied.delete(targetChannel.id);

        updateServerConfig(interaction.guildId, {
          socialEmbedAllowedChannels: Array.from(allowed),
          socialEmbedDeniedChannels: Array.from(denied),
        });

        return interaction.reply({
          content: `✅ Saluran <#${targetChannel.id}> telah ditambahkan ke **Allowlist** Social Media Embedder.`,
          ephemeral: true,
        });
      }

      if (tipe === 'deny') {
        const denied = new Set(currentConfig.socialEmbedDeniedChannels || []);
        denied.add(targetChannel.id);
        // Hapus dari allowed jika ada
        const allowed = new Set(currentConfig.socialEmbedAllowedChannels || []);
        allowed.delete(targetChannel.id);

        updateServerConfig(interaction.guildId, {
          socialEmbedAllowedChannels: Array.from(allowed),
          socialEmbedDeniedChannels: Array.from(denied),
        });

        return interaction.reply({
          content: `🚫 Saluran <#${targetChannel.id}> telah ditambahkan ke **Denylist** Social Media Embedder.`,
          ephemeral: true,
        });
      }
    }

    // 6. Subcommand: Auto-Delete Original Message
    if (subcommand === 'autodelete') {
      const aktif = interaction.options.getBoolean('aktif');
      updateServerConfig(interaction.guildId, { socialEmbedDeleteOriginal: aktif });
      return interaction.reply({
        content: `✅ Mode Auto-Delete pesan asli pengguna sekarang **${aktif ? 'DIAKTIFKAN' : 'DINONAKTIFKAN'}**.\n` +
          `${aktif ? '💡 Pesan asli pengguna berisi link akan otomatis dihapus dan digantikan oleh embed bot.' : '💡 Pesan asli pengguna tidak akan dihapus (bot akan membalas via reply).'}\n` +
          `*(Pastikan bot memiliki izin **Manage Messages / Kelola Pesan** di saluran agar dapat menghapus)*.`,
        ephemeral: true,
      });
    }
  },
};
