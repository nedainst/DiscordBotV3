const {
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');
const {
  buildAntiNukeDashboard,
  getPunishmentMeta,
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
    'antinuke_cycle_punishment',
    'antinuke_toggle_autopanic',
    'antinuke_toggle_bots',
    'antinuke_toggle_webhook',
    'antinuke_toggle_dm',
    'antinuke_history',
    'antinuke_refresh',
  ],

  async execute(interaction) {
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);

    if (!isOwner && !isAdmin) {
      return interaction.reply({
        embeds: [BotEmbed.error('Akses Ditolak', 'Hanya Administrator atau Server Owner yang dapat mengelola sistem Anti-Nuke.')],
        flags: MessageFlags.Ephemeral,
      });
    }

    const action = interaction.customId;
    const cfg = getServerConfig(interaction.guildId);

    if (action === 'antinuke_panic_trigger') {
      await interaction.deferUpdate();
      const res = await triggerEmergencyPanicLockdown(
        interaction.guild,
        interaction.user,
        `Pemicu Panic Lockdown oleh ${interaction.user.tag}`
      );
      const dash = buildAntiNukeDashboard(
        interaction.guildId,
        interaction.guild,
        `Panic Lockdown diaktifkan — ${res.lockedCount} saluran publik berhasil dikunci sementara.`
      );
      return interaction.editReply({ embeds: [dash.embed], components: dash.components });
    }

    if (action === 'antinuke_panic_disable') {
      await interaction.deferUpdate();
      const res = await disableEmergencyPanicLockdown(interaction.guild, interaction.user);
      const dash = buildAntiNukeDashboard(
        interaction.guildId,
        interaction.guild,
        `Panic Lockdown dimatikan — ${res.restoredCount} saluran dipulihkan sesuai kondisi semula.`
      );
      return interaction.editReply({ embeds: [dash.embed], components: dash.components });
    }

    if (action === 'antinuke_toggle_status') {
      const next = cfg.antiNukeEnabled === false;
      updateServerConfig(interaction.guildId, { antiNukeEnabled: next });
      const dash = buildAntiNukeDashboard(
        interaction.guildId,
        interaction.guild,
        `Proteksi Anti-Nuke diubah menjadi ${next ? 'Aktif' : 'Nonaktif'}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (action === 'antinuke_cycle_punishment') {
      const nextKey = getPunishmentMeta(cfg.antiNukePunishment).next;
      updateServerConfig(interaction.guildId, { antiNukePunishment: nextKey });
      const dash = buildAntiNukeDashboard(
        interaction.guildId,
        interaction.guild,
        `Sanksi Anti-Nuke diubah ke: ${getPunishmentMeta(nextKey).label}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (action === 'antinuke_toggle_autopanic') {
      const next = cfg.antiNukeAutoPanic === false;
      updateServerConfig(interaction.guildId, { antiNukeAutoPanic: next });
      const dash = buildAntiNukeDashboard(
        interaction.guildId,
        interaction.guild,
        `Auto-Panic Lockdown diubah menjadi ${next ? 'ON' : 'OFF'}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (action === 'antinuke_toggle_bots') {
      const next = cfg.antiNukeBlockBots === false;
      updateServerConfig(interaction.guildId, { antiNukeBlockBots: next });
      const dash = buildAntiNukeDashboard(
        interaction.guildId,
        interaction.guild,
        `Blokir Bot Ilegal diubah menjadi ${next ? 'ON' : 'OFF'}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (action === 'antinuke_toggle_webhook') {
      const next = cfg.antiNukeAntiWebhook === false;
      updateServerConfig(interaction.guildId, { antiNukeAntiWebhook: next });
      const dash = buildAntiNukeDashboard(
        interaction.guildId,
        interaction.guild,
        `Anti-Webhook diubah menjadi ${next ? 'ON' : 'OFF'}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (action === 'antinuke_toggle_dm') {
      const next = cfg.antiNukeDmOwner === false;
      updateServerConfig(interaction.guildId, { antiNukeDmOwner: next });
      const dash = buildAntiNukeDashboard(
        interaction.guildId,
        interaction.guild,
        `Notifikasi darurat DM Owner diubah menjadi ${next ? 'ON' : 'OFF'}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (action === 'antinuke_history') {
      const stats = cfg.antiNukeStats || { blockedCount: 0, recent: [] };
      const recent = Array.isArray(stats.recent) ? stats.recent : [];

      const lines =
        recent.length > 0
          ? recent.slice(0, 10).map((item, i) => {
              const pun = getPunishmentMeta(item.punishment).short;
              return (
                `**${i + 1}.** <@${item.executorId}> (\`${item.executorTag}\`) — **${item.action}**\n` +
                `> Sanksi: \`${pun}\` • Role dicabut: \`${item.strippedCount || 0}\` • <t:${Math.floor(item.at / 1000)}:R>`
              );
            })
          : ['*Belum ada insiden serangan yang terdeteksi oleh Anti-Nuke.*'];

      const embed = new EmbedBuilder()
        .setColor('#2B2D31')
        .setTitle(`Riwayat Insiden Anti-Nuke (${stats.blockedCount || 0} Total)`)
        .setDescription(lines.join('\n\n'))
        .setFooter({ text: 'Menampilkan maksimal 10 insiden terakhir.' });

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    if (action === 'antinuke_refresh') {
      const dash = buildAntiNukeDashboard(interaction.guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (action === 'antinuke_config_threshold') {
      const limits = cfg.antiNukeLimits || {};

      const modal = new ModalBuilder()
        .setCustomId('antinuke_modal_threshold')
        .setTitle('Atur Ambang Batas Anti-Nuke');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('limit_chan_del')
            .setLabel('Maks Hapus Saluran')
            .setStyle(TextInputStyle.Short)
            .setValue(String(limits.channelDelete || 3))
            .setRequired(true)
            .setMaxLength(3)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('limit_role_del')
            .setLabel('Maks Hapus Role')
            .setStyle(TextInputStyle.Short)
            .setValue(String(limits.roleDelete || 3))
            .setRequired(true)
            .setMaxLength(3)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('limit_ban')
            .setLabel('Maks Ban Member')
            .setStyle(TextInputStyle.Short)
            .setValue(String(limits.banAdd || 3))
            .setRequired(true)
            .setMaxLength(3)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('limit_kick')
            .setLabel('Maks Kick Member')
            .setStyle(TextInputStyle.Short)
            .setValue(String(limits.kickMember || 3))
            .setRequired(true)
            .setMaxLength(3)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('limit_window')
            .setLabel('Jendela Waktu Deteksi (detik)')
            .setStyle(TextInputStyle.Short)
            .setValue(String(limits.windowSec || 15))
            .setRequired(true)
            .setMaxLength(3)
        )
      );

      return interaction.showModal(modal);
    }
  },
};
