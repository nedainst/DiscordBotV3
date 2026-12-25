const {
  AuditLogEvent,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../config/database.js');
const BotEmbed = require('./embedBuilder.js');
const config = require('../config.json');

// In-Memory Tracker: key -> array of timestamps
const actionTracker = new Map();

// Set Izin Berbahaya yang Wajib Dicopot Saat Karantina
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

/**
 * Mencatat tindakan ke sliding window dan mengembalikan jumlah tindakan dalam jendela waktu
 */
function recordAction(guildId, userId, actionType, windowSec = 15) {
  const key = `${guildId}:${userId}:${actionType}`;
  const now = Date.now();
  const windowMs = windowSec * 1000;

  if (!actionTracker.has(key)) {
    actionTracker.set(key, []);
  }

  const timestamps = actionTracker.get(key);
  const recent = timestamps.filter((t) => now - t < windowMs);
  recent.push(now);
  actionTracker.set(key, recent);

  return recent.length;
}

/**
 * Mengambil eksekutor terbaru dari Audit Log Discord dengan validasi waktu ketat
 */
async function fetchRecentAuditExecutor(guild, auditType, maxAgeMs = 8000) {
  try {
    const auditLogs = await guild.fetchAuditLogs({
      limit: 1,
      type: auditType,
    });
    const entry = auditLogs.entries.first();
    if (!entry || !entry.executor) return null;

    // Pastikan log adalah aksi terkini (bukan log lama yang tersisa)
    const age = Date.now() - entry.createdTimestamp;
    if (age > maxAgeMs) return null;

    return entry.executor;
  } catch (err) {
    // Audit log mungkin dibatasi izin bot
    return null;
  }
}

/**
 * Memeriksa apakah suatu user kebal dari proteksi Anti-Nuke (Whitelist / Owner / Bot)
 */
function isImmune(guild, userId, serverConfig) {
  if (guild.ownerId === userId) return true;
  if (guild.client.user.id === userId) return true;

  const whitelist = serverConfig.antiNukeWhitelist || [];
  return whitelist.includes(userId);
}

/**
 * Mesin Netralisasi Ancaman (Karantina Role, Hukuman, DM Owner, Audit Log)
 */
async function neutralizeAttacker(guild, executor, actionType, count, limit, serverConfig) {
  console.warn(`[ANTI-NUKE TRIGGERED] Guild ${guild.name} | Executor ${executor.tag} (${executor.id}) | Action: ${actionType} (${count}/${limit})`);

  let member = null;
  try {
    member = await guild.members.fetch(executor.id).catch(() => null);
  } catch (_) {}

  const strippedRoleNames = [];

  // 1. Karantina Instan: Cabut seluruh role berbahaya dari akun pelaku
  if (member && member.manageable) {
    const botHighest = guild.members.me.roles.highest.position;
    const dangerousRolesToRemove = member.roles.cache.filter((role) => {
      if (role.id === guild.id) return false; // Abaikan @everyone
      if (role.position >= botHighest) return false; // Tidak bisa copot role di atas bot
      return DANGEROUS_PERMISSIONS.some((perm) => role.permissions.has(perm));
    });

    if (dangerousRolesToRemove.size > 0) {
      try {
        await member.roles.remove(dangerousRolesToRemove, '[ANTI-NUKE] Karantina otomatis aksi destruktif terdeteksi');
        dangerousRolesToRemove.forEach((r) => strippedRoleNames.push(r.name));
      } catch (err) {
        console.error('[ANTI-NUKE ROLE STRIP ERROR]', err);
      }
    }

    // 2. Terapkan Hukuman
    const punishment = serverConfig.antiNukePunishment || 'quarantine';
    try {
      if (punishment === 'ban' && member.bannable) {
        await guild.members.ban(executor.id, {
          deleteMessageSeconds: 86400,
          reason: `[ANTI-NUKE SHIELD] Terdeteksi nuking: ${actionType} (${count}/${limit})`,
        });
      } else if (punishment === 'kick' && member.kickable) {
        await member.kick(`[ANTI-NUKE SHIELD] Terdeteksi nuking: ${actionType} (${count}/${limit})`);
      } else if (member.moderatable) {
        // Default quarantine: Timeout 24 Jam
        await member.timeout(24 * 60 * 60 * 1000, `[ANTI-NUKE SHIELD] Karantina 24 jam: ${actionType} (${count}/${limit})`);
      }
    } catch (punishErr) {
      console.error('[ANTI-NUKE PUNISH ERROR]', punishErr);
    }
  }

  // 3. Picu Emergency Panic Lockdown jika diaktifkan
  let panicTriggered = false;
  if (serverConfig.antiNukeAutoPanic !== false && !serverConfig.antiNukePanicActive) {
    try {
      await triggerEmergencyPanicLockdown(guild, executor, `Auto-Trigger Anti-Nuke: ${actionType}`);
      panicTriggered = true;
    } catch (panicErr) {
      console.error('[AUTO PANIC ERROR]', panicErr);
    }
  }

  // 4. Kirim Pesan Darurat ke DM Server Owner
  if (serverConfig.antiNukeDmOwner !== false) {
    sendEmergencyOwnerAlert(guild, executor, actionType, count, limit, strippedRoleNames, panicTriggered);
  }

  // 5. Kirim Red Alert ke Saluran Log Keamanan
  sendSecurityChannelAlert(guild, executor, actionType, count, limit, strippedRoleNames, panicTriggered, serverConfig);
}

/**
 * Mengirimkan pesan darurat bersirene langsung ke DM Server Owner
 */
async function sendEmergencyOwnerAlert(guild, executor, actionType, count, limit, strippedRoles, panicTriggered) {
  try {
    const owner = await guild.fetchOwner().catch(() => null);
    if (!owner) return;

    const alertEmbed = new EmbedBuilder()
      .setColor('#DC2626') // Dark Crimson
      .setTitle('🚨 PERINGATAN DARURAT: SERANGAN ANTI-NUKE TERDETEKSI!')
      .setDescription(
        `Halo **${owner.user.username}**, sistem **Anti-Nuke & Emergency Panic Shield** bot baru saja mendeteksi dan menggagalkan aktivitas mencurigakan berskala besar di server Anda **${guild.name}**!\n\n` +
        `Akun pelaku telah dinetralisir dan izin berbahaya miliknya telah dicabut untuk mencegah kehancuran server.`
      )
      .addFields(
        {
          name: '👤 Pelaku Terdeteksi',
          value: `${executor} (\`${executor.tag}\`)\nID: \`${executor.id}\``,
          inline: true,
        },
        {
          name: '⚡ Jenis Aktivitas Destruktif',
          value: `**${actionType}**\nFrekuensi: **${count}x** (Batas Ambang: ${limit}x)`,
          inline: true,
        },
        {
          name: '⏱️ Waktu Kejadian',
          value: `<t:${Math.floor(Date.now() / 1000)}:T> (<t:${Math.floor(Date.now() / 1000)}:R>)`,
          inline: true,
        },
        {
          name: '🛡️ Role Berbahaya yang Dicabut',
          value: strippedRoles.length > 0 ? strippedRoles.map((r) => `• \`${r}\``).join('\n') : '_Tidak ada role yang dapat dicabut oleh bot_',
          inline: false,
        },
        {
          name: '🚨 Status Emergency Panic Lockdown',
          value: panicTriggered
            ? '🔴 **AKTIF (Server Dibekukan):** Akses kirim pesan & connect voice `@everyone` dikunci sementara.'
            : '⚪ Mode panik tidak dipicu secara otomatis.',
          inline: false,
        },
        {
          name: '🛠️ Tindakan yang Disarankan untuk Anda',
          value:
            '1. Segera periksa apakah akun moderator tersebut mengalami peretasan (*token compromised*).\n' +
            '2. Gunakan perintah `/setup-permissions` untuk memeriksa celah izin lainnya.\n' +
            '3. Jika server sedang dalam mode panik, buka channel chat dan gunakan `/antinuke panic off` saat situasi sudah aman.',
          inline: false,
        }
      )
      .setThumbnail('https://cdn-icons-png.flaticon.com/512/6711/6711656.png')
      .setFooter({ text: `${guild.name} • Silhouette Defense Network` })
      .setTimestamp();

    await owner.send({ embeds: [alertEmbed] }).catch(() => {});
  } catch (err) {
    console.error('[OWNER DM ALERT ERROR]', err);
  }
}

/**
 * Mengirimkan Red Alert ke Saluran Log Audit Server
 */
async function sendSecurityChannelAlert(guild, executor, actionType, count, limit, strippedRoles, panicTriggered, serverConfig) {
  try {
    const logChanId = serverConfig.logModChannel || serverConfig.logChannel || serverConfig.logServerChannel;
    if (!logChanId) return;

    const logChan = guild.channels.cache.get(logChanId);
    if (!logChan) return;

    const embed = new EmbedBuilder()
      .setColor('#EF4444')
      .setTitle('🚨 [ANTI-NUKE ACTIVATED] Ancaman Keamanan Server Dinetralisir')
      .setDescription(
        `Sistem pertahanan otonom bot mendeteksi anomali aksi massal yang melampaui batas wajar. Tindakan pencegahan darurat telah dieksekusi secara instan.`
      )
      .addFields(
        { name: 'Pelaku', value: `${executor} (\`${executor.tag}\`)`, inline: true },
        { name: 'ID Pelaku', value: `\`${executor.id}\``, inline: true },
        { name: 'Aktivitas', value: `**${actionType}** (${count}/${limit})`, inline: true },
        {
          name: 'Tindakan Karantina',
          value: `Role dicabut: ${strippedRoles.length > 0 ? strippedRoles.join(', ') : 'None'}\nHukuman: \`${serverConfig.antiNukePunishment || 'quarantine'}\``,
          inline: false,
        },
        {
          name: 'Status Panic Lockdown',
          value: panicTriggered ? '🔴 Server Dikunci Darurat (Emergency Lockdown)' : '⚪ Normal',
          inline: false,
        }
      )
      .setThumbnail(executor.displayAvatarURL({ dynamic: true }))
      .setFooter({ text: `${guild.name} • Audit Log Anti-Nuke` })
      .setTimestamp();

    let renderedAlert = null;
    try {
      const { messageRenderer } = require('./messages/messageRenderer.js');
      renderedAlert = await messageRenderer.render(guild.id, 'AUTOMOD_ALERT', {
        user: executor,
        username: executor.tag || executor.username,
        userId: executor.id,
        reason: `${actionType} (${count}/${limit})`,
        channel: logChan,
        guild,
      });
    } catch (_) {}

    if (renderedAlert && (renderedAlert.embeds?.length > 0 || renderedAlert.content)) {
      await logChan.send(renderedAlert).catch(() => {});
    } else {
      await logChan.send({ content: '@everyone ⚠️ **PERINGATAN DARURAT KEAMANAN SERVER**', embeds: [embed] }).catch(() => {});
    }
  } catch (err) {
    console.error('[SECURITY LOG ALERT ERROR]', err);
  }
}

/**
 * Mengaktifkan Emergency Panic Lockdown (Membekukan Server)
 */
async function triggerEmergencyPanicLockdown(guild, initiator, reason) {
  const everyoneRole = guild.roles.everyone;
  const lockedChannels = [];

  // 1. Kunci Pengiriman Pesan & Voice untuk @everyone di Seluruh Saluran Teks & Voice
  const channels = guild.channels.cache.filter((c) => 
    c.type === ChannelType.GuildText || 
    c.type === ChannelType.GuildVoice ||
    c.type === ChannelType.GuildAnnouncement
  );

  for (const [, channel] of channels) {
    try {
      if (channel.type === ChannelType.GuildVoice) {
        await channel.permissionOverwrites.edit(everyoneRole, {
          Connect: false,
          Speak: false,
        }, { reason: `[PANIC LOCKDOWN] ${reason}` });
      } else {
        await channel.permissionOverwrites.edit(everyoneRole, {
          SendMessages: false,
          SendMessagesInThreads: false,
          CreatePublicThreads: false,
          CreatePrivateThreads: false,
          AddReactions: false,
        }, { reason: `[PANIC LOCKDOWN] ${reason}` });
      }
      lockedChannels.push(channel.id);
    } catch (_) {}
  }

  // 2. Simpan Status ke Database
  updateServerConfig(guild.id, {
    antiNukePanicActive: true,
  });

  return { lockedCount: lockedChannels.length };
}

/**
 * Menonaktifkan Emergency Panic Lockdown (Memulihkan Izin Server)
 */
async function disableEmergencyPanicLockdown(guild, executor) {
  const everyoneRole = guild.roles.everyone;
  let restoredCount = 0;

  const channels = guild.channels.cache.filter((c) => 
    c.type === ChannelType.GuildText || 
    c.type === ChannelType.GuildVoice ||
    c.type === ChannelType.GuildAnnouncement
  );

  for (const [, channel] of channels) {
    try {
      if (channel.type === ChannelType.GuildVoice) {
        await channel.permissionOverwrites.edit(everyoneRole, {
          Connect: null,
          Speak: null,
        }, { reason: `[PANIC UNLOCK] Dinormalkan oleh ${executor?.tag || 'Admin'}` });
      } else {
        await channel.permissionOverwrites.edit(everyoneRole, {
          SendMessages: null,
          SendMessagesInThreads: null,
          CreatePublicThreads: null,
          CreatePrivateThreads: null,
          AddReactions: null,
        }, { reason: `[PANIC UNLOCK] Dinormalkan oleh ${executor?.tag || 'Admin'}` });
      }
      restoredCount++;
    } catch (_) {}
  }

  updateServerConfig(guild.id, {
    antiNukePanicActive: false,
  });

  return { restoredCount };
}

/**
 * Membangun Dashboard Kontrol Cyber Defense Anti-Nuke
 */
function buildAntiNukeDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);
  const limits = serverConfig.antiNukeLimits;
  const isEnabled = serverConfig.antiNukeEnabled !== false;
  const isPanicActive = Boolean(serverConfig.antiNukePanicActive);
  const whitelist = serverConfig.antiNukeWhitelist || [];

  const embed = new EmbedBuilder()
    .setColor(isPanicActive ? '#DC2626' : (isEnabled ? '#10B981' : '#6B7280'))
    .setTitle('🚨 Pusat Pertahanan Anti-Nuke & Emergency Panic Shield')
    .setDescription(
      `Sistem pertahanan real-time untuk memproteksi server **${guild.name}** dari serangan *Rogue Admin*, akun moderator yang diretas (*compromised token*), dan serangan *Nuking Bot*.\n\n` +
      `Sistem ini memantau frekuensi penghapusan saluran, peran, ban massal, dan secara otomatis mencopot hak akses pelaku dalam hitungan detik.`
    )
    .addFields(
      {
        name: '🛡️ Status Pertahanan',
        value: isEnabled ? '🟢 **AKTIF (Siaga Penuh)**' : '🔴 **NONAKTIF**',
        inline: true,
      },
      {
        name: '🚨 Status Emergency Panic Mode',
        value: isPanicActive ? '🔴 **SEDANG BERLANGSUNG (SERVER BEKU)**' : '🟢 **NORMAL (Tidak Terkunci)**',
        inline: true,
      },
      {
        name: '⚡ Tindakan Hukuman Pelaku',
        value: `\`${(serverConfig.antiNukePunishment || 'quarantine').toUpperCase()}\`\n_(Copot Role Berbahaya + Karantina)_`,
        inline: true,
      },
      {
        name: '📊 Batas Ambang Keamanan (Rate-Limit Thresholds)',
        value:
          `• **Hapus Saluran (Channel Delete):** Maksimal \`${limits.channelDelete}x\` per \`${limits.windowSec}s\`\n` +
          `• **Hapus Peran (Role Delete):** Maksimal \`${limits.roleDelete}x\` per \`${limits.windowSec}s\`\n` +
          `• **Ban Massal (Mass Ban):** Maksimal \`${limits.banAdd}x\` per \`${limits.windowSec}s\`\n` +
          `• **Kick Massal (Mass Kick):** Maksimal \`${limits.kickMember}x\` per \`${limits.windowSec}s\`\n` +
          `• **Buat Saluran/Peran Berlebih:** Maksimal \`${limits.channelCreate}x\` per \`${limits.windowSec}s\``,
        inline: false,
      },
      {
        name: '👑 Kebijakan Whitelist Kebal',
        value:
          `• **Server Owner:** Kebal Mutlak (${guild.ownerId ? `<@${guild.ownerId}>` : 'Owner'})\n` +
          `• **Silhouette Bot:** Kebal Mutlak\n` +
          `• **Daftar Akun Tepercaya:** ${whitelist.length > 0 ? whitelist.map((id) => `<@${id}>`).join(', ') : '_Belum ada akun tambahan_'}`,
        inline: false,
      },
      {
        name: '🚨 Tindakan Otomatis Saat Terpicu',
        value:
          `• **Copot Role Berbahaya:** 🟢 Aktif (Admin, ManageGuild, ManageRoles, Ban, Kick, dll)\n` +
          `• **Auto-Panic Lockdown:** ${serverConfig.antiNukeAutoPanic !== false ? '🟢 Aktif (Bekukan Server)' : '🔴 Nonaktif'}\n` +
          `• **Pemberitahuan Darurat DM Owner:** ${serverConfig.antiNukeDmOwner !== false ? '🟢 Aktif' : '🔴 Nonaktif'}`,
        inline: false,
      }
    )
    .setThumbnail(isPanicActive ? 'https://cdn-icons-png.flaticon.com/512/595/595067.png' : 'https://cdn-icons-png.flaticon.com/512/6711/6711656.png')
    .setFooter({
      text: `${guild.name} • Silhouette Defense Network Security System`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTimestamp();

  // Komponen Tombol Kontrol
  const row1 = new ActionRowBuilder();

  if (isPanicActive) {
    row1.addComponents(
      new ButtonBuilder()
        .setCustomId('antinuke_panic_disable')
        .setLabel('🟢 Matikan Mode Panik (Buka Server)')
        .setStyle(ButtonStyle.Success)
    );
  } else {
    row1.addComponents(
      new ButtonBuilder()
        .setCustomId('antinuke_panic_trigger')
        .setLabel('🚨 TOMBOL PANIK DARURAT (Kunci Server)')
        .setStyle(ButtonStyle.Danger)
    );
  }

  row1.addComponents(
    new ButtonBuilder()
      .setCustomId('antinuke_config_threshold')
      .setLabel('Atur Batas Ambang')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('⚙️'),
    new ButtonBuilder()
      .setCustomId('antinuke_toggle_status')
      .setLabel(isEnabled ? 'Nonaktifkan Proteksi' : 'Aktifkan Proteksi')
      .setStyle(isEnabled ? ButtonStyle.Danger : ButtonStyle.Success)
      .setEmoji(isEnabled ? '⏹️' : '▶️'),
    new ButtonBuilder()
      .setCustomId('antinuke_refresh')
      .setLabel('Segarkan')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄')
  );

  return { embed, components: [row1] };
}

// === HANDLER EVENT DISCORD REAL-TIME ===

async function handleChannelDelete(channel) {
  const guild = channel.guild;
  if (!guild) return;

  const serverConfig = getServerConfig(guild.id);
  if (serverConfig.antiNukeEnabled === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.ChannelDelete);
  if (!executor || isImmune(guild, executor.id, serverConfig)) return;

  const limits = serverConfig.antiNukeLimits || {};
  const limit = limits.channelDelete || 3;
  const windowSec = limits.windowSec || 15;

  const count = recordAction(guild.id, executor.id, 'Hapus Saluran (Channel Delete)', windowSec);
  if (count >= limit) {
    await neutralizeAttacker(guild, executor, 'Hapus Saluran Massal (Mass Channel Delete)', count, limit, serverConfig);
  }
}

async function handleChannelCreate(channel) {
  const guild = channel.guild;
  if (!guild) return;

  const serverConfig = getServerConfig(guild.id);
  if (serverConfig.antiNukeEnabled === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.ChannelCreate);
  if (!executor || isImmune(guild, executor.id, serverConfig)) return;

  const limits = serverConfig.antiNukeLimits || {};
  const limit = limits.channelCreate || 4;
  const windowSec = limits.windowSec || 15;

  const count = recordAction(guild.id, executor.id, 'Buat Saluran (Channel Create)', windowSec);
  if (count >= limit) {
    await neutralizeAttacker(guild, executor, 'Spam Pembuatan Saluran (Spam Channel Create)', count, limit, serverConfig);
  }
}

async function handleRoleDelete(role) {
  const guild = role.guild;
  if (!guild) return;

  const serverConfig = getServerConfig(guild.id);
  if (serverConfig.antiNukeEnabled === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.RoleDelete);
  if (!executor || isImmune(guild, executor.id, serverConfig)) return;

  const limits = serverConfig.antiNukeLimits || {};
  const limit = limits.roleDelete || 3;
  const windowSec = limits.windowSec || 15;

  const count = recordAction(guild.id, executor.id, 'Hapus Peran (Role Delete)', windowSec);
  if (count >= limit) {
    await neutralizeAttacker(guild, executor, 'Hapus Role Massal (Mass Role Delete)', count, limit, serverConfig);
  }
}

async function handleRoleCreate(role) {
  const guild = role.guild;
  if (!guild) return;

  const serverConfig = getServerConfig(guild.id);
  if (serverConfig.antiNukeEnabled === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.RoleCreate);
  if (!executor || isImmune(guild, executor.id, serverConfig)) return;

  const limits = serverConfig.antiNukeLimits || {};
  const limit = limits.roleCreate || 4;
  const windowSec = limits.windowSec || 15;

  const count = recordAction(guild.id, executor.id, 'Buat Peran (Role Create)', windowSec);
  if (count >= limit) {
    await neutralizeAttacker(guild, executor, 'Spam Pembuatan Role (Spam Role Create)', count, limit, serverConfig);
  }
}

async function handleBanAdd(guild, ban) {
  if (!guild) return;

  const serverConfig = getServerConfig(guild.id);
  if (serverConfig.antiNukeEnabled === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.MemberBanAdd);
  if (!executor || isImmune(guild, executor.id, serverConfig)) return;

  const limits = serverConfig.antiNukeLimits || {};
  const limit = limits.banAdd || 3;
  const windowSec = limits.windowSec || 20;

  const count = recordAction(guild.id, executor.id, 'Ban Anggota (Ban Member)', windowSec);
  if (count >= limit) {
    await neutralizeAttacker(guild, executor, 'Ban Massal Member (Mass Ban Attack)', count, limit, serverConfig);
  }
}

async function handleMemberKick(member) {
  const guild = member.guild;
  if (!guild) return;

  const serverConfig = getServerConfig(guild.id);
  if (serverConfig.antiNukeEnabled === false) return;

  const executor = await fetchRecentAuditExecutor(guild, AuditLogEvent.MemberKick);
  if (!executor || isImmune(guild, executor.id, serverConfig)) return;

  const limits = serverConfig.antiNukeLimits || {};
  const limit = limits.kickMember || 3;
  const windowSec = limits.windowSec || 20;

  const count = recordAction(guild.id, executor.id, 'Kick Anggota (Kick Member)', windowSec);
  if (count >= limit) {
    await neutralizeAttacker(guild, executor, 'Kick Massal Member (Mass Kick Attack)', count, limit, serverConfig);
  }
}

module.exports = {
  recordAction,
  neutralizeAttacker,
  triggerEmergencyPanicLockdown,
  disableEmergencyPanicLockdown,
  buildAntiNukeDashboard,
  handleChannelDelete,
  handleChannelCreate,
  handleRoleDelete,
  handleRoleCreate,
  handleBanAdd,
  handleMemberKick,
};
