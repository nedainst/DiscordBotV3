const {
  MessageFlags,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');
const {
  buildAntiNukeDashboard,
  triggerEmergencyPanicLockdown,
  disableEmergencyPanicLockdown,
} = require('../../utils/antinukeManager.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: [
    'antinuke_panic_trigger',
    'antinuke_panic_disable',
    'antinuke_config_threshold',
    'antinuke_toggle_status',
    'antinuke_refresh',
  ],

  async execute(interaction) {
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);

    if (!isOwner && !isAdmin) {
      return interaction.reply({
        embeds: [BotEmbed.error('Akses Ditolak', 'Hanya Administrator atau Server Owner yang dapat mengelola sistem Anti-Nuke!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const action = interaction.customId;

    // 1. Picu Tombol Panik Darurat
    if (action === 'antinuke_panic_trigger') {
      await interaction.deferUpdate();
      await triggerEmergencyPanicLockdown(
        interaction.guild,
        interaction.user,
        `Pemicu Tombol Panik oleh ${interaction.user.tag}`
      );
      const dash = buildAntiNukeDashboard(interaction.guildId, interaction.guild);
      return interaction.editReply({
        embeds: [dash.embed],
        components: dash.components,
      });
    }

    // 2. Matikan Mode Panik
    if (action === 'antinuke_panic_disable') {
      await interaction.deferUpdate();
      await disableEmergencyPanicLockdown(interaction.guild, interaction.user);
      const dash = buildAntiNukeDashboard(interaction.guildId, interaction.guild);
      return interaction.editReply({
        embeds: [dash.embed],
        components: dash.components,
      });
    }

    // 3. Toggle Status Proteksi
    if (action === 'antinuke_toggle_status') {
      const cfg = getServerConfig(interaction.guildId);
      const nextStatus = cfg.antiNukeEnabled === false ? true : false;
      updateServerConfig(interaction.guildId, { antiNukeEnabled: nextStatus });

      const dash = buildAntiNukeDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dash.embed],
        components: dash.components,
      });
    }

    // 4. Segarkan Dashboard
    if (action === 'antinuke_refresh') {
      const dash = buildAntiNukeDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dash.embed],
        components: dash.components,
      });
    }

    // 5. Buka Modal Konfigurasi Batas Ambang
    if (action === 'antinuke_config_threshold') {
      const cfg = getServerConfig(interaction.guildId);
      const limits = cfg.antiNukeLimits || {};

      const modal = new ModalBuilder()
        .setCustomId('antinuke_modal_threshold')
        .setTitle('⚙️ Atur Batas Ambang Anti-Nuke');

      const inputChanDel = new TextInputBuilder()
        .setCustomId('limit_chan_del')
        .setLabel('Maks Hapus Saluran:')
        .setStyle(TextInputStyle.Short)
        .setValue(String(limits.channelDelete || 3))
        .setRequired(true)
        .setMaxLength(3);

      const inputRoleDel = new TextInputBuilder()
        .setCustomId('limit_role_del')
        .setLabel('Maks Hapus Peran (Role):')
        .setStyle(TextInputStyle.Short)
        .setValue(String(limits.roleDelete || 3))
        .setRequired(true)
        .setMaxLength(3);

      const inputBan = new TextInputBuilder()
        .setCustomId('limit_ban')
        .setLabel('Maks Ban Member:')
        .setStyle(TextInputStyle.Short)
        .setValue(String(limits.banAdd || 3))
        .setRequired(true)
        .setMaxLength(3);

      const inputKick = new TextInputBuilder()
        .setCustomId('limit_kick')
        .setLabel('Maks Kick Member:')
        .setStyle(TextInputStyle.Short)
        .setValue(String(limits.kickMember || 3))
        .setRequired(true)
        .setMaxLength(3);

      const inputWindow = new TextInputBuilder()
        .setCustomId('limit_window')
        .setLabel('Jendela Waktu Deteksi (Detik):')
        .setStyle(TextInputStyle.Short)
        .setValue(String(limits.windowSec || 15))
        .setRequired(true)
        .setMaxLength(3);

      modal.addComponents(
        new ActionRowBuilder().addComponents(inputChanDel),
        new ActionRowBuilder().addComponents(inputRoleDel),
        new ActionRowBuilder().addComponents(inputBan),
        new ActionRowBuilder().addComponents(inputKick),
        new ActionRowBuilder().addComponents(inputWindow)
      );

      return interaction.showModal(modal);
    }
  },
};
