const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-restricted')
    .setDescription('Konfigurasi Modul Keamanan Restricted (Role Admin/Mod & Kebijakan Hak Akses)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addRoleOption((opt) =>
      opt
        .setName('role_admin')
        .setDescription('Role yang memiliki izin penuh mengeksekusi semua perintah admin bot')
        .setRequired(false)
    )
    .addRoleOption((opt) =>
      opt
        .setName('role_mod')
        .setDescription('Role yang memiliki izin mengeksekusi perintah moderasi bot')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('log_percobaan')
        .setDescription('Catat percobaan eksekusi tanpa izin ke saluran log audit keamanan')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('izinkan_permohonan')
        .setDescription('Tampilkan tombol & modal formulir permohonan akses untuk member')
        .setRequired(false)
    ),

  async execute(interaction) {
    const roleAdmin = interaction.options.getRole('role_admin');
    const roleMod = interaction.options.getRole('role_mod');
    const logPercobaan = interaction.options.getBoolean('log_percobaan');
    const izinkanPermohonan = interaction.options.getBoolean('izinkan_permohonan');

    const updates = {};
    if (roleAdmin) updates.adminRole = roleAdmin.id;
    if (roleMod) updates.modRole = roleMod.id;
    if (logPercobaan !== null) updates.logRestrictedAttempts = logPercobaan;
    if (izinkanPermohonan !== null) updates.allowRestrictedRequests = izinkanPermohonan;

    let updatedConfig = getServerConfig(interaction.guildId);
    if (Object.keys(updates).length > 0) {
      updatedConfig = updateServerConfig(interaction.guildId, updates);
    }

    const adminRoleText = updatedConfig.adminRole ? `<@&${updatedConfig.adminRole}>` : '`Belum ditentukan`';
    const modRoleText = updatedConfig.modRole ? `<@&${updatedConfig.modRole}>` : '`Belum ditentukan`';
    const logAttemptsStatus = updatedConfig.logRestrictedAttempts !== false ? '🟢 Aktif (Audit Log)' : '🔴 Nonaktif';
    const reqStatus = updatedConfig.allowRestrictedRequests !== false ? '🟢 Aktif (Tombol & Modal Form)' : '🔴 Nonaktif';

    const embed = new EmbedBuilder()
      .setColor('#EF4444')
      .setTitle('🛡️ Panel Konfigurasi Modul Restricted Access')
      .setDescription(
        `Modul **Restricted** memastikan seluruh perintah administratif dan moderasi bot terlindungi secara berlapis dari akses member umum.\n\n` +
        `Member yang tidak memiliki izin Discord atau Role Staf terkait akan langsung dicegat dengan **Tampilan Embed Restricted** dan diberikan opsi mengajukan **Modal Permohonan Akses**.`
      )
      .addFields(
        {
          name: '👑 Role Administrator Bot',
          value: `**Role:** ${adminRoleText}\n_Diberikan akses penuh ke seluruh perintah bot._`,
          inline: true,
        },
        {
          name: '🔨 Role Moderator Bot',
          value: `**Role:** ${modRoleText}\n_Diberikan akses ke perintah moderasi (ban, kick, warn, dll)._`,
          inline: true,
        },
        {
          name: '⚙️ Kebijakan Proteksi',
          value:
            `• **Log Percobaan Ilegal:** ${logAttemptsStatus}\n` +
            `• **Formulir Modal Permohonan:** ${reqStatus}`,
          inline: false,
        },
        {
          name: '📑 Perintah Cepat Pengaturan',
          value:
            'Gunakan opsi pada command `/setup-restricted`:\n' +
            '`/setup-restricted role_admin:@Role` • `/setup-restricted role_mod:@Role`\n' +
            '`/setup-restricted log_percobaan:True/False` • `/setup-restricted izinkan_permohonan:True/False`',
          inline: false,
        }
      )
      .setThumbnail('https://cdn-icons-png.flaticon.com/512/6711/6711656.png')
      .setFooter({
        text: `${interaction.guild.name} • Pengaturan Keamanan Terpadu`,
        iconURL: interaction.guild.iconURL({ dynamic: true }) || undefined,
      })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('restricted_dash_refresh')
        .setLabel('Segarkan Status')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🔄'),
      new ButtonBuilder()
        .setCustomId('restricted_dash_toggle_log')
        .setLabel(`Audit Log: ${updatedConfig.logRestrictedAttempts !== false ? 'ON' : 'OFF'}`)
        .setStyle(updatedConfig.logRestrictedAttempts !== false ? ButtonStyle.Success : ButtonStyle.Danger)
        .setEmoji('📜'),
      new ButtonBuilder()
        .setCustomId('restricted_dash_toggle_req')
        .setLabel(`Modal Request: ${updatedConfig.allowRestrictedRequests !== false ? 'ON' : 'OFF'}`)
        .setStyle(updatedConfig.allowRestrictedRequests !== false ? ButtonStyle.Primary : ButtonStyle.Secondary)
        .setEmoji('📩')
    );

    return interaction.reply({
      embeds: [embed],
      components: [row],
      flags: MessageFlags.Ephemeral,
    });
  },
};
