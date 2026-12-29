const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
} = require('discord.js');
const { updateServerConfig } = require('../config/database.js');

const TRAP_ACTIONS = {
  timeout: {
    key: 'timeout',
    label: 'Timeout 24 Jam',
    short: 'Karantina sementara (24 jam) + hapus pesan',
    next: 'kick',
  },
  kick: {
    key: 'kick',
    label: 'Auto-Kick',
    short: 'Keluarkan dari server + hapus pesan',
    next: 'softban',
  },
  softban: {
    key: 'softban',
    label: 'Soft-Ban (Sapu 1 Jam)',
    short: 'Ban & unban otomatis untuk menyapu spam di semua channel',
    next: 'ban',
  },
  ban: {
    key: 'ban',
    label: 'Auto-Ban (Sapu 24 Jam)',
    short: 'Blokir permanen + sapu seluruh pesan 24 jam terakhir',
    next: 'timeout',
  },
};

// Prevent duplicate punishment if a scammer sends multiple messages within milliseconds
const activeProcessing = new Set();

function getTrapActionMeta(actionKey) {
  return TRAP_ACTIONS[actionKey] || TRAP_ACTIONS.kick;
}

function buildTrapWarningEmbed(guild, serverConfig) {
  const actionMeta = getTrapActionMeta(serverConfig.trapAction);

  return new EmbedBuilder()
    .setColor('#2B2D31')
    .setAuthor({
      name: guild.name,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle('Saluran Jebakan Keamanan')
    .setDescription(
      'Saluran ini digunakan secara khusus untuk mendeteksi akun bot dan penyebar tautan spam.\n' +
      '**Jangan mengirim pesan, gambar, atau tautan apa pun di sini.**'
    )
    .addFields(
      { name: 'Tindakan Otomatis', value: `\`${actionMeta.label}\``, inline: true },
      { name: 'Pengawasan', value: '`Aktif 24/7`', inline: true }
    )
    .setFooter({ text: 'Akun yang mengirim pesan di saluran ini akan langsung diproses oleh sistem.' });
}

function isMemberTrapImmune(member, serverConfig) {
  if (!member) return false;
  if (
    member.permissions.has(PermissionFlagsBits.Administrator) ||
    member.permissions.has(PermissionFlagsBits.ManageGuild) ||
    member.permissions.has(PermissionFlagsBits.ManageMessages)
  ) {
    return true;
  }
  const whitelist = Array.isArray(serverConfig.trapWhitelistRoles) ? serverConfig.trapWhitelistRoles : [];
  if (whitelist.length > 0 && member.roles?.cache?.some((r) => whitelist.includes(r.id))) {
    return true;
  }
  return false;
}

async function handleTrapTrigger(message, serverConfig) {
  if (!serverConfig.trapChannel || !serverConfig.trapChannelEnabled) return false;
  if (message.channel.id !== serverConfig.trapChannel) return false;

  const member =
    message.member ||
    message.guild.members.cache.get(message.author.id) ||
    (await message.guild.members.fetch(message.author.id).catch(() => null));

  if (!member) return false;
  if (isMemberTrapImmune(member, serverConfig)) return false;

  const lockKey = `${message.guild.id}:${message.author.id}`;
  // Always delete the offending message immediately
  await message.delete().catch(() => {});

  if (activeProcessing.has(lockKey)) return true;
  activeProcessing.add(lockKey);
  setTimeout(() => activeProcessing.delete(lockKey), 6000);

  const actionMeta = getTrapActionMeta(serverConfig.trapAction);
  const snippet = (message.content || '').trim().slice(0, 400) || '[Media / Lampiran tanpa teks]';
  const reason = `Memicu Saluran Jebakan Spam (#${message.channel.name})`;

  let executed = false;
  let executionNote = actionMeta.label;

  // Send concise DM notice before kick/ban so user knows why
  if (serverConfig.trapDmUser !== false) {
    const dmEmbed = new EmbedBuilder()
      .setColor('#EF4444')
      .setTitle(`Tindakan Keamanan — ${message.guild.name}`)
      .setDescription(
        `Akun Anda dikenai **${actionMeta.label}** karena mengirim pesan di saluran jebakan anti-spam (<#${message.channel.id}>).\n` +
        'Jika ini terjadi karena salah ketik atau akun sempat diretas, silakan hubungi staf server.'
      )
      .setTimestamp();
    await member.send({ embeds: [dmEmbed] }).catch(() => {});
  }

  try {
    if (actionMeta.key === 'timeout') {
      if (member.moderatable) {
        await member.timeout(24 * 60 * 60 * 1000, reason);
        executed = true;
      } else {
        executionNote = 'Gagal Timeout (hierarki role lebih tinggi)';
      }
    } else if (actionMeta.key === 'ban') {
      if (member.bannable) {
        await member.ban({ deleteMessageSeconds: 24 * 60 * 60, reason });
        executed = true;
      } else {
        executionNote = 'Gagal Ban (hierarki role lebih tinggi)';
      }
    } else if (actionMeta.key === 'softban') {
      if (member.bannable) {
        await member.ban({ deleteMessageSeconds: 60 * 60, reason: `${reason} (Soft-Ban)` });
        await message.guild.members.unban(message.author.id, 'Soft-Ban selesai (pesan spam disapu)').catch(() => {});
        executed = true;
      } else {
        executionNote = 'Gagal Soft-Ban (hierarki role lebih tinggi)';
      }
    } else {
      // Default: kick
      if (member.kickable) {
        await member.kick(reason);
        executed = true;
      } else {
        executionNote = 'Gagal Kick (hierarki role lebih tinggi)';
      }
    }
  } catch (err) {
    console.error('[SPAM TRAP EXEC ERROR]', err.message);
    executionNote = `Gagal eksekusi (${err.message.slice(0, 60)})`;
  }

  // Record statistics & recent catch log
  const prevStats = serverConfig.trapStats || { caughtCount: 0, recent: [] };
  const recent = Array.isArray(prevStats.recent) ? [...prevStats.recent] : [];
  recent.unshift({
    userId: message.author.id,
    tag: message.author.tag || message.author.username,
    action: actionMeta.key,
    executed,
    snippet: snippet.slice(0, 120),
    at: Date.now(),
  });
  updateServerConfig(message.guild.id, {
    trapStats: {
      caughtCount: (Number(prevStats.caughtCount) || 0) + 1,
      recent: recent.slice(0, 15),
    },
  });

  // Brief self-deleting confirmation inside trap channel (clean, non-spammy)
  const alertMsg = await message.channel
    .send({
      content: `\`[SPAM TRAP]\` **${message.author.tag || message.author.username}** diproses (**${executionNote}**).`,
    })
    .catch(() => null);
  if (alertMsg) setTimeout(() => alertMsg.delete().catch(() => {}), 5000);

  // Send clean Staff Audit Log with 1-click Undo button (for false positives)
  const logChanId = serverConfig.logSecurityChannel || serverConfig.logChannel;
  if (logChanId) {
    const logChan =
      message.guild.channels.cache.get(logChanId) ||
      (await message.guild.channels.fetch(logChanId).catch(() => null));
    if (logChan) {
      const logEmbed = new EmbedBuilder()
        .setColor(executed ? '#EF4444' : '#F59E0B')
        .setTitle('Deteksi Spam Trap (Honeypot)')
        .setDescription(`**Isi Pesan Dihapus:**\n\`\`\`\n${snippet.replace(/```/g, "'''")}\n\`\`\``)
        .addFields(
          { name: 'Akun', value: `${message.author} (\`${message.author.id}\`)`, inline: true },
          { name: 'Saluran', value: `<#${message.channel.id}>`, inline: true },
          { name: 'Tindakan', value: `\`${executionNote}\``, inline: true }
        )
        .setFooter({ text: 'Spam Trap 2.0 • Gunakan tombol di bawah jika terjadi salah deteksi' })
        .setTimestamp();

      const components = [];
      if (executed && (actionMeta.key === 'ban' || actionMeta.key === 'timeout')) {
        const undoBtn =
          actionMeta.key === 'ban'
            ? new ButtonBuilder()
                .setCustomId(`sec_btn_trap_undo|unban|${message.author.id}`)
                .setLabel('Cabut Ban (Unban)')
                .setStyle(ButtonStyle.Secondary)
            : new ButtonBuilder()
                .setCustomId(`sec_btn_trap_undo|untimeout|${message.author.id}`)
                .setLabel('Cabut Timeout')
                .setStyle(ButtonStyle.Secondary);
        components.push(new ActionRowBuilder().addComponents(undoBtn));
      }

      await logChan.send({ embeds: [logEmbed], components }).catch(() => {});
    }
  }

  return true;
}

module.exports = {
  TRAP_ACTIONS,
  getTrapActionMeta,
  buildTrapWarningEmbed,
  isMemberTrapImmune,
  handleTrapTrigger,
};
