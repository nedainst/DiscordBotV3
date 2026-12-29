const {
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const {
  calculateSecurityScore,
  buildSecurityDashboard,
  buildAutoModDashboard,
  buildAntiRaidDashboard,
  buildPublicSecurityPanel,
} = require('../../utils/securityDashboard.js');
const {
  buildAntiNukeDashboard,
  triggerEmergencyPanicLockdown,
  disableEmergencyPanicLockdown,
} = require('../../utils/antinukeManager.js');

const AUTOMOD_KEYS = [
  'antiPhishing',
  'antiInvite',
  'antiSpam',
  'antiDuplicateSpam',
  'antiMassMention',
  'antiBadwords',
  'autoModStrikeEscalation',
];

module.exports = {
  customId: [
    'sec_open_antinuke',
    'sec_open_automod',
    'sec_open_antiraid',
    'sec_panic_toggle',
    'sec_preset',
    'sec_deploy_public_panel',
    'sec_public_status_check',
    'sec_am_toggle',
    'sec_ar_toggle',
    'sec_ar_cycle_action',
    'sec_ar_toggle_lockdown',
    'sec_ar_config_modal',
  ],

  async execute(interaction) {
    const [baseId, param] = interaction.customId.split('|');

    // Tombol publik untuk seluruh member: Cek Status Keamanan Server
    if (baseId === 'sec_public_status_check') {
      const cfg = getServerConfig(interaction.guildId);
      const score = calculateSecurityScore(cfg);
      const isPanic = Boolean(cfg.antiNukePanicActive);

      const embed = new EmbedBuilder()
        .setColor(isPanic ? '#DC2626' : '#2B2D31')
        .setAuthor({ name: interaction.guild.name, iconURL: interaction.guild.iconURL({ dynamic: true }) || undefined })
        .setTitle('Status Keamanan Real-Time')
        .setDescription(
          `**Kondisi:** \`${isPanic ? 'Mode Siaga Lockdown' : 'Normal & Aman'}\`\n` +
          `**Skor Proteksi:** \`${score.pct}% (${score.label})\`\n` +
          `**Anti-Nuke:** \`${cfg.antiNukeEnabled !== false ? 'Aktif' : 'Nonaktif'}\`  •  **Anti-Raid:** \`${cfg.antiRaid ? 'Aktif' : 'Nonaktif'}\`\n` +
          `**AutoMod:** \`${cfg.antiPhishing || cfg.antiSpam || cfg.antiInvite ? 'Aktif' : 'Nonaktif'}\`  •  **Spam Trap:** \`${cfg.trapChannelEnabled ? 'Aktif' : 'Nonaktif'}\``
        )
        .setFooter({ text: 'Gunakan tombol Laporkan Ancaman jika menemukan akun mencurigakan.' });

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    // Validasi izin Admin untuk seluruh kontrol konfigurasi keamanan
    const isOwner = interaction.guild?.ownerId === interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionFlagsBits.Administrator);
    if (!isOwner && !isAdmin) {
      return interaction.reply({
        content: 'Hanya Administrator atau Server Owner yang dapat mengubah pengaturan keamanan server.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const cfg = getServerConfig(interaction.guildId);

    // 1. Navigasi Sub-Panel In-Place
    if (baseId === 'sec_open_antinuke') {
      const dash = buildAntiNukeDashboard(interaction.guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'sec_open_automod') {
      const dash = buildAutoModDashboard(interaction.guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'sec_open_antiraid') {
      const dash = buildAntiRaidDashboard(interaction.guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    // 2. Toggle Panic Lockdown dari Security Hub
    if (baseId === 'sec_panic_toggle') {
      await interaction.deferUpdate();
      if (cfg.antiNukePanicActive) {
        const res = await disableEmergencyPanicLockdown(interaction.guild, interaction.user);
        const dash = buildSecurityDashboard(
          interaction.guildId,
          interaction.guild,
          `Panic Lockdown dimatikan — ${res.restoredCount} saluran dipulihkan.`
        );
        return interaction.editReply({ embeds: [dash.embed], components: dash.components });
      }
      const res = await triggerEmergencyPanicLockdown(
        interaction.guild,
        interaction.user,
        `Panic Lockdown via Panel Keamanan oleh ${interaction.user.tag}`
      );
      const dash = buildSecurityDashboard(
        interaction.guildId,
        interaction.guild,
        `Panic Lockdown diaktifkan — ${res.lockedCount} saluran publik dikunci.`
      );
      return interaction.editReply({ embeds: [dash.embed], components: dash.components });
    }

    // 3. Preset Keamanan 1-Klik (Standar / Ketat)
    if (baseId === 'sec_preset') {
      if (param === 'standard') {
        updateServerConfig(interaction.guildId, {
          antiNukeEnabled: true,
          antiNukePunishment: 'quarantine',
          antiNukeBlockBots: true,
          antiNukeAntiWebhook: true,
          antiNukeAntiRoleEscalate: true,
          antiNukeAutoPanic: true,
          antiPhishing: true,
          antiInvite: true,
          antiSpam: true,
          antiDuplicateSpam: true,
          antiMassMention: true,
          autoModStrikeEscalation: true,
          antiRaid: true,
          antiRaidAction: 'timeout',
          antiRaidMinAccountAgeDays: 3,
          antiRaidJoinThreshold: 8,
          antiRaidWindowSec: 15,
          antiRaidAutoLockdown: false,
        });
        const dash = buildSecurityDashboard(
          interaction.guildId,
          interaction.guild,
          'Preset Keamanan Standar diterapkan (Anti-Nuke Karantina + AutoMod + Anti-Raid seimbang).'
        );
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      }

      if (param === 'strict') {
        updateServerConfig(interaction.guildId, {
          antiNukeEnabled: true,
          antiNukePunishment: 'ban',
          antiNukeBlockBots: true,
          antiNukeAntiWebhook: true,
          antiNukeAntiRoleEscalate: true,
          antiNukeAutoPanic: true,
          antiNukeLimits: {
            ...(cfg.antiNukeLimits || {}),
            channelDelete: 2,
            roleDelete: 2,
            banAdd: 2,
            kickMember: 2,
            channelCreate: 3,
            roleCreate: 3,
            webhookCreate: 1,
            windowSec: 20,
          },
          antiPhishing: true,
          antiInvite: true,
          antiSpam: true,
          antiDuplicateSpam: true,
          antiMassMention: true,
          antiBadwords: true,
          autoModStrikeEscalation: true,
          antiRaid: true,
          antiRaidAction: 'kick',
          antiRaidMinAccountAgeDays: 7,
          antiRaidJoinThreshold: 5,
          antiRaidWindowSec: 15,
          antiRaidAutoLockdown: true,
        });
        const dash = buildSecurityDashboard(
          interaction.guildId,
          interaction.guild,
          'Preset Keamanan Ketat diterapkan (Anti-Nuke Ban + Ambang ketat + Anti-Raid Auto-Lockdown).'
        );
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      }
    }

    // 4. Kirim Panel Info Keamanan Publik ke Saluran Saat Ini
    if (baseId === 'sec_deploy_public_panel') {
      const targetChan = interaction.channel;
      if (!targetChan || !targetChan.isTextBased()) {
        return interaction.reply({ content: 'Saluran ini tidak mendukung pengiriman panel.', flags: MessageFlags.Ephemeral });
      }
      try {
        const panel = buildPublicSecurityPanel(interaction.guildId, interaction.guild);
        await targetChan.send({ embeds: [panel.embed], components: panel.components });
        const dash = buildSecurityDashboard(
          interaction.guildId,
          interaction.guild,
          `Panel Keamanan Publik berhasil dipasang di <#${targetChan.id}>.`
        );
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      } catch (err) {
        return interaction.reply({
          content: `Gagal mengirim Panel Publik: ${err.message}`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    // 5. AutoMod Individual Toggles
    if (baseId === 'sec_am_toggle' && AUTOMOD_KEYS.includes(param)) {
      const currentVal = param === 'autoModStrikeEscalation' ? cfg[param] !== false : Boolean(cfg[param]);
      updateServerConfig(interaction.guildId, { [param]: !currentVal });
      const dash = buildAutoModDashboard(interaction.guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    // 6. Anti-Raid Sub-Panel Controls
    if (baseId === 'sec_ar_toggle') {
      const next = !cfg.antiRaid;
      updateServerConfig(interaction.guildId, { antiRaid: next });
      const dash = buildAntiRaidDashboard(
        interaction.guildId,
        interaction.guild,
        `Anti-Raid Shield diubah menjadi ${next ? 'Aktif' : 'Nonaktif'}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'sec_ar_cycle_action') {
      const order = ['timeout', 'kick', 'alert'];
      const curIdx = order.indexOf(cfg.antiRaidAction || 'timeout');
      const nextAction = order[(curIdx + 1) % order.length];
      updateServerConfig(interaction.guildId, { antiRaidAction: nextAction });
      const dash = buildAntiRaidDashboard(
        interaction.guildId,
        interaction.guild,
        `Tindakan Anti-Raid diubah ke: ${nextAction.toUpperCase()}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'sec_ar_toggle_lockdown') {
      const next = !cfg.antiRaidAutoLockdown;
      updateServerConfig(interaction.guildId, { antiRaidAutoLockdown: next });
      const dash = buildAntiRaidDashboard(
        interaction.guildId,
        interaction.guild,
        `Auto-Lockdown saat join spike diubah menjadi ${next ? 'ON' : 'OFF'}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'sec_ar_config_modal') {
      const modal = new ModalBuilder()
        .setCustomId('sec_ar_modal_config')
        .setTitle('Atur Parameter Anti-Raid');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('ar_min_age')
            .setLabel('Usia Akun Minimal (hari, 0 = bebas)')
            .setStyle(TextInputStyle.Short)
            .setValue(String(cfg.antiRaidMinAccountAgeDays ?? 3))
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('ar_threshold')
            .setLabel('Batas Lonjakan Join (jumlah akun)')
            .setStyle(TextInputStyle.Short)
            .setValue(String(cfg.antiRaidJoinThreshold ?? 8))
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('ar_window')
            .setLabel('Jendela Waktu Lonjakan (detik)')
            .setStyle(TextInputStyle.Short)
            .setValue(String(cfg.antiRaidWindowSec ?? 15))
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('ar_min_trust')
            .setLabel('Skor Kepercayaan Minimal (0 - 100)')
            .setStyle(TextInputStyle.Short)
            .setValue(String(cfg.antiRaidMinTrustScore ?? 30))
            .setRequired(true)
        )
      );

      return interaction.showModal(modal);
    }
  },
};
