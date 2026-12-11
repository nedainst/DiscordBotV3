const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildTicketDashboard, generateTicketPanel } = require('../../utils/ticketDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setup-ticket')
    .setDescription('Panel Kontrol & Pengaturan Sistem Tiket Bantuan Interaktif')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((opt) =>
      opt
        .setName('channel')
        .setDescription('Saluran tempat panel tiket akan dipasang')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('kategori')
        .setDescription('Kategori tempat saluran tiket baru akan dibuat')
        .addChannelTypes(ChannelType.GuildCategory)
        .setRequired(false)
    )
    .addRoleOption((opt) =>
      opt
        .setName('role_staff')
        .setDescription('Role moderator / staff yang dapat melihat dan merespons tiket')
        .setRequired(false)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('pasang_langsung')
        .setDescription('Kirim/pasang panel tiket langsung ke saluran setelah disimpan?')
        .setRequired(false)
    ),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const targetChannel = interaction.options.getChannel('channel');
    const category = interaction.options.getChannel('kategori');
    const staffRole = interaction.options.getRole('role_staff');
    const autoDeploy = interaction.options.getBoolean('pasang_langsung');

    // Kumpulkan pembaruan data jika ada opsi yang dipilih
    const updates = {};
    if (targetChannel) updates.ticketPanelChannel = targetChannel.id;
    if (category) updates.ticketCategory = category.id;
    if (staffRole) updates.ticketStaffRole = staffRole.id;

    if (Object.keys(updates).length > 0) {
      updateServerConfig(interaction.guildId, updates);
    }

    const currentConfig = getServerConfig(interaction.guildId);

    // Jika admin meminta pasang_langsung
    if (autoDeploy) {
      if (!currentConfig.ticketPanelChannel) {
        return interaction.editReply({
          embeds: [
            BotEmbed.warning(
              'Saluran Belum Ditentukan',
              'Untuk memasang panel langsung, tentukan opsi saluran terlebih dahulu!'
            ),
          ],
        });
      }

      const chan = interaction.guild.channels.cache.get(currentConfig.ticketPanelChannel);
      if (chan) {
        try {
          if (currentConfig.ticketMessageId) {
            const oldMsg = await chan.messages.fetch(currentConfig.ticketMessageId).catch(() => null);
            if (oldMsg) await oldMsg.delete().catch(() => {});
          }

          const { embed, components } = generateTicketPanel(interaction.guildId, interaction.guild);
          const sentMessage = await chan.send({ embeds: [embed], components });
          updateServerConfig(interaction.guildId, { ticketMessageId: sentMessage.id });
        } catch (err) {
          console.error('[SETUP TICKET DIRECT DEPLOY ERROR]', err);
        }
      }
    }

    // Tampilkan Panel Kontrol / Setup Dashboard Interaktif ke Admin
    const dashboard = buildTicketDashboard(interaction.guildId, interaction.guild);

    await interaction.editReply({
      embeds: [dashboard.embed],
      components: dashboard.components,
    });
  },
};
