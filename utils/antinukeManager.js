const {
  AuditLogEvent,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  UserSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../config/database.js');

// Sliding window tracker: `${guildId}:${userId}:${actionType}` -> number[]
const actionTracker = new Map();
// Anti-double-trigger neutralization lock: `${guildId}:${userId}` -> expiry timestamp
const neutralizingLock = new Map();

// Pembersihan berkala agar bebas memory leak
setInterval(() => {
  const now = Date.now();
  for (const [key, list] of actionTracker.entries()) {
    if (!list.length || now - list[list.length - 1] > 120_000) {
      actionTracker.delete(key);
    }
  }
  for (const [key, exp] of neutralizingLock.entries()) {
    if (now > exp) neutralizingLock.delete(key);
  }
}, 5 * 60 * 1000).unref();

const DANGEROUS_PERMISSIONS = [
  PermissionFlagsBits.Administrator,
  PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageChannels,
  PermissionFlagsBits.BanMembers,
  PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.ModerateMembers,
  PermissionFlagsBits.ManageMessages,
  PermissionFlagsBits.MentionEveryone,
  PermissionFlagsBits.ManageWebhooks,
];

const CRITICAL_ESCALATION_PERMS = [
  PermissionFlagsBits.Administrator,
  PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.BanMembers,
];

const PUNISHMENT_META = {
  quarantine: { label: 'Karantina (Copot Role + Timeout 24j)', short: 'Karantina', next: 'kick' },
  kick: { label: 'Copot Role + Kick', short: 'Kick', next: 'ban' },
  ban: { label: 'Copot Role + Ban Permanen', short: 'Ban', next: 'quarantine' },
};

function getPunishmentMeta(key) {
  return PUNISHMENT_META[key] || PUNISHMENT_META.quarantine;
}

function recordAction(guildId, userId, actionType, windowSec = 15) {
  const key = `${guildId}:${userId}:${actionType}`;
  const now = Date.now();
  const windowMs = Math.max(5, windowSec) * 1000;

  const recent = (actionTracker.get(key) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  actionTracker.set(key, recent);
  return recent.length;
}

async function fetchRecentAuditExecutor(guild, auditType, maxAgeMs = 8000, targetId = null) {
  try {
    const auditLogs = await guild.fetchAuditLogs({ limit: 4, type: auditType });
    const now = Date.now();
    const entry = auditLogs.entries.find((e) => {
      if (!e || !e.executor) return false;
      if (now - e.createdTimestamp > maxAgeMs) return false;
      if (targetId && e.target?.id && e.target.id !== targetId) return false;
      return true;
    });
    return entry?.executor || null;
  } catch (_) {
    return null;
  }
}

/**
 * Cek kekebalan Anti-Nuke: Owner, Bot, User Whitelist, atau Role Whitelist
 */
async function isImmune(guild, userId, serverConfig) {
  if (!userId) return true;
  if (guild.ownerId === userId) return true;
  if (guild.client?.user?.id === userId) return true;

  const userWhitelist = Array.isArray(serverConfig.antiNukeWhitelist) ? serverConfig.antiNukeWhitelist : [];
  if (userWhitelist.includes(userId)) return true;

  const roleWhitelist = Array.isArray(serverConfig.antiNukeWhitelistRoles) ? serverConfig.antiNukeWhitelistRoles : [];
  if (roleWhitelist.length > 0) {
    const member =
      guild.members.cache.get(userId) ||
      (await guild.members.fetch(userId).catch(() => null));
    if (member?.roles?.cache?.some((r) => roleWhitelist.includes(r.id))) {
      return true;
    }
  }

  return false;
}

function recordAntiNukeIncident(guildId, incident) {
  const cfg = getServerConfig(guildId);
  const stats = cfg.antiNukeStats || { blockedCount: 0, recent: [] };
  const recent = Array.isArray(stats.recent) ? [...stats.recent] : [];
  recent.unshift({
    executorId: incident.executorId,
    executorTag: incident.executorTag,
    action: incident.action,
    punishment: incident.punishment,
    strippedCount: incident.strippedCount || 0,
    panicTriggered: Boolean(incident.panicTriggered),
    at: Date.now(),
  });
  updateServerConfig(guildId, {
    antiNukeStats: {
      blockedCount: (stats.blockedCount || 0) + 1,
      recent: recent.slice(0, 15),
    },
  });
}

/**
 * Mesin Netralisasi Ancaman Anti-Nuke (dengan anti-double-trigger lock 30 detik)
 */
async function neutralizeAttacker(guild, executor, actionType, count, limit, serverConfig) {
  const lockKey = `${guild.id}:${executor.id}`;
  if (neutralizingLock.has(lockKey) && Date.now() < neutralizingLock.get(lockKey)) {
    return;
  }
  neutralizingLock.set(lockKey, Date.now() + 30_000);

  console.warn(
    `[ANTI-NUKE TRIGGERED] Guild ${guild.name} | Executor ${executor.tag} (${executor.id}) | Action: ${actionType} (${count}/${limit})`
  );

  const member =
    guild.members.cache.get(executor.id) ||
    (await guild.members.fetch(executor.id).catch(() => null));

  const strippedRoleNames = [];
  const punishment = serverConfig.antiNukePunishment || 'quarantine';

  if (member && member.manageable) {
    const botHighest = guild.members.me?.roles?.highest?.position ?? 0;
    const dangerousRoles = member.roles.cache.filter((role) => {
      if (role.id === guild.id) return false;
      if (role.position >= botHighest) return false;
      return DANGEROUS_PERMISSIONS.some((perm) => role.permissions.has(perm));
    });

    if (dangerousRoles.size > 0) {
      try {
        await member.roles.remove(dangerousRoles, '[ANTI-NUKE] Karantina otomatis aktivitas destruktif');
        dangerousRoles.forEach((r) => strippedRoleNames.push(r.name));
      } catch (err) {
        console.error('[ANTI-NUKE ROLE STRIP ERROR]', err.message);
      }
    }

    try {
      if (punishment === 'ban' && member.bannable) {
        await guild.members.ban(executor.id, {
          deleteMessageSeconds: 86400,
          reason: `[ANTI-NUKE] ${actionType} (${count}/${limit})`,
        });
      } else if (punishment === 'kick' && member.kickable) {
        await member.kick(`[ANTI-NUKE] ${actionType} (${count}/${limit})`);
      } else if (member.moderatable) {
        await member.timeout(24 * 60 * 60 * 1000, `[ANTI-NUKE] Karantina 24 jam: ${actionType} (${count}/${limit})`);
      }
    } catch (err) {
      console.error('[ANTI-NUKE PUNISH ERROR]', err.message);
    }
  }

  let panicTriggered = false;
  if (serverConfig.antiNukeAutoPanic !== false && !serverConfig.antiNukePanicActive) {
    try {
      await triggerEmergencyPanicLockdown(guild, executor, `Auto-Trigger Anti-Nuke: ${actionType}`);
      panicTriggered = true;
    } catch (err) {
      console.error('[AUTO PANIC ERROR]', err.message);
    }
  }

  recordAntiNukeIncident(guild.id, {
    executorId: executor.id,
    executorTag: executor.tag || executor.username,
    action: `${actionType} (${count}/${limit})`,
    punishment,
    strippedCount: strippedRoleNames.length,
    panicTriggered,
  });

  if (serverConfig.antiNukeDmOwner !== false) {
    sendEmergencyOwnerAlert(guild, executor, actionType, count, limit, strippedRoleNames, panicTriggered, punishment);
  }

  sendSecurityChannelAlert(guild, executor, actionType, count, limit, strippedRoleNames, panicTriggered, serverConfig);
}

async function sendEmergencyOwnerAlert(guild, executor, actionType, count, limit, strippedRoles, panicTriggered, punishment) {
  try {
    const owner = await guild.fetchOwner().catch(() => null);
    if (!owner) return;

    const alertEmbed = new EmbedBuilder()
      .setColor('#DC2626')
      .setAuthor({ name: `${guild.name} • Peringatan Anti-Nuke`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
      .setTitle('Ancaman Destruktif Terdeteksi & Dinetralisir')
      .setDescription(
        `Sistem Anti-Nuke mendeteksi aktivitas mencurigakan berskala tinggi di **${guild.name}** dan langsung menindak pelakunya.`
      )
      .addFields(
        { name: 'Pelaku', value: `<@${executor.id}> (\`${executor.tag}\`)\nID: \`${executor.id}\``, inline: true },
        { name: 'Aktivitas', value: `**${actionType}**\n\`${count}x / batas ${limit}x\``, inline: true },
        { name: 'Tindakan', value: `\`${getPunishmentMeta(punishment).short}\`\n<t:${Math.floor(Date.now() / 1000)}:R>`, inline: true },
        {
          name: 'Role Berbahaya Dicabut',
          value: strippedRoles.length > 0 ? strippedRoles.map((r) => `\`${r}\``).join(', ') : '*Tidak ada role di bawah posisi bot yang dicabut*',
          inline: false,
        },
        {
          name: 'Status Panic Lockdown',
          value: panicTriggered
            ? '**Aktif** — Saluran publik dikunci sementara. Buka kembali melalui `/setup modul:security` saat situasi aman.'
            : 'Tidak dipicu otomatis.',
          inline: false,
        }
      )
      .setFooter({ text: 'Periksa akun staf terkait untuk memastikan tidak terjadi peretasan.' })
      .setTimestamp();

    await owner.send({ embeds: [alertEmbed] }).catch(() => {});
  } catch (_) {}
}

async function sendSecurityChannelAlert(guild, executor, actionType, count, limit, strippedRoles, panicTriggered, serverConfig) {
  try {
    const logChanId = serverConfig.logSecurityChannel || serverConfig.logModChannel || serverConfig.logChannel;
    if (!logChanId) return;
    const logChan = guild.channels.cache.get(logChanId);
    if (!logChan) return;

    const embed = new EmbedBuilder()
      .setColor('#EF4444')
      .setTitle('Anti-Nuke — Ancaman Dinetralisir')
      .setDescription('Anomali aktivitas destruktif melampaui ambang batas dan langsung ditindak otomatis.')
      .addFields(
        { name: 'Pelaku', value: `<@${executor.id}> (\`${executor.tag}\`)`, inline: true },
        { name: 'Aktivitas', value: `${actionType} (\`${count}/${limit}\`)`, inline: true },
        { name: 'Hukuman', value: `\`${getPunishmentMeta(serverConfig.antiNukePunishment).short}\``, inline: true },
        {
          name: 'Role Dicabut',
          value: strippedRoles.length > 0 ? strippedRoles.map((r) => `\`${r}\``).join(', ') : '`Tidak ada`',
          inline: true,
        },
        {
          name: 'Panic Lockdown',
          value: panicTriggered ? '`Aktif`' : '`Normal`',
          inline: true,
        }
      )
      .setTimestamp();

    await logChan.send({ embeds: [embed] }).catch(() => {});
  } catch (_) {}
}

/**
 * Emergency Panic Lockdown berbasis Snapshot:
 * Hanya mencatat & mengunci saluran yang sebelumnya TERBUKA, agar saluran read-only (#rules, #info)
 * tidak ikut terbuka secara tidak sengaja saat Panic Mode dimatikan.
 */
async function triggerEmergencyPanicLockdown(guild, initiator, reason) {
  const everyoneRole = guild.roles.everyone;
  const lockedSnapshot = [];

  const channels = guild.channels.cache.filter(
    (c) =>
      c.type === ChannelType.GuildText ||
      c.type === ChannelType.GuildVoice ||
      c.type === ChannelType.GuildAnnouncement
  );

  for (const [, channel] of channels) {
    try {
      const existing = channel.permissionOverwrites.cache.get(everyoneRole.id);
      if (channel.type === ChannelType.GuildVoice) {
        if (existing?.deny.has(PermissionFlagsBits.Connect)) continue;
        await channel.permissionOverwrites.edit(
          everyoneRole,
          { Connect: false, Speak: false },
          { reason: `[PANIC LOCKDOWN] ${reason}` }
        );
        lockedSnapshot.push({ id: channel.id, kind: 'voice' });
      } else {
        if (existing?.deny.has(PermissionFlagsBits.SendMessages)) continue;
        await channel.permissionOverwrites.edit(
          everyoneRole,
          {
            SendMessages: false,
            SendMessagesInThreads: false,
            CreatePublicThreads: false,
            CreatePrivateThreads: false,
            AddReactions: false,
          },
          { reason: `[PANIC LOCKDOWN] ${reason}` }
        );
        lockedSnapshot.push({ id: channel.id, kind: 'text' });
      }
    } catch (_) {}
  }

  updateServerConfig(guild.id, {
    antiNukePanicActive: true,
    antiNukePanicSnapshot: lockedSnapshot,
  });

  return { lockedCount: lockedSnapshot.length };
}

/**
 * Menonaktifkan Emergency Panic Lockdown hanya pada saluran yang tercatat di Snapshot
 */
async function disableEmergencyPanicLockdown(guild, executor) {
  const everyoneRole = guild.roles.everyone;
  const cfg = getServerConfig(guild.id);
  const snapshot = Array.isArray(cfg.antiNukePanicSnapshot) ? cfg.antiNukePanicSnapshot : [];
  let restoredCount = 0;

  if (snapshot.length > 0) {
    for (const item of snapshot) {
      const channel = guild.channels.cache.get(item.id);
      if (!channel) continue;
      try {
        if (item.kind === 'voice') {
          await channel.permissionOverwrites.edit(
            everyoneRole,
            { Connect: null, Speak: null },
            { reason: `[PANIC UNLOCK] Dipulihkan oleh ${executor?.tag || 'Admin'}` }
          );
        } else {
          await channel.permissionOverwrites.edit(
            everyoneRole,
            {
              SendMessages: null,
              SendMessagesInThreads: null,
              CreatePublicThreads: null,
              CreatePrivateThreads: null,
              AddReactions: null,
            },
            { reason: `[PANIC UNLOCK] Dipulihkan oleh ${executor?.tag || 'Admin'}` }
          );
        }
        restoredCount++;
      } catch (_) {}
    }
  } else {
    // Fallback jika Panic diaktifkan dari versi lama tanpa snapshot
    const channels = guild.channels.cache.filter(
      (c) =>
        c.type === ChannelType.GuildText ||
        c.type === ChannelType.GuildVoice ||
        c.type === ChannelType.GuildAnnouncement
    );
    for (const [, channel] of channels) {
      try {
        if (channel.type === ChannelType.GuildVoice) {
          await channel.permissionOverwrites.edit(everyoneRole, { Connect: null, Speak: null });
        } else {
          await channel.permissionOverwrites.edit(everyoneRole, {
            SendMessages: null,
            SendMessagesInThreads: null,
            CreatePublicThreads: null,
            CreatePrivateThreads: null,
            AddReactions: null,
          });
        }
        restoredCount++;
      } catch (_) {}
    }
  }

  updateServerConfig(guild.id, {
    antiNukePanicActive: false,
    antiNukePanicSnapshot: [],
  });

  return { restoredCount };
}

/**
 * Dashboard Anti-Nuke 2.0 Minimalis (4 Row agar muat dengan navigasi /setup)
 */
function buildAntiNukeDashboard(guildId, guild, notice = null) {
  const cfg = getServerConfig(guildId);
  const limits = cfg.antiNukeLimits || {};
  const isEnabled = cfg.antiNukeEnabled !== false;
  const isPanicActive = Boolean(cfg.antiNukePanicActive);
  const punishmentMeta = getPunishmentMeta(cfg.antiNukePunishment);
  const userWL = Array.isArray(cfg.antiNukeWhitelist) ? cfg.antiNukeWhitelist : [];
  const roleWL = Array.isArray(cfg.antiNukeWhitelistRoles) ? cfg.antiNukeWhitelistRoles : [];
  const stats = cfg.antiNukeStats || { blockedCount: 0, recent: [] };

  const lastIncident = stats.recent?.[0];
  const lastIncidentText = lastIncident
    ? `**${lastIncident.executorTag}** — ${lastIncident.action} (<t:${Math.floor(lastIncident.at / 1000)}:R>)`
    : '`Belum ada insiden`';

  const embed = new EmbedBuilder()
    .setColor(isPanicActive ? '#DC2626' : isEnabled ? '#2B2D31' : '#64748B')
    .setAuthor({
      name: `${guild.name} • Anti-Nuke Shield`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(isPanicActive ? 'Anti-Nuke Shield — PANIC LOCKDOWN AKTIF' : 'Anti-Nuke & Emergency Panic Shield')
    .setDescription(
      (notice ? `> ${notice}\n\n` : '') +
      'Proteksi real-time terhadap serangan *rogue admin*, akun staf yang diretas, bot ilegal, spam webhook, dan eskalasi izin berbahaya.'
    )
    .addFields(
      {
        name: 'Status & Respon',
        value:
          `**Proteksi:** \`${isEnabled ? 'Aktif' : 'Nonaktif'}\`\n` +
          `**Panic Mode:** \`${isPanicActive ? `AKTIF (${cfg.antiNukePanicSnapshot?.length || 0} saluran)` : 'Normal'}\`\n` +
          `**Sanksi:** \`${punishmentMeta.short}\` (otomatis copot role berbahaya)`,
        inline: true,
      },
      {
        name: 'Modul Perlindungan',
        value:
          `**Blokir Bot Ilegal:** \`${cfg.antiNukeBlockBots !== false ? 'ON' : 'OFF'}\`\n` +
          `**Anti-Webhook:** \`${cfg.antiNukeAntiWebhook !== false ? 'ON' : 'OFF'}\`\n` +
          `**Anti-Eskalasi Role:** \`${cfg.antiNukeAntiRoleEscalate !== false ? 'ON' : 'OFF'}\`\n` +
          `**Auto-Panic:** \`${cfg.antiNukeAutoPanic !== false ? 'ON' : 'OFF'}\`  •  **DM Owner:** \`${cfg.antiNukeDmOwner !== false ? 'ON' : 'OFF'}\``,
        inline: true,
      },
      {
        name: `Ambang Batas (Jendela ${limits.windowSec || 15} detik)`,
        value:
          `Hapus Saluran: \`${limits.channelDelete || 3}x\`  •  Hapus Role: \`${limits.roleDelete || 3}x\`  •  Mass Ban: \`${limits.banAdd || 3}x\`\n` +
          `Mass Kick: \`${limits.kickMember || 3}x\`  •  Buat Saluran/Role: \`${limits.channelCreate || 4}x\`  •  Webhook: \`${limits.webhookCreate || 2}x\``,
        inline: false,
      },
      {
        name: 'Whitelist Kebal (Selain Owner & Bot)',
        value:
          `**Akun:** ${userWL.length > 0 ? userWL.map((id) => `<@${id}>`).join(', ') : '`Tidak ada`'}\n` +
          `**Role:** ${roleWL.length > 0 ? roleWL.map((id) => `<@&${id}>`).join(', ') : '`Tidak ada`'}`,
        inline: true,
      },
      {
        name: 'Telemetri',
        value:
          `**Total Diblokir:** \`${stats.blockedCount || 0} insiden\`\n` +
          `**Terakhir:** ${lastIncidentText}`,
        inline: true,
      }
    )
    .setFooter({ text: 'Pastikan role Silhouette Bot berada di posisi tertinggi agar dapat mencopot role berbahaya.' });

  const rowUserWL = new ActionRowBuilder().addComponents(
    new UserSelectMenuBuilder()
      .setCustomId('antinuke_select_whitelist_users')
      .setPlaceholder('Pilih akun tepercaya (Whitelist Anti-Nuke, 0–10)...')
      .setMinValues(0)
      .setMaxValues(10)
  );

  const rowRoleWL = new ActionRowBuilder().addComponents(
    new RoleSelectMenuBuilder()
      .setCustomId('antinuke_select_whitelist_roles')
      .setPlaceholder('Pilih role tepercaya (Whitelist Anti-Nuke, 0–5)...')
      .setMinValues(0)
      .setMaxValues(5)
  );

  const rowControls1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('antinuke_toggle_status')
      .setLabel(isEnabled ? 'Matikan' : 'Aktifkan')
      .setStyle(isEnabled ? ButtonStyle.Danger : ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('antinuke_cycle_punishment')
      .setLabel(`Sanksi: ${punishmentMeta.short}`)
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('antinuke_toggle_autopanic')
      .setLabel(`Auto-Panic: ${cfg.antiNukeAutoPanic !== false ? 'ON' : 'OFF'}`)
      .setStyle(cfg.antiNukeAutoPanic !== false ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('antinuke_toggle_bots')
      .setLabel(`Anti-Bot: ${cfg.antiNukeBlockBots !== false ? 'ON' : 'OFF'}`)
      .setStyle(cfg.antiNukeBlockBots !== false ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('antinuke_toggle_webhook')
      .setLabel(`Webhook: ${cfg.antiNukeAntiWebhook !== false ? 'ON' : 'OFF'}`)
      .setStyle(cfg.antiNukeAntiWebhook !== false ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  const rowControls2 = new ActionRowBuilder().addComponents(
    isPanicActive
      ? new ButtonBuilder()
          .setCustomId('antinuke_panic_disable')
          .setLabel('Matikan Panic Mode')
          .setStyle(ButtonStyle.Success)
      : new ButtonBuilder()
          .setCustomId('antinuke_panic_trigger')
          .setLabel('Panic Lockdown')
          .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('antinuke_config_threshold')
      .setLabel('Atur Ambang Batas')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('antinuke_toggle_dm')
      .setLabel(`DM Owner: ${cfg.antiNukeDmOwner !== false ? 'ON' : 'OFF'}`)
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('antinuke_history')
      .setLabel('Riwayat')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('sec_btn_back_to_sec')
      .setLabel('Kembali')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embed, components: [rowUserWL, rowRoleWL, rowControls1, rowControls2] };
}

// === HANDLER EVENT DISCORD REAL-TIME ===

async function handleChannelDelete(channel) {
  const guild = channel.guild;
  if (!guild) return;
  const cfg = getServerConfig(guild.id);
  if (cfg.antiNukeEnabled === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.ChannelDelete, 8000, channel.id);
  if (!executor || (await isImmune(guild, executor.id, cfg))) return;

  const limit = cfg.antiNukeLimits?.channelDelete || 3;
  const count = recordAction(guild.id, executor.id, 'channel_delete', cfg.antiNukeLimits?.windowSec || 15);
  if (count >= limit) {
    await neutralizeAttacker(guild, executor, 'Hapus Saluran Massal', count, limit, cfg);
  }
}

async function handleChannelCreate(channel) {
  const guild = channel.guild;
  if (!guild) return;
  const cfg = getServerConfig(guild.id);
  if (cfg.antiNukeEnabled === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.ChannelCreate, 8000, channel.id);
  if (!executor || (await isImmune(guild, executor.id, cfg))) return;

  const limit = cfg.antiNukeLimits?.channelCreate || 4;
  const count = recordAction(guild.id, executor.id, 'channel_create', cfg.antiNukeLimits?.windowSec || 15);
  if (count >= limit) {
    await neutralizeAttacker(guild, executor, 'Spam Buat Saluran', count, limit, cfg);
  }
}

async function handleRoleDelete(role) {
  const guild = role.guild;
  if (!guild) return;
  const cfg = getServerConfig(guild.id);
  if (cfg.antiNukeEnabled === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.RoleDelete, 8000, role.id);
  if (!executor || (await isImmune(guild, executor.id, cfg))) return;

  const limit = cfg.antiNukeLimits?.roleDelete || 3;
  const count = recordAction(guild.id, executor.id, 'role_delete', cfg.antiNukeLimits?.windowSec || 15);
  if (count >= limit) {
    await neutralizeAttacker(guild, executor, 'Hapus Role Massal', count, limit, cfg);
  }
}

async function handleRoleCreate(role) {
  const guild = role.guild;
  if (!guild) return;
  const cfg = getServerConfig(guild.id);
  if (cfg.antiNukeEnabled === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.RoleCreate, 8000, role.id);
  if (!executor || (await isImmune(guild, executor.id, cfg))) return;

  const limit = cfg.antiNukeLimits?.roleCreate || 4;
  const count = recordAction(guild.id, executor.id, 'role_create', cfg.antiNukeLimits?.windowSec || 15);
  if (count >= limit) {
    await neutralizeAttacker(guild, executor, 'Spam Buat Role', count, limit, cfg);
  }
}

async function handleRoleUpdate(oldRole, newRole) {
  const guild = newRole?.guild;
  if (!guild) return;
  const cfg = getServerConfig(guild.id);
  if (cfg.antiNukeEnabled === false || cfg.antiNukeAntiRoleEscalate === false) return;

  const newlyGranted = CRITICAL_ESCALATION_PERMS.filter(
    (perm) => !oldRole.permissions.has(perm) && newRole.permissions.has(perm)
  );
  if (newlyGranted.length === 0) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.RoleUpdate, 8000, newRole.id);
  if (!executor || (await isImmune(guild, executor.id, cfg))) return;

  // Kembalikan izin role ke semula jika posisi bot memungkinkan
  if (newRole.editable) {
    await newRole.setPermissions(oldRole.permissions, '[ANTI-NUKE] Membatalkan eskalasi izin berbahaya').catch(() => {});
  }

  await neutralizeAttacker(guild, executor, `Eskalasi Izin Role (${newRole.name})`, 1, 1, cfg);
}

async function handleBanAdd(guild, ban) {
  if (!guild) return;
  const cfg = getServerConfig(guild.id);
  if (cfg.antiNukeEnabled === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.MemberBanAdd, 8000, ban?.user?.id || null);
  if (!executor || (await isImmune(guild, executor.id, cfg))) return;

  const limit = cfg.antiNukeLimits?.banAdd || 3;
  const count = recordAction(guild.id, executor.id, 'ban_add', cfg.antiNukeLimits?.windowSec || 15);
  if (count >= limit) {
    await neutralizeAttacker(guild, executor, 'Ban Massal Member', count, limit, cfg);
  }
}

async function handleMemberKick(member) {
  const guild = member.guild;
  if (!guild) return;
  const cfg = getServerConfig(guild.id);
  if (cfg.antiNukeEnabled === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.MemberKick, 8000, member.id);
  if (!executor || (await isImmune(guild, executor.id, cfg))) return;

  const limit = cfg.antiNukeLimits?.kickMember || 3;
  const count = recordAction(guild.id, executor.id, 'member_kick', cfg.antiNukeLimits?.windowSec || 15);
  if (count >= limit) {
    await neutralizeAttacker(guild, executor, 'Kick Massal Member', count, limit, cfg);
  }
}

/**
 * Blokir penambahan bot tidak sah oleh user non-whitelist
 */
async function handleBotAdd(member) {
  if (!member?.user?.bot || !member.guild) return false;
  const guild = member.guild;
  const cfg = getServerConfig(guild.id);
  if (cfg.antiNukeEnabled === false || cfg.antiNukeBlockBots === false) return false;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.BotAdd, 10_000, member.id);
  if (!executor || (await isImmune(guild, executor.id, cfg))) return false;

  // Keluarkan bot tidak sah terlebih dahulu
  if (member.kickable) {
    await member.kick(`[ANTI-NUKE] Bot tidak sah ditambahkan oleh ${executor.tag}`).catch(() => {});
  }

  await neutralizeAttacker(guild, executor, `Menambahkan Bot Ilegal (${member.user.tag})`, 1, 1, cfg);
  return true;
}

/**
 * Deteksi pembuatan webhook massal / tidak sah + hapus webhook pelaku
 */
async function handleWebhookUpdate(channel) {
  const guild = channel?.guild;
  if (!guild) return;
  const cfg = getServerConfig(guild.id);
  if (cfg.antiNukeEnabled === false || cfg.antiNukeAntiWebhook === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.WebhookCreate, 8000);
  if (!executor || (await isImmune(guild, executor.id, cfg))) return;

  const limit = cfg.antiNukeLimits?.webhookCreate || 2;
  const count = recordAction(guild.id, executor.id, 'webhook_create', cfg.antiNukeLimits?.windowSec || 15);

  if (count >= limit) {
    // Hapus seluruh webhook yang dibuat oleh pelaku di saluran tersebut
    try {
      const hooks = await channel.fetchWebhooks().catch(() => null);
      if (hooks) {
        for (const [, hook] of hooks) {
          if (hook.owner?.id === executor.id) {
            await hook.delete('[ANTI-NUKE] Menghapus webhook mencurigakan').catch(() => {});
          }
        }
      }
    } catch (_) {}

    await neutralizeAttacker(guild, executor, 'Pembuatan Webhook Ilegal', count, limit, cfg);
  }
}

module.exports = {
  PUNISHMENT_META,
  getPunishmentMeta,
  isImmune,
  recordAction,
  neutralizeAttacker,
  triggerEmergencyPanicLockdown,
  disableEmergencyPanicLockdown,
  buildAntiNukeDashboard,
  handleChannelDelete,
  handleChannelCreate,
  handleRoleDelete,
  handleRoleCreate,
  handleRoleUpdate,
  handleBanAdd,
  handleMemberKick,
  handleBotAdd,
  handleWebhookUpdate,
};
