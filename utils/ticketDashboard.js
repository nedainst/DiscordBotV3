const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const config = require('../config.json');

const TICKET_CATEGORIES = [
  { key: 'general', label: 'Bantuan Umum', emoji: '🎫', desc: 'Pertanyaan server, kendala akun, atau panduan member' },
  { key: 'report', label: 'Laporan Pelanggaran', emoji: '🚨', desc: 'Laporkan member toksik, spammer, scam, atau pelanggaran rules' },
  { key: 'partner', label: 'Kerjasama & Partnership', emoji: '🤝', desc: 'Ajukan promosi silang, sponsorship, atau kolaborasi event' },
  { key: 'appeal', label: 'Banding Sanksi / Unban', emoji: '⚖️', desc: 'Ajukan peninjauan ulang warn, timeout, atau sanksi lainnya' },
  { key: 'bug', label: 'Lapor Bug / Kendala Bot', emoji: '🐛', desc: 'Laporkan error fitur bot atau kendala teknis channel' },
];

function generateTicketPanel(guildId, guild) {
  const serverConfig = getServerConfig(guildId);
  const guildIcon = typeof guild?.iconURL === 'function' ? guild.iconURL({ dynamic: true }) : null;

  const defaultDesc =
    `Selamat datang di **Pusat Bantuan Resmi ${guild.name}**!\n\n` +
    `Pilih kategori layanan melalui **dropdown di bawah** atau klik tombol cepat untuk membuka ruang tiket privat bersama tim staf.\n\n` +
    `**📋 Panduan Singkat:**\n` +
    `• Jelaskan masalahmu dengan jelas agar staf bisa membantu lebih cepat.\n` +
    `• Percakapan di dalam tiket bersifat **100% privat** antara kamu dan tim staf.\n` +
    `• Transkrip otomatis diarsipkan saat tiket selesai ditutup.`;

  const embed = new EmbedBuilder()
    .setColor(serverConfig.ticketColor || config.colors.primary || '#5865F2')
    .setTitle(serverConfig.ticketTitle || '🎫 Pusat Layanan & Tiket Bantuan')
    .setDescription(serverConfig.ticketDesc || defaultDesc)
    .addFields(
      { name: '🎫 Bantuan Umum', value: 'Pertanyaan server & panduan', inline: true },
      { name: '🚨 Lapor Pelanggaran', value: 'Pengaduan member & scam', inline: true },
      { name: '🤝 Kerjasama', value: 'Partnership & kolaborasi', inline: true },
      { name: '⚖️ Banding Sanksi', value: 'Peninjauan warn / timeout', inline: true },
      { name: '🐛 Kendala Teknis', value: 'Lapor bug bot / channel', inline: true },
      { name: '🔒 Privasi', value: 'Khusus kamu & tim Staf', inline: true }
    )
    .setThumbnail(guildIcon)
    .setFooter({
      text: serverConfig.ticketFooter || `${guild?.name || 'Server'} • Silhouette Bot Ticket 2.0`,
      iconURL: guildIcon || undefined,
    })
    .setTimestamp();

  const rowSelect = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('ticket_open_select')
      .setPlaceholder('🎫 Pilih kategori tiket bantuan yang kamu butuhkan...')
      .addOptions(
        TICKET_CATEGORIES.map((c) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(c.label)
            .setValue(c.key)
            .setDescription(c.desc.substring(0, 95))
            .setEmoji(c.emoji)
        )
      )
  );

  const rowQuick = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_open_btn|general')
      .setLabel('Bantuan Umum')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🎫'),
    new ButtonBuilder()
      .setCustomId('ticket_open_btn|report')
      .setLabel('Lapor Pelanggaran')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🚨'),
    new ButtonBuilder()
      .setCustomId('ticket_open_btn|partner')
      .setLabel('Kerjasama')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🤝')
  );

  return { embed, components: [rowSelect, rowQuick] };
}

function buildTicketDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);

  const channelText = serverConfig.ticketPanelChannel ? `<#${serverConfig.ticketPanelChannel}>` : '`Belum ditentukan`';
  const categoryText = serverConfig.ticketCategory ? `<#${serverConfig.ticketCategory}>` : '`Otomatis (Tanpa Kategori)`';
  const staffRoleText = serverConfig.ticketStaffRole ? `<@&${serverConfig.ticketStaffRole}>` : '`Hanya Administrator`';

  const isConfigured = Boolean(serverConfig.ticketPanelChannel);
  const isDeployed = Boolean(isConfigured && serverConfig.ticketMessageId);

  const statusBadge = isDeployed
    ? '🟢 Aktif (Panel terpasang di channel)'
    : isConfigured
      ? '🟡 Siap Dipasang (Klik "Pasang Panel")'
      : '🔴 Belum Diatur (Klik "Auto-Setup 1-Klik" atau pilih channel di bawah)';

  const embed = new EmbedBuilder()
    .setColor(isDeployed ? (config.colors.success || '#10B981') : (serverConfig.ticketColor || config.colors.primary || '#5865F2'))
    .setTitle('🎫 Panel Kontrol & Setup Tiket 2.0')
    .setDescription(
      `Kelola sistem tiket bantuan interaktif **${guild.name}** (5 kategori, konfirmasi tutup aman, tambah member, prioritas, transkrip HTML, & survei CSAT).\n` +
      `Klik **⚡ Auto-Setup 1-Klik** untuk langsung membuat kategori, channel panel, dan memasang panel tiket secara otomatis.`
    )
    .addFields(
      { name: '📊 Status Tiket', value: statusBadge, inline: false },
      { name: '📍 Saluran Panel', value: channelText, inline: true },
      { name: '📁 Kategori Tiket', value: categoryText, inline: true },
      { name: '🛡️ Role Staf', value: staffRoleText, inline: true },
      {
        name: '🎨 Tampilan Panel',
        value:
          `• **Judul:** \`${serverConfig.ticketTitle || '🎫 Pusat Layanan & Tiket Bantuan'}\`\n` +
          `• **Warna:** \`${serverConfig.ticketColor || '#5865F2'}\`\n` +
          `• **Batas Tiket / Member:** \`${serverConfig.ticketLimitPerMember || 1} tiket aktif\``,
        inline: false,
      }
    )
    .setFooter({ text: `${guild.name} • Silhouette Bot Ticket 2.0` })
    .setTimestamp();

  const channelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('ticket_cfg_select_channel')
    .setPlaceholder('📍 Pilih saluran tempat panel tiket dipasang...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);
  if (serverConfig.ticketPanelChannel && guild.channels.cache.has(serverConfig.ticketPanelChannel)) {
    channelSelect.setDefaultChannels(serverConfig.ticketPanelChannel);
  }

  const categorySelect = new ChannelSelectMenuBuilder()
    .setCustomId('ticket_cfg_select_category')
    .setPlaceholder('📁 Pilih kategori tempat channel tiket baru dibuat...')
    .setChannelTypes(ChannelType.GuildCategory)
    .setMaxValues(1);
  if (serverConfig.ticketCategory && guild.channels.cache.has(serverConfig.ticketCategory)) {
    categorySelect.setDefaultChannels(serverConfig.ticketCategory);
  }

  const roleSelect = new RoleSelectMenuBuilder()
    .setCustomId('ticket_cfg_select_role')
    .setPlaceholder('🛡️ Pilih role staff/moderator pengelola tiket...')
    .setMaxValues(1);
  if (serverConfig.ticketStaffRole && guild.roles.cache.has(serverConfig.ticketStaffRole)) {
    roleSelect.setDefaultRoles(serverConfig.ticketStaffRole);
  }

  const rowButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_cfg_autosetup')
      .setLabel('Auto-Setup')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('⚡'),
    new ButtonBuilder()
      .setCustomId('ticket_cfg_deploy')
      .setLabel('Pasang Panel')
      .setStyle(ButtonStyle.Success)
      .setEmoji('📢')
      .setDisabled(!isConfigured),
    new ButtonBuilder()
      .setCustomId('ticket_cfg_edit_modal')
      .setLabel('Edit Teks')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🎨'),
    new ButtonBuilder()
      .setCustomId('ticket_cfg_preview')
      .setLabel('Pratinjau')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('👁️'),
    new ButtonBuilder()
      .setCustomId('ticket_cfg_delete')
      .setLabel('Hapus')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🗑️')
      .setDisabled(!isDeployed)
  );

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(channelSelect),
      new ActionRowBuilder().addComponents(categorySelect),
      new ActionRowBuilder().addComponents(roleSelect),
      rowButtons,
    ],
  };
}

async function renderTicketPanel(guildId, guild) {
  const { embed, components } = generateTicketPanel(guildId, guild);
  try {
    const { messageRenderer } = require('./messages/messageRenderer.js');
    const rendered = await messageRenderer.render(guildId, 'TICKET_OPEN_PANEL', {
      guild,
      server: guild?.name,
    });
    if (rendered && (rendered.embeds?.length > 0 || rendered.content)) {
      return {
        embed: rendered.embeds?.[0] || embed,
        embeds: rendered.embeds || [embed],
        content: rendered.content,
        components,
      };
    }
  } catch (_) {}
  return { embed, embeds: [embed], components };
}

module.exports = {
  TICKET_CATEGORIES,
  generateTicketPanel,
  renderTicketPanel,
  buildTicketDashboard,
};
