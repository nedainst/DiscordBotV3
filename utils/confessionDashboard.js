const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const { getGuildStats } = require('./confessionManager.js');

function buildConfessionDashboard(guildId, guild) {
  const cfg = getServerConfig(guildId);
  const enabled = Boolean(cfg.confessionEnabled);
  const allowReplies = cfg.confessionAllowReplies !== false;
  const stickyPanel = cfg.confessionStickyPanel !== false;
  const allowPing = cfg.confessionAllowPing !== false;
  const dmNotify = Boolean(cfg.confessionDmNotify);
  const cooldownSec = cfg.confessionCooldownSec || 60;
  const replyCooldownSec = cfg.confessionReplyCooldownSec || 15;
  const bannedCount = Array.isArray(cfg.confessionBannedUsers) ? cfg.confessionBannedUsers.length : 0;
  const optOutCount = Array.isArray(cfg.confessionOptOutUsers) ? cfg.confessionOptOutUsers.length : 0;
  const stats = getGuildStats(guildId);

  const isSeparated = Boolean(
    cfg.confessionPanelChannel &&
    cfg.confessionChannel &&
    cfg.confessionPanelChannel !== cfg.confessionChannel
  );

  const panelDisplay = cfg.confessionPanelChannel
    ? `<#${cfg.confessionPanelChannel}> ${isSeparated ? '*(Terpisah ✨)*' : '*(Gabung Feed)*'}`
    : cfg.confessionChannel
      ? `<#${cfg.confessionChannel}> *(Ikut Feed)*`
      : '`Belum dipilih`';

  const embed = new EmbedBuilder()
    .setColor(enabled ? '#EC4899' : '#6B7280')
    .setTitle(`💌 Panel Pengaturan Menfess 4.0 • ${guild.name}`)
    .setDescription(
      'Kelola **Channel Feed**, **Panel Kirim Terpisah**, **Sistem Tag Member (Ping & DM)**, dan moderasi 1-klik staf.\n' +
      'Member kini bisa memilih target tag langsung dari Studio Menfess di panel!'
    )
    .addFields(
      { name: '📊 Status Sistem', value: enabled ? '🟢 **AKTIF**' : '🔴 **NONAKTIF**', inline: true },
      { name: '💬 Balas + OP Badge', value: allowReplies ? '🟢 Aktif' : '🔴 Nonaktif', inline: true },
      { name: '⏳ Cooldown', value: `Kirim: **${cooldownSec}d** • Balas: **${replyCooldownSec}d**`, inline: true },
      {
        name: '📖 Channel Feed Menfess',
        value: cfg.confessionChannel ? `<#${cfg.confessionChannel}>` : '`Belum dipilih`',
        inline: true,
      },
      {
        name: '📮 Channel Panel Kirim',
        value: panelDisplay,
        inline: true,
      },
      {
        name: '🕵️ Channel Log Staf',
        value: cfg.confessionLogChannel ? `<#${cfg.confessionLogChannel}>` : '`Belum dipilih (disarankan privat)`',
        inline: true,
      },
      {
        name: '🎯 Tag Member (Ping / DM)',
        value: `Ping: ${allowPing ? '🔔 **ON**' : '🔕 **OFF**'} • DM: ${dmNotify ? '📩 **ON**' : '❌ OFF'}`,
        inline: true,
      },
      {
        name: '📌 Auto-Sticky & Privasi',
        value: `${isSeparated ? '✨ Terpisah' : stickyPanel ? '📌 Sticky ON' : '📌 Sticky OFF'} • 🔕 ${optOutCount} opt-out`,
        inline: true,
      },
      {
        name: '📈 Statistik & Blokir',
        value: `**${stats.totalConfessions}** menfess • **${stats.totalLikes + stats.totalRelates}** reaksi • ⛔ \`${bannedCount}\``,
        inline: true,
      }
    )
    .setFooter({ text: 'Tip: Klik Pasang Panel lagi agar tampilan Panel Menfess 4.0 terbaru langsung muncul!' })
    .setTimestamp();

  const feedChanSelect = new ChannelSelectMenuBuilder()
    .setCustomId('confess_setup_channel')
    .setPlaceholder('📖 Pilih Channel Feed (tempat pesan Menfess tampil)...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);

  const panelChanSelect = new ChannelSelectMenuBuilder()
    .setCustomId('confess_setup_panel_channel')
    .setPlaceholder('📮 Pilih Channel Khusus Panel Kirim (pisahkan dari Feed)...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);

  const logChanSelect = new ChannelSelectMenuBuilder()
    .setCustomId('confess_setup_log')
    .setPlaceholder('🕵️ Pilih Channel Privat Staf (Log Pengirim + Moderasi 1-Klik)...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);

  const rowToggles = new ActionRowBuilder().addComponents(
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
      .setCustomId('confess_setup_ping')
      .setLabel(`Ping Tag: ${allowPing ? 'ON' : 'OFF'}`)
      .setStyle(allowPing ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🔔'),
    new ButtonBuilder()
      .setCustomId('confess_setup_dm')
      .setLabel(`DM Tag: ${dmNotify ? 'ON' : 'OFF'}`)
      .setStyle(dmNotify ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('📩'),
    new ButtonBuilder()
      .setCustomId('confess_setup_sticky')
      .setLabel(`Sticky: ${stickyPanel ? 'ON' : 'OFF'}`)
      .setStyle(stickyPanel ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('📌')
  );

  const rowActions = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('confess_setup_cooldown')
      .setLabel('Atur Cooldown')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('⏱️'),
    new ButtonBuilder()
      .setCustomId('confess_setup_panel')
      .setLabel('Pasang / Perbarui Panel')
      .setStyle(ButtonStyle.Success)
      .setEmoji('📮')
      .setDisabled(!cfg.confessionChannel && !cfg.confessionPanelChannel)
  );

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(feedChanSelect),
      new ActionRowBuilder().addComponents(panelChanSelect),
      new ActionRowBuilder().addComponents(logChanSelect),
      rowToggles,
      rowActions,
    ],
  };
}

module.exports = {
  buildConfessionDashboard,
};
