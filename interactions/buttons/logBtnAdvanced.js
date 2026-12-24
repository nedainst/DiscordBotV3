const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { LogManager } = require('../../utils/logManager.js');
const { buildLogSetupDashboard } = require('../../utils/logDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: ['log_btn_autosetup', 'log_btn_ignore', 'log_btn_ignore_clear'],

  async execute(interaction) {
    const baseId = interaction.customId.split('|')[0];
    const guildId = interaction.guildId;

    // 1. Auto-Setup 1-Klik Kategori + 6 Channel Log Privat
    if (baseId === 'log_btn_autosetup') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const result = await LogManager.autoSetupLogChannels(interaction.guild);
      if (!result.ok) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Auto-Setup Log Gagal', result.error)],
        });
      }

      // Perbarui panel dashboard asal
      const dash = buildLogSetupDashboard(guildId, interaction.guild);
      await interaction.message.edit({ embeds: [dash.embed], components: dash.components }).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            '⚡ Activity Log 2.0 Berhasil Di-Setup Otomatis!',
            `Kategori privat **${result.category.name}** dan seluruh saluran log telah terhubung & diaktifkan.\n\n` +
            (result.created.length > 0 ? `✨ **Dibuat Baru (${result.created.length}):** ${result.created.join(', ')}\n` : '') +
            (result.reused.length > 0 ? `♻️ **Dipakai Ulang (${result.reused.length}):** ${result.reused.join(', ')}\n` : '') +
            '\n_Semua saluran bersifat privat (terkunci dari `@everyone`) dan semua kategori audit (termasuk Voice) sudah ON._'
          ),
        ],
      });
    }

    // 2. Buka Menu Pilih Channel yang Diabaikan dari Log Pesan
    if (baseId === 'log_btn_ignore') {
      const cfg = getServerConfig(guildId);
      const ignored = Array.isArray(cfg.logIgnoredChannels) ? cfg.logIgnoredChannels : [];

      const selectMenu = new ChannelSelectMenuBuilder()
        .setCustomId('log_sel_ignore')
        .setPlaceholder('🔕 Pilih hingga 10 channel yang ingin diabaikan dari Log Pesan...')
        .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setMinValues(0)
        .setMaxValues(10);

      const clearBtn = new ButtonBuilder()
        .setCustomId('log_btn_ignore_clear')
        .setLabel('Kosongkan Daftar Abaikan')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🗑️')
        .setDisabled(ignored.length === 0);

      return interaction.reply({
        embeds: [
          BotEmbed.info(
            '🔕 Filter Saluran Diabaikan (Anti-Spam Log)',
            `Saluran yang dipilih di sini tidak akan dicatat oleh **Log Pesan** (Hapus, Edit, Purge).\n` +
            `*(Catatan: Semua saluran Activity Log sudah diabaikan otomatis untuk mencegah loop.)*\n\n` +
            `**Saat Ini Diabaikan (${ignored.length}):**\n` +
            (ignored.length > 0 ? ignored.map((id) => `<#${id}>`).join(', ') : '`Tidak ada`')
          ),
        ],
        components: [
          new ActionRowBuilder().addComponents(selectMenu),
          new ActionRowBuilder().addComponents(clearBtn),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 3. Kosongkan Daftar Saluran Diabaikan
    if (baseId === 'log_btn_ignore_clear') {
      updateServerConfig(guildId, { logIgnoredChannels: [] });
      return interaction.update({
        embeds: [
          BotEmbed.success(
            '✅ Daftar Abaikan Dikosongkan',
            'Semua channel kini kembali dicatat oleh Log Pesan (kecuali channel log sendiri).'
          ),
        ],
        components: [],
      });
    }
  },
};
