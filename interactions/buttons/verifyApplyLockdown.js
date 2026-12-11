const { MessageFlags, PermissionFlagsBits } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildHideChannelsDashboard } = require('../../utils/verifyDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: 'verify_cfg_apply_lockdown',

  async execute(interaction) {
    const serverConfig = getServerConfig(interaction.guildId);

    // Cek Role Verifikasi
    if (!serverConfig.verifyRole) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Role Verifikasi Belum Diatur',
            'Silakan kembali ke menu utama dan pilih **Role Verifikasi** terlebih dahulu!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Cek Izin Bot
    const botMember = interaction.guild.members.me;
    if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels) || !botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Izin Bot Tidak Lengkap',
            'Bot membutuhkan izin **Manage Channels** (Kelola Saluran) dan **Manage Roles** (Kelola Peran) untuk mengatur visibilitas channel secara otomatis!'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Defer update karena proses update permission ke seluruh channel memerlukan waktu
    await interaction.deferUpdate();

    try {
      const channels = await interaction.guild.channels.fetch();
      const everyoneRole = interaction.guild.roles.everyone;
      const verifyRole = interaction.guild.roles.cache.get(serverConfig.verifyRole);

      // Kumpulkan daftar ID channel yang dikecualikan (tetap terlihat)
      const exemptIds = new Set(serverConfig.exemptChannels || []);
      if (serverConfig.verifyChannel) {
        exemptIds.add(serverConfig.verifyChannel);
      }

      let processedCount = 0;
      let hiddenCount = 0;

      for (const [id, channel] of channels) {
        if (!channel || channel.isThread?.() || !channel.permissionOverwrites) continue;

        const isExempt = exemptIds.has(id);

        if (isExempt) {
          // Channel Pengecualian: @everyone boleh melihat
          await channel.permissionOverwrites.edit(everyoneRole, {
            ViewChannel: true,
            ...(channel.id === serverConfig.verifyChannel ? { SendMessages: false } : {}),
          }).catch(() => {});

          if (verifyRole) {
            await channel.permissionOverwrites.edit(verifyRole, {
              ViewChannel: true,
            }).catch(() => {});
          }
        } else {
          // Channel Reguler (Text, Voice, Kategori, dll): Sembunyikan dari @everyone
          await channel.permissionOverwrites.edit(everyoneRole, {
            ViewChannel: false,
          }).catch(() => {});

          if (verifyRole) {
            await channel.permissionOverwrites.edit(verifyRole, {
              ViewChannel: true,
            }).catch(() => {});
          }
          hiddenCount++;
        }

        processedCount++;
        // Jeda 50ms untuk menghindari rate limit jika server memiliki banyak channel
        if (processedCount % 3 === 0) {
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      }

      // Simpan status aktif ke konfigurasi
      updateServerConfig(interaction.guildId, { hideChannelsEnabled: true });

      const dashboard = buildHideChannelsDashboard(interaction.guildId, interaction.guild);

      await interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });

      await interaction.followUp({
        embeds: [
          BotEmbed.success(
            'Proteksi Channel Berhasil Diterapkan!',
            `Sistem visibilitas telah diaktifkan:\n\n` +
              `• **${hiddenCount} Channel / Kategori** berhasil disembunyikan untuk member unverified.\n` +
              `• **${exemptIds.size} Channel Pengecualian** tetap dapat dilihat oleh member unverified.\n` +
              `• Akses penuh ke seluruh channel akan otomatis terbuka ketika member menyelesaikan verifikasi.`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    } catch (error) {
      console.error('[APPLY LOCKDOWN ERROR]', error);
      await interaction.followUp({
        embeds: [
          BotEmbed.error('Gagal Mengatur Channel', 'Terjadi kesalahan teknis saat memperbarui izin channel.'),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
