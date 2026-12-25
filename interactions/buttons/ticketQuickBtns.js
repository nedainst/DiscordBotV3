const {
  ActionRowBuilder,
  UserSelectMenuBuilder,
  ChannelType,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { getTicket, updateTicket } = require('../../utils/ticketManager.js');
const { buildTicketDashboard, generateTicketPanel } = require('../../utils/ticketDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

const PRIORITY_CYCLE = [
  { key: 'normal', label: '🟢 Normal', prefix: '' },
  { key: 'high', label: '🟡 Penting', prefix: '🟡-' },
  { key: 'urgent', label: '🔴 Mendesak', prefix: '🔴-' },
];

function isTicketStaff(interaction, serverConfig) {
  const member = interaction.member;
  if (!member) return false;
  if (interaction.guild?.ownerId === interaction.user.id) return true;
  if (member.permissions.has(PermissionFlagsBits.Administrator) || member.permissions.has(PermissionFlagsBits.ManageChannels)) {
    return true;
  }
  return Boolean(serverConfig.ticketStaffRole && member.roles.cache.has(serverConfig.ticketStaffRole));
}

module.exports = {
  customId: ['btn_ticket_add_member', 'btn_ticket_priority', 'ticket_cfg_autosetup'],

  async execute(interaction) {
    const baseId = interaction.customId.split('|')[0];
    const guild = interaction.guild;
    const serverConfig = getServerConfig(guild.id);

    // 1. Auto-Setup Tiket 1-Klik (buat kategori, channel panel, dan langsung pasang panel)
    if (baseId === 'ticket_cfg_autosetup') {
      if (!interaction.member?.permissions?.has(PermissionFlagsBits.Administrator) && guild.ownerId !== interaction.user.id) {
        return interaction.reply({
          embeds: [BotEmbed.error('Akses Ditolak', 'Hanya Administrator yang dapat menjalankan Auto-Setup Tiket.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const botMember = guild.members.me;
      if (!botMember?.permissions?.has(PermissionFlagsBits.ManageChannels)) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Izin Kurang', 'Bot membutuhkan izin **Manage Channels** untuk membuat saluran tiket otomatis.')],
        });
      }

      let category = guild.channels.cache.find(
        (c) => c.type === ChannelType.GuildCategory && /tiket|ticket|bantuan|support/i.test(c.name)
      );
      if (!category) {
        category = await guild.channels.create({
          name: '🎫 TIKET BANTUAN',
          type: ChannelType.GuildCategory,
        });
      }

      let panelChan = guild.channels.cache.find(
        (c) => c.type === ChannelType.GuildText && /^(buat-tiket|tiket|ticket|support)$/i.test(c.name)
      );
      if (!panelChan) {
        panelChan = await guild.channels.create({
          name: 'buat-tiket',
          type: ChannelType.GuildText,
          parent: category.id,
          topic: 'Buka tiket bantuan privat bersama tim staf di sini.',
          permissionOverwrites: [
            { id: guild.roles.everyone.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory], deny: [PermissionFlagsBits.SendMessages] },
            { id: botMember.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks] },
          ],
        });
      }

      updateServerConfig(guild.id, {
        ticketPanelChannel: panelChan.id,
        ticketCategory: category.id,
      });

      const panel = generateTicketPanel(guild.id, guild);
      const sent = await panelChan.send({ embeds: [panel.embed], components: panel.components }).catch(() => null);
      if (sent) {
        updateServerConfig(guild.id, { ticketMessageId: sent.id });
      }

      const dash = buildTicketDashboard(guild.id, guild);
      await interaction.message.edit({ embeds: [dash.embed], components: dash.components }).catch(() => {});

      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            '⚡ Sistem Tiket 2.0 Siap Digunakan!',
            `• **Kategori:** \`${category.name}\`\n` +
            `• **Channel Panel:** <#${panelChan.id}>\n` +
            (sent ? `🔗 [Lihat Panel Tiket](${sent.url})` : '_Panel gagal dikirim, cek izin Send Messages bot._')
          ),
        ],
      });
    }

    const ticket = getTicket(interaction.channelId);
    if (!ticket) {
      return interaction.reply({
        content: '⚠️ Saluran ini bukan tiket aktif yang terdaftar.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Tambah Member ke Channel Tiket via Dropdown User
    if (baseId === 'btn_ticket_add_member') {
      if (interaction.user.id !== ticket.userId && !isTicketStaff(interaction, serverConfig)) {
        return interaction.reply({
          content: '⛔ Hanya pembuat tiket atau staf yang dapat menambahkan anggota ke tiket ini.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const select = new UserSelectMenuBuilder()
        .setCustomId('ticket_sel_add_member')
        .setPlaceholder('👥 Pilih member yang ingin ditambahkan ke tiket ini...')
        .setMaxValues(1);

      return interaction.reply({
        content: 'Pilih pengguna yang ingin diberikan akses ke ruang tiket ini:',
        components: [new ActionRowBuilder().addComponents(select)],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 3. Ubah Prioritas Tiket (Khusus Staf)
    if (baseId === 'btn_ticket_priority') {
      if (!isTicketStaff(interaction, serverConfig)) {
        return interaction.reply({
          content: '⛔ Hanya staf/moderator yang dapat mengubah prioritas tiket.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const curIdx = PRIORITY_CYCLE.findIndex((p) => p.key === (ticket.priority || 'normal'));
      const next = PRIORITY_CYCLE[(curIdx + 1) % PRIORITY_CYCLE.length];

      updateTicket(interaction.channelId, { priority: next.key });

      const cleanBaseName = interaction.channel.name.replace(/^(🟡|🔴)-/, '');
      await interaction.channel.setName(`${next.prefix}${cleanBaseName}`).catch(() => {});

      await interaction.channel.send({
        embeds: [
          BotEmbed.info(
            '🏷️ Prioritas Tiket Diperbarui',
            `Prioritas tiket ini diubah menjadi **${next.label}** oleh ${interaction.user}.`
          ),
        ],
      }).catch(() => {});

      return interaction.reply({
        content: `✅ Prioritas tiket diatur ke **${next.label}**.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
