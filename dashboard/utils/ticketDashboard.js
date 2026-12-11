const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const config = require('../config.json');

/**
 * Membuat Embed dan Komponen Panel Tiket Publik yang dipasang di saluran tujuan
 * @param {string} guildId
 * @param {import('discord.js').Guild} guild
 */
function generateTicketPanel(guildId, guild) {
  const serverConfig = getServerConfig(guildId);

  const defaultDesc =
    `Selamat datang di layanan bantuan resmi **${guild.name}**!\n\n` +
    `Butuh bantuan dari tim moderator, ingin melaporkan pelanggaran, atau mengajukan kerjasama?\n` +
    `Silakan klik salah satu tombol di bawah ini. Anda akan diminta mengisi **formulir modal singkat**, lalu sistem akan membuatkan **ruang percakapan privat khusus** bersama staff kami.\n\n` +
    `> 🔒 *Percakapan di dalam tiket bersifat rahasia dan hanya dapat diakses oleh Anda dan tim Staff/Admin.*`;

  const embed = new EmbedBuilder()
    .setColor(serverConfig.ticketColor || config.colors.primary)
    .setTitle(serverConfig.ticketTitle || '📩 Pusat Layanan & Tiket Bantuan Server')
    .setDescription(serverConfig.ticketDesc || defaultDesc)
    .addFields(
      {
        name: '🎫 Tiket Bantuan Umum',
        value: 'Pertanyaan seputar server, kendala teknis bot, atau panduan anggota.',
        inline: true,
      },
      {
        name: '🚨 Laporan Pelanggaran',
        value: 'Pengaduan perilaku toksik, spammer, penipu, atau pelanggaran rules.',
        inline: true,
      },
      {
        name: '🤝 Kerjasama & Partnership',
        value: 'Pengajuan promosi silang, sponsorship, kolaborasi server, atau event.',
        inline: true,
      }
    )
    .setThumbnail(typeof guild?.iconURL === 'function' ? guild.iconURL({ dynamic: true }) : null)
    .setFooter({
      text: serverConfig.ticketFooter || `${guild?.name || 'Server'} • Sistem Tiket Terpadu`,
      iconURL: (typeof guild?.iconURL === 'function' ? guild.iconURL({ dynamic: true }) : null) || undefined,
    })
    .setTimestamp();

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_open_btn|general')
      .setLabel('Buka Tiket Umum')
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

  return { embed, components: [row] };
}

/**
 * Membuat Dashboard Pengaturan Panel Tiket untuk Administrator
 * @param {string} guildId
 * @param {import('discord.js').Guild} guild
 */
function buildTicketDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);

  const channelText = serverConfig.ticketPanelChannel
    ? `<#${serverConfig.ticketPanelChannel}>`
    : '`Belum ditentukan`';

  const categoryText = serverConfig.ticketCategory
    ? `<#${serverConfig.ticketCategory}>`
    : '`Otomatis (Tanpa Kategori)`';

  const staffRoleText = serverConfig.ticketStaffRole
    ? `<@&${serverConfig.ticketStaffRole}>`
    : '`Hanya Administrator`';

  const isConfigured = Boolean(serverConfig.ticketPanelChannel);
  const isDeployed = Boolean(isConfigured && serverConfig.ticketMessageId);

  let statusBadge = '🔴 Belum Diatur (Pilih Saluran Penempatan di bawah)';
  if (isDeployed) {
    statusBadge = '🟢 Aktif (Panel sedang terpasang di channel)';
  } else if (isConfigured) {
    statusBadge = '🟡 Siap Dipasang (Klik "Pasang / Kirim Ulang" di bawah)';
  }

  const embed = new EmbedBuilder()
    .setColor(isDeployed ? config.colors.success : (serverConfig.ticketColor || config.colors.primary))
    .setTitle('🎫 Panel Kontrol & Setup Tiket Server')
    .setDescription(
      `Konfigurasi dan pasang pusat bantuan tiket interaktif untuk **${guild.name}**.\n` +
      `Gunakan menu pilihan & tombol di bawah ini untuk menentukan saluran panel, kategori tiket baru, role staff, serta kustomisasi tampilan teks dan warna embed tiket.`
    )
    .addFields(
      { name: '📊 Status Tiket', value: statusBadge, inline: false },
      { name: '📍 Saluran Penempatan Panel', value: channelText, inline: true },
      { name: '📁 Kategori Saluran Tiket', value: categoryText, inline: true },
      { name: '🛡️ Role Staff / Moderator', value: staffRoleText, inline: true },
      {
        name: '🎨 Tampilan Panel Tiket',
        value:
          `• **Judul Panel:** \`${serverConfig.ticketTitle || '📩 Pusat Layanan & Tiket Bantuan Server'}\`\n` +
          `• **Warna Aksen:** \`${serverConfig.ticketColor || '#5865F2'}\`\n` +
          `• **Footer:** \`${serverConfig.ticketFooter || `${guild.name} • Sistem Tiket Terpadu`}\``,
        inline: false,
      }
    )
    .setFooter({ text: `${guild.name} • Setup Tiket Terpadu` })
    .setTimestamp();

  // Baris 1: Dropdown Pilih Saluran Panel
  const channelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('ticket_cfg_select_channel')
    .setPlaceholder('📍 Pilih saluran tempat panel tiket dipasang...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);

  if (serverConfig.ticketPanelChannel && guild.channels.cache.has(serverConfig.ticketPanelChannel)) {
    channelSelect.setDefaultChannels(serverConfig.ticketPanelChannel);
  }

  // Baris 2: Dropdown Pilih Kategori Tiket
  const categorySelect = new ChannelSelectMenuBuilder()
    .setCustomId('ticket_cfg_select_category')
    .setPlaceholder('📁 Pilih kategori tempat tiket baru dibuat (Opsional)...')
    .setChannelTypes(ChannelType.GuildCategory)
    .setMaxValues(1);

  if (serverConfig.ticketCategory && guild.channels.cache.has(serverConfig.ticketCategory)) {
    categorySelect.setDefaultChannels(serverConfig.ticketCategory);
  }

  // Baris 3: Dropdown Pilih Role Staff
  const roleSelect = new RoleSelectMenuBuilder()
    .setCustomId('ticket_cfg_select_role')
    .setPlaceholder('🛡️ Pilih role staff/moderator pengelola tiket...')
    .setMaxValues(1);

  if (serverConfig.ticketStaffRole && guild.roles.cache.has(serverConfig.ticketStaffRole)) {
    roleSelect.setDefaultRoles(serverConfig.ticketStaffRole);
  }

  const rowChannel = new ActionRowBuilder().addComponents(channelSelect);
  const rowCategory = new ActionRowBuilder().addComponents(categorySelect);
  const rowRole = new ActionRowBuilder().addComponents(roleSelect);

  // Baris 4: Tombol Aksi (Edit Modal, Deploy, Preview, Delete)
  const rowButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_cfg_edit_modal')
      .setLabel('Edit Teks & Embed')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🎨'),
    new ButtonBuilder()
      .setCustomId('ticket_cfg_deploy')
      .setLabel('Pasang / Kirim Ulang')
      .setStyle(ButtonStyle.Success)
      .setEmoji('📢')
      .setDisabled(!isConfigured),
    new ButtonBuilder()
      .setCustomId('ticket_cfg_preview')
      .setLabel('Pratinjau Panel')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('👁️'),
    new ButtonBuilder()
      .setCustomId('ticket_cfg_delete')
      .setLabel('Hapus Panel')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🗑️')
      .setDisabled(!isDeployed)
  );

  return {
    embed,
    components: [rowChannel, rowCategory, rowRole, rowButtons],
  };
}

/**
 * Render panel tiket menggunakan Universal Message Engine (dengan fallback)
 */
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
  generateTicketPanel,
  renderTicketPanel,
  buildTicketDashboard,
};
