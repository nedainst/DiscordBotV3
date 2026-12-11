const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  PermissionFlagsBits,
} = require('discord.js');
const { showRequestAccessModal, showRestrictedInfo } = require('../../utils/restrictedGuard.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: [
    'restricted_req',
    'restricted_info',
    'restricted_dash_refresh',
    'restricted_dash_toggle_log',
    'restricted_dash_toggle_req',
  ],

  async execute(interaction) {
    const rawId = interaction.customId || '';
    const parts = rawId.split('|');
    const action = parts[0];
    const commandName = parts[1] || 'perintah-admin';

    // 1. Aksi Member: Permohonan Akses & Info Kebijakan
    if (action === 'restricted_req') {
      return showRequestAccessModal(interaction, commandName);
    }

    if (action === 'restricted_info') {
      return showRestrictedInfo(interaction, commandName);
    }

    // 2. Aksi Admin: Dashboard Pengaturan Restricted
    if (action.startsWith('restricted_dash_')) {
      const isOwner = interaction.guild?.ownerId === interaction.user.id;
      const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);

      if (!isOwner && !isAdmin) {
        return interaction.reply({
          embeds: [BotEmbed.error('Akses Ditolak', 'Hanya Administrator yang dapat mengonfigurasi dashboard restricted!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      let currentConfig = getServerConfig(interaction.guildId);

      if (action === 'restricted_dash_toggle_log') {
        const nextVal = currentConfig.logRestrictedAttempts === false ? true : false;
        currentConfig = updateServerConfig(interaction.guildId, { logRestrictedAttempts: nextVal });
      } else if (action === 'restricted_dash_toggle_req') {
        const nextVal = currentConfig.allowRestrictedRequests === false ? true : false;
        currentConfig = updateServerConfig(interaction.guildId, { allowRestrictedRequests: nextVal });
      }

      const adminRoleText = currentConfig.adminRole ? `<@&${currentConfig.adminRole}>` : '`Belum ditentukan`';
      const modRoleText = currentConfig.modRole ? `<@&${currentConfig.modRole}>` : '`Belum ditentukan`';
      const logAttemptsStatus = currentConfig.logRestrictedAttempts !== false ? '🟢 Aktif (Audit Log)' : '🔴 Nonaktif';
      const reqStatus = currentConfig.allowRestrictedRequests !== false ? '🟢 Aktif (Tombol & Modal Form)' : '🔴 Nonaktif';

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
          .setLabel(`Audit Log: ${currentConfig.logRestrictedAttempts !== false ? 'ON' : 'OFF'}`)
          .setStyle(currentConfig.logRestrictedAttempts !== false ? ButtonStyle.Success : ButtonStyle.Danger)
          .setEmoji('📜'),
        new ButtonBuilder()
          .setCustomId('restricted_dash_toggle_req')
          .setLabel(`Modal Request: ${currentConfig.allowRestrictedRequests !== false ? 'ON' : 'OFF'}`)
          .setStyle(currentConfig.allowRestrictedRequests !== false ? ButtonStyle.Primary : ButtonStyle.Secondary)
          .setEmoji('📩')
      );

      if (interaction.isButton() && typeof interaction.update === 'function') {
        return interaction.update({
          embeds: [embed],
          components: [row],
        });
      } else {
        return interaction.reply({
          embeds: [embed],
          components: [row],
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  },
};
