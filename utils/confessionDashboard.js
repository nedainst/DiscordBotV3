const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');

function buildConfessionDashboard(guildId, guild) {
  const cfg = getServerConfig(guildId);
  const enabled = Boolean(cfg.confessionEnabled);
  const allowReplies = cfg.confessionAllowReplies !== false;
  const cooldownSec = cfg.confessionCooldownSec || 60;
  const bannedCount = Array.isArray(cfg.confessionBannedUsers) ? cfg.confessionBannedUsers.length : 0;

  const embed = new EmbedBuilder()
    .setColor(enabled ? '#EC4899' : '#6B7280')
    .setTitle(`💌 Panel Pengaturan Menfess & Confession • ${guild.name}`)
    .setDescription(
      'Atur sistem **Menfess Anonim** (6 kategori, tombol Suka, Balas Anonim di Thread, & Laporan ke Log Rahasia Staf) langsung dari panel di bawah ini.'
    )
    .addFields(
      { name: '📊 Status Sistem', value: enabled ? '🟢 **AKTIF**' : '🔴 **NONAKTIF**', inline: true },
      { name: '💬 Balas di Thread', value: allowReplies ? '🟢 Aktif' : '🔴 Nonaktif', inline: true },
      { name: '⏳ Cooldown', value: `**${cooldownSec} detik**`, inline: true },
      {
        name: '📍 Channel Publik Menfess',
        value: cfg.confessionChannel ? `<#${cfg.confessionChannel}>` : '`Belum dipilih`',
        inline: true,
      },
      {
        name: '🕵️ Channel Log Rahasia Staf',
        value: cfg.confessionLogChannel ? `<#${cfg.confessionLogChannel}>` : '`Belum dipilih (disarankan privat)`',
        inline: true,
      },
      {
        name: '⛔ Akun Diblokir',
        value: `\`${bannedCount} akun\``,
        inline: true,
      }
    )
    .setFooter({ text: 'Pilih channel lewat dropdown di bawah, lalu klik Pasang Panel Menfess!' })
    .setTimestamp();

  const pubChanSelect = new ChannelSelectMenuBuilder()
    .setCustomId('confess_setup_channel')
    .setPlaceholder('📍 Pilih channel publik untuk Menfess Anonim...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);

  const logChanSelect = new ChannelSelectMenuBuilder()
    .setCustomId('confess_setup_log')
    .setPlaceholder('🕵️ Pilih channel privat staf untuk Log Pengirim Asli...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);

  const rowButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('confess_setup_toggle')
      .setLabel(enabled ? 'Matikan' : 'Aktifkan')
      .setStyle(enabled ? ButtonStyle.Danger : ButtonStyle.Success)
      .setEmoji(enabled ? '⏹️' : '▶️'),
    new ButtonBuilder()
      .setCustomId('confess_setup_replies')
      .setLabel(`Balas: ${allowReplies ? 'ON' : 'OFF'}`)
      .setStyle(allowReplies ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('💬'),
    new ButtonBuilder()
      .setCustomId('confess_setup_cooldown')
      .setLabel('Atur Cooldown')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('⏱️'),
    new ButtonBuilder()
      .setCustomId('confess_setup_panel')
      .setLabel('Pasang Panel Menfess')
      .setStyle(ButtonStyle.Success)
      .setEmoji('📌')
      .setDisabled(!cfg.confessionChannel)
  );

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(pubChanSelect),
      new ActionRowBuilder().addComponents(logChanSelect),
      rowButtons,
    ],
  };
}

module.exports = {
  buildConfessionDashboard,
};
