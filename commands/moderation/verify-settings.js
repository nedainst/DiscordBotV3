const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildVerifyDashboard, generateLivePanel } = require('../../utils/verifyDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('verify-settings')
    .setDescription('Panel Kontrol & Pengaturan Sistem Verifikasi Server')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addRoleOption((opt) =>
      opt.setName('role').setDescription('Role yang akan diberikan saat verifikasi berhasil').setRequired(false)
    )
    .addRoleOption((opt) =>
      opt
        .setName('role_unverified')
        .setDescription('Role unverified yang akan dicabut otomatis saat lolos verifikasi')
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('Channel tempat panel verifikasi akan dipasang')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('log_channel')
        .setDescription('Channel audit log untuk mencatat verifikasi masuk')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('mode')
        .setDescription('Pilih metode verifikasi yang digunakan member')
        .setRequired(false)
        .addChoices(
          { name: '🖼️ Canvas Image Captcha (Tinggi / Anti-Bot Mutakhir)', value: 'image' },
          { name: '🎯 Emoji Match Picker (Mudah / 1-Klik Ponsel)', value: 'emoji' },
          { name: '➕ Hitungan Matematika (Soal Penjumlahan / Perkalian)', value: 'math' },
          { name: '🔤 Kode Teks Acak (Ketik Ulang Alfanumerik)', value: 'text' },
          { name: '⚡ 1-Klik Langsung (Tanpa Tantangan)', value: 'direct' },
          { name: '📜 Persetujuan Rules Interaktif (Wajib Baca & Setuju)', value: 'rules' },
          { name: '✍️ Review Pendaftaran Staf (Antrean Manual Intake)', value: 'manual' }
        )
    )
    .addChannelOption((opt) =>
      opt
        .setName('channel_antrean')
        .setDescription('Channel penerimaan tiket pendaftaran manual untuk direview staf')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('min_trust_score')
        .setDescription('Batas minimal Skor Kepercayaan akun Discord (0 = mati, 1-100)')
        .setRequired(false)
        .setMinValue(0)
        .setMaxValue(100)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('min_age_days')
        .setDescription('Filter usia minimal akun Discord dalam hari (Anti-Alt/Anti-Raid)')
        .setRequired(false)
        .setMinValue(0)
        .setMaxValue(365)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('max_attempts')
        .setDescription('Maksimal percobaan gagal sebelum lockout (1 - 5)')
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(5)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('dm_welcome')
        .setDescription('Kirim pesan sambutan otomatis via DM setelah verifikasi?')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('lihat_analitik')
        .setDescription('Tampilkan dashboard analitik & metrik tingkat kelulusan verifikasi')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('pasang_langsung')
        .setDescription('Kirim/perbarui panel langsung ke channel setelah disimpan?')
        .setRequired(false)
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const role = interaction.options.getRole('role');
    const unverifiedRole = interaction.options.getRole('role_unverified');
    const channel = interaction.options.getChannel('channel');
    const logChannel = interaction.options.getChannel('log_channel');
    const channelAntrean = interaction.options.getChannel('channel_antrean');
    const mode = interaction.options.getString('mode');
    const minTrustScore = interaction.options.getInteger('min_trust_score');
    const minAgeDays = interaction.options.getInteger('min_age_days');
    const maxAttempts = interaction.options.getInteger('max_attempts');
    const dmWelcome = interaction.options.getBoolean('dm_welcome');
    const lihatAnalitik = interaction.options.getBoolean('lihat_analitik');
    const autoDeploy = interaction.options.getBoolean('pasang_langsung');

    const botMember = interaction.guild.members.me;

    // Jika admin hanya ingin melihat Analitik & Metrik Verifikasi
    if (lihatAnalitik) {
      const VerifyIntelligence = require('../../utils/verifyIntelligence.js');
      const analyticsEmbed = VerifyIntelligence.buildAnalyticsDashboard(interaction.guildId, interaction.guild);
      return interaction.editReply({
        embeds: [analyticsEmbed],
      });
    }

    // Cek hierarki role jika role diisi
    if (role && role.position >= botMember.roles.highest.position) {
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Hierarki Role Tidak Cukup',
            `Role ${role} posisinya sama atau lebih tinggi dari role bot (${botMember.roles.highest}).\nGeser posisi role bot ke atas role ${role} di Server Settings -> Roles!`
          ),
        ],
      });
    }

    if (unverifiedRole && unverifiedRole.position >= botMember.roles.highest.position) {
      return interaction.editReply({
        embeds: [
          BotEmbed.error(
            'Hierarki Role Tidak Cukup',
            `Role ${unverifiedRole} posisinya sama atau lebih tinggi dari role bot (${botMember.roles.highest}).\nGeser posisi role bot ke atas role ${unverifiedRole} di Server Settings -> Roles!`
          ),
        ],
      });
    }

    // Kumpulkan pembaruan data jika ada opsi yang dipilih
    const updates = {};
    if (role) updates.verifyRole = role.id;
    if (unverifiedRole) updates.verifyRemoveRole = unverifiedRole.id;
    if (channel) updates.verifyChannel = channel.id;
    if (channelAntrean) updates.verifyManualChannel = channelAntrean.id;
    if (logChannel) {
      updates.logVerifyChannel = logChannel.id;
      updates.logChannel = updates.logChannel || logChannel.id;
    }
    if (mode) updates.verifyMode = mode;
    if (minTrustScore !== null) updates.verifyMinTrustScore = minTrustScore;
    if (minAgeDays !== null) updates.verifyMinAccountAgeDays = minAgeDays;
    if (maxAttempts !== null) updates.verifyMaxAttempts = maxAttempts;
    if (dmWelcome !== null) updates.verifyDmWelcome = dmWelcome;

    if (Object.keys(updates).length > 0) {
      updateServerConfig(interaction.guildId, updates);
    }

    const currentConfig = getServerConfig(interaction.guildId);

    // Jika opsi pasang_langsung aktif dan konfigurasi lengkap
    if (autoDeploy) {
      if (!currentConfig.verifyChannel || !currentConfig.verifyRole) {
        return interaction.editReply({
          embeds: [
            BotEmbed.warning(
              'Konfigurasi Belum Lengkap',
              'Untuk memasang panel langsung, pastikan Role dan Channel verifikasi telah ditentukan!'
            ),
          ],
        });
      }

      const targetChannel = interaction.guild.channels.cache.get(currentConfig.verifyChannel);
      if (targetChannel) {
        // Hapus pesan lama jika ada
        if (currentConfig.verifyMessageId) {
          try {
            const oldMsg = await targetChannel.messages.fetch(currentConfig.verifyMessageId).catch(() => null);
            if (oldMsg) await oldMsg.delete().catch(() => {});
          } catch (e) {}
        }

        const { embed, components } = generateLivePanel(interaction.guildId, interaction.guild);
        const sentMessage = await targetChannel.send({ embeds: [embed], components });
        updateServerConfig(interaction.guildId, { verifyMessageId: sentMessage.id });
      }
    }

    // Tampilkan Dashboard Interaktif ke Admin
    const dashboard = buildVerifyDashboard(interaction.guildId, interaction.guild);

    await interaction.editReply({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
