const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  UserSelectMenuBuilder,
  PermissionFlagsBits,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const moderationCaseManager = require('./moderationCaseManager.js');

/**
 * Membangun Pusat Kendali Moderasi Interaktif (1 Menu untuk Semua Aksi Mod)
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').TextBasedChannel} channel
 * @param {import('discord.js').GuildMember|null} targetMember
 */
async function buildModPanel(guild, channel, targetMember = null) {
  const everyoneRole = guild.roles.everyone;
  const chanOverwrite = channel?.permissionOverwrites?.cache?.get(everyoneRole.id);
  const isLocked = chanOverwrite ? chanOverwrite.deny.has(PermissionFlagsBits.SendMessages) : false;
  const slowmodeSec = channel?.rateLimitPerUser || 0;
  const cfg = getServerConfig(guild.id);

  let targetSummary = '_Belum ada target dipilih — pilih member lewat dropdown di bawah untuk Warn, Timeout, Kick, Ban, atau cek Riwayat._';
  let isTargetTimedOut = false;

  if (targetMember) {
    isTargetTimedOut = Boolean(targetMember.isCommunicationDisabled?.());
    let caseCount = 0;
    try {
      const hist = await moderationCaseManager.getUserCases(guild.id, targetMember.id, 10);
      caseCount = Array.isArray(hist) ? hist.length : 0;
    } catch (_) {}

    const timeoutStr = isTargetTimedOut
      ? `🔴 Sedang Timeout (berakhir <t:${Math.floor(targetMember.communicationDisabledUntilTimestamp / 1000)}:R>)`
      : '🟢 Normal';

    targetSummary =
      `• **Member:** ${targetMember.user} (\`${targetMember.user.tag}\`)\n` +
      `• **ID:** \`${targetMember.id}\` • **Role Tertinggi:** ${targetMember.roles?.highest || '-'}\n` +
      `• **Status:** ${timeoutStr} • **Riwayat Kasus:** \`${caseCount} kasus\``;
  }

  const embed = new EmbedBuilder()
    .setColor(isLocked ? '#EF4444' : '#5865F2')
    .setTitle(`🛡️ Pusat Kendali Moderasi • ${guild.name}`)
    .setDescription(
      'Seluruh aksi moderasi kini tersedia dalam **1 menu interaktif** tanpa perlu menghafal banyak slash command.\n' +
      'Pilih target member di dropdown untuk aksi member, atau gunakan tombol baris bawah untuk kontrol channel.'
    )
    .addFields(
      { name: '🎯 Target Member Terpilih', value: targetSummary, inline: false },
      { name: '📍 Saluran Saat Ini', value: `${channel}`, inline: true },
      { name: '🔒 Status Saluran', value: isLocked ? '🔴 **Terkunci**' : '🟢 **Terbuka**', inline: true },
      { name: '🐢 Slowmode', value: slowmodeSec > 0 ? `\`${slowmodeSec} detik\`` : '`Nonaktif`', inline: true },
      {
        name: '📋 Log Moderasi',
        value: cfg.logModChannel || cfg.logChannel ? `<#${cfg.logModChannel || cfg.logChannel}>` : '`Belum diatur (/setup modul:logs)`',
        inline: false,
      }
    )
    .setThumbnail(targetMember?.user?.displayAvatarURL?.({ dynamic: true }) || guild.iconURL({ dynamic: true }) || null)
    .setFooter({ text: 'Silhouette Bot • Moderation Control Center (Khusus Staf)' })
    .setTimestamp();

  const targetId = targetMember ? targetMember.id : 'none';
  const hasTarget = Boolean(targetMember);

  // Row 1: Pilih Target Member
  const rowUser = new ActionRowBuilder().addComponents(
    new UserSelectMenuBuilder()
      .setCustomId('mod_panel_user')
      .setPlaceholder(hasTarget ? `🎯 Target: ${targetMember.displayName} (klik untuk ganti)...` : '🎯 Pilih target member yang ingin ditindak...')
      .setMaxValues(1)
  );

  // Row 2: Aksi Terhadap Target Member
  const rowMemberActions = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`mod_act_warn|${targetId}`)
      .setLabel('Warn')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('⚠️')
      .setDisabled(!hasTarget),
    new ButtonBuilder()
      .setCustomId(`mod_act_timeout|${targetId}`)
      .setLabel(isTargetTimedOut ? 'Cabut Timeout' : 'Timeout')
      .setStyle(isTargetTimedOut ? ButtonStyle.Success : ButtonStyle.Primary)
      .setEmoji(isTargetTimedOut ? '🔊' : '⏳')
      .setDisabled(!hasTarget),
    new ButtonBuilder()
      .setCustomId(`mod_act_kick|${targetId}`)
      .setLabel('Kick')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('👢')
      .setDisabled(!hasTarget),
    new ButtonBuilder()
      .setCustomId(`mod_act_ban|${targetId}`)
      .setLabel('Ban')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🔨')
      .setDisabled(!hasTarget),
    new ButtonBuilder()
      .setCustomId(`mod_act_history|${targetId}`)
      .setLabel('Riwayat')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('📋')
      .setDisabled(!hasTarget)
  );

  // Row 3: Kontrol Saluran & Moderasi Umum
  const rowChannelActions = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('mod_act_clear')
      .setLabel('Bersihkan Chat')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🧹'),
    new ButtonBuilder()
      .setCustomId('mod_act_slowmode')
      .setLabel('Slowmode')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🐢'),
    new ButtonBuilder()
      .setCustomId(`mod_act_lock|${targetId}`)
      .setLabel(isLocked ? 'Buka Channel' : 'Kunci Channel')
      .setStyle(isLocked ? ButtonStyle.Success : ButtonStyle.Danger)
      .setEmoji(isLocked ? '🔓' : '🔒'),
    new ButtonBuilder()
      .setCustomId('mod_act_unban')
      .setLabel('Unban ID')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔓'),
    new ButtonBuilder()
      .setCustomId(`mod_act_refresh|${targetId}`)
      .setLabel('Segarkan')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄')
  );

  const rowClose = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('panel_btn_close')
      .setLabel('Tutup Panel')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('✖️')
  );

  return {
    embed,
    components: [rowUser, rowMemberActions, rowChannelActions, rowClose],
  };
}

module.exports = {
  buildModPanel,
};
