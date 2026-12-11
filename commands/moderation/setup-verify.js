const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { updateServerConfig } = require('../../config/database.js');
const { buildVerifyDashboard } = require('../../utils/verifyDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-verify')
    .setDescription('Panel Kontrol & Pengaturan Sistem Verifikasi Server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('Channel tempat panel verifikasi akan dipasang')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addRoleOption((opt) =>
      opt
        .setName('role')
        .setDescription('Role yang akan diberikan saat verifikasi berhasil')
        .setRequired(false)
    )
    .addRoleOption((opt) =>
      opt
        .setName('role_unverified')
        .setDescription('Role unverified yang akan dicabut otomatis saat verifikasi berhasil')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('mode')
        .setDescription('Pilih metode verifikasi keamanan yang digunakan')
        .setRequired(false)
        .addChoices(
          { name: '🖼️ Canvas Image Captcha (Tinggi / Anti-Bot Mutakhir)', value: 'image' },
          { name: '🎯 Emoji Match Picker (Mudah / 1-Klik Ponsel)', value: 'emoji' },
          { name: '➕ Hitungan Matematika (Soal Aritmatika Pintar)', value: 'math' },
          { name: '🔤 Kode Teks Acak (Ketik Ulang Alfanumerik)', value: 'text' },
          { name: '⚡ 1-Klik Langsung (Tanpa Tantangan)', value: 'direct' }
        )
    )
    .addIntegerOption((opt) =>
      opt
        .setName('min_age_days')
        .setDescription('Batas minimal usia akun Discord dalam hari (Anti-Alt/Anti-Raid, contoh: 3)')
        .setRequired(false)
        .setMinValue(0)
        .setMaxValue(365)
    )
    .addChannelOption((opt) =>
      opt
        .setName('log_channel')
        .setDescription('Channel log untuk mencatat aktivitas verifikasi masuk')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    ),

  async execute(interaction) {
    const targetChannel = interaction.options.getChannel('channel');
    const verifyRole = interaction.options.getRole('role');
    const unverifiedRole = interaction.options.getRole('role_unverified');
    const mode = interaction.options.getString('mode');
    const minAgeDays = interaction.options.getInteger('min_age_days');
    const logChannel = interaction.options.getChannel('log_channel');

    const botMember = interaction.guild.members.me;

    // Cek Hierarki Role jika role diisi
    if (verifyRole && verifyRole.position >= botMember.roles.highest.position) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Hierarki Role Tidak Cukup',
            `Role ${verifyRole} posisinya sama atau lebih tinggi dari role bot (${botMember.roles.highest}).\nGeser posisi role bot ke atas role ${verifyRole} di Server Settings -> Roles!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (unverifiedRole && unverifiedRole.position >= botMember.roles.highest.position) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Hierarki Role Tidak Cukup',
            `Role unverified ${unverifiedRole} posisinya sama atau lebih tinggi dari role bot (${botMember.roles.highest}).\nGeser posisi role bot ke atas role ${unverifiedRole} di Server Settings -> Roles!`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const updates = {};
    if (targetChannel) updates.verifyChannel = targetChannel.id;
    if (verifyRole) updates.verifyRole = verifyRole.id;
    if (unverifiedRole) updates.verifyRemoveRole = unverifiedRole.id;
    if (mode) updates.verifyMode = mode;
    if (minAgeDays !== null) updates.verifyMinAccountAgeDays = minAgeDays;
    if (logChannel) {
      updates.logVerifyChannel = logChannel.id;
      updates.logChannel = updates.logChannel || logChannel.id;
    }

    if (Object.keys(updates).length > 0) {
      updateServerConfig(interaction.guildId, updates);
    }

    // Tampilkan Panel Pengaturan Verifikasi Interaktif ke Admin
    const dashboard = buildVerifyDashboard(interaction.guildId, interaction.guild);

    await interaction.reply({
      embeds: [dashboard.embed],
      components: dashboard.components,
      flags: MessageFlags.Ephemeral,
    });
  },
};
