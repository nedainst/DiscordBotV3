const fs = require('fs');
const path = require('path');
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  RoleSelectMenuBuilder,
  EmbedBuilder,
  PermissionFlagsBits,
  parseEmoji,
} = require('discord.js');
const BotEmbed = require('./embedBuilder.js');
const { LogManager } = require('./logManager.js');
const placeholderEngine = require('./messages/placeholderEngine.js');
const config = require('../config.json');

let prismaClientInstance = null;
function getPrisma() {
  if (!prismaClientInstance) {
    try {
      const { prisma } = require('./db/prismaClient.js');
      prismaClientInstance = prisma;
    } catch (_) {}
  }
  return prismaClientInstance;
}

const RR_FILE = path.join(__dirname, '..', 'data', 'reactionRoles.json');
const RR_BAK = path.join(__dirname, '..', 'data', 'reactionRoles.json.bak');

let rrCache = null;

/**
 * Memuat data reaction roles dari penyimpanan file JSON
 */
function loadReactionRoles() {
  if (rrCache !== null) return rrCache;

  try {
    if (!fs.existsSync(RR_FILE)) {
      fs.writeFileSync(RR_FILE, JSON.stringify({ panels: {} }, null, 2), 'utf-8');
      rrCache = { panels: {} };
    } else {
      const raw = fs.readFileSync(RR_FILE, 'utf-8');
      if (!raw.trim() && fs.existsSync(RR_BAK)) {
        rrCache = JSON.parse(fs.readFileSync(RR_BAK, 'utf-8') || '{"panels":{}}');
      } else {
        rrCache = JSON.parse(raw || '{"panels":{}}');
      }
      if (!rrCache.panels) rrCache.panels = {};
    }
  } catch (err) {
    console.error('[REACTION ROLE STORAGE ERROR]', err);
    if (fs.existsSync(RR_BAK)) {
      try {
        rrCache = JSON.parse(fs.readFileSync(RR_BAK, 'utf-8') || '{"panels":{}}');
      } catch (_) {
        rrCache = { panels: {} };
      }
    } else {
      rrCache = { panels: {} };
    }
  }

  rebuildMessageIndex();
  return rrCache;
}

// In-Memory Index Map untuk lookup O(1) super cepat (0ms) berdasarkan messageId
let messageToPanelMap = new Map();

function rebuildMessageIndex() {
  messageToPanelMap.clear();
  if (rrCache && rrCache.panels) {
    for (const panel of Object.values(rrCache.panels)) {
      if (panel.messageId) {
        messageToPanelMap.set(panel.messageId, panel);
      }
    }
  }
}

let saveTimeout = null;

/**
 * Menyimpan data reaction roles ke disk secara asynchronous & debounced (non-blocking)
 */
function scheduleSaveReactionRoles() {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(async () => {
    try {
      const dataStr = JSON.stringify(rrCache || { panels: {} }, null, 2);
      await fs.promises.writeFile(RR_FILE, dataStr, 'utf-8');
      await fs.promises.writeFile(RR_BAK, dataStr, 'utf-8').catch(() => {});
    } catch (err) {
      console.error('[ASYNC SAVE REACTION ROLE ERROR]', err);
    }
  }, 150);
}

function saveReactionRoles() {
  rebuildMessageIndex();
  scheduleSaveReactionRoles();
}

/**
 * Menyimpan data reaction roles secara sinkron khusus saat bot dimatikan (graceful shutdown)
 */
function flushReactionRolesSync() {
  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  try {
    const dataStr = JSON.stringify(rrCache || { panels: {} }, null, 2);
    fs.writeFileSync(RR_FILE, dataStr, 'utf-8');
    fs.writeFileSync(RR_BAK, dataStr, 'utf-8');
  } catch (err) {
    console.error('[FLUSH REACTION ROLE ERROR]', err);
  }
}

/**
 * Memeriksa dengan instan O(1) apakah suatu pesan adalah panel reaction role
 */
function isPanelMessage(messageId) {
  if (!messageId) return false;
  if (!rrCache) loadReactionRoles();
  return messageToPanelMap.has(messageId);
}

/**
 * Mendapatkan panel berdasarkan ID
 */
function getPanel(panelId) {
  const data = loadReactionRoles();
  return data.panels[panelId] || null;
}

/**
 * Mendapatkan panel berdasarkan ID Pesan Discord dengan O(1) Map
 */
function getPanelByMessageId(messageId) {
  if (!messageId) return null;
  if (!rrCache) loadReactionRoles();
  return messageToPanelMap.get(messageId) || null;
}

/**
 * Mendapatkan semua panel dalam satu guild
 */
function getPanelsByGuild(guildId) {
  const data = loadReactionRoles();
  return Object.values(data.panels).filter((p) => p.guildId === guildId);
}

/**
 * Sinkronisasi asinkron panel ke tabel Prisma database (bila tersedia)
 */
async function syncPanelToPrisma(panel) {
  const prisma = getPrisma();
  if (!prisma || !prisma.rolePanel) return;
  try {
    if (panel.guildId && prisma.guild) {
      await prisma.guild.upsert({
        where: { id: panel.guildId },
        update: {},
        create: { id: panel.guildId },
      }).catch(() => {});
    }
    const rawRoles = panel.roles || [];
    await prisma.rolePanel.upsert({
      where: { id: panel.id },
      update: {
        name: panel.name || panel.title,
        title: panel.title,
        description: panel.description || null,
        channelId: panel.channelId || null,
        messageId: panel.messageId || null,
        mode: panel.mode || 'button',
        type: panel.type || 'toggle',
        color: panel.color || '#5865F2',
        imageUrl: panel.imageUrl || null,
        thumbnailUrl: panel.thumbnailUrl || null,
        authorName: panel.authorName || null,
        authorIconUrl: panel.authorIconUrl || null,
        footerText: panel.footerText || panel.customFooter || null,
        footerIconUrl: panel.footerIconUrl || null,
        customContent: panel.customContent || null,
        showTimestamp: Boolean(panel.showTimestamp),
        dmNotify: Boolean(panel.dmNotify),
        showMemberCount: Boolean(panel.showMemberCount),
        maxSelect: panel.maxSelect ? parseInt(panel.maxSelect, 10) : null,
        status: panel.status || 'draft',
        requiredRoles: JSON.stringify(panel.requiredRoles || []),
        blacklistedRoles: JSON.stringify(panel.blacklistedRoles || []),
        metadata: JSON.stringify({
          exclusiveGroups: panel.exclusiveGroups || [],
          allowResetButton: panel.allowResetButton !== false,
          minSelect: panel.minSelect || null,
        }),
      },
      create: {
        id: panel.id,
        guildId: panel.guildId,
        name: panel.name || panel.title,
        title: panel.title,
        description: panel.description || null,
        channelId: panel.channelId || null,
        messageId: panel.messageId || null,
        mode: panel.mode || 'button',
        type: panel.type || 'toggle',
        color: panel.color || '#5865F2',
        imageUrl: panel.imageUrl || null,
        thumbnailUrl: panel.thumbnailUrl || null,
        authorName: panel.authorName || null,
        authorIconUrl: panel.authorIconUrl || null,
        footerText: panel.footerText || panel.customFooter || null,
        footerIconUrl: panel.footerIconUrl || null,
        customContent: panel.customContent || null,
        showTimestamp: Boolean(panel.showTimestamp),
        dmNotify: Boolean(panel.dmNotify),
        showMemberCount: Boolean(panel.showMemberCount),
        maxSelect: panel.maxSelect ? parseInt(panel.maxSelect, 10) : null,
        status: panel.status || 'draft',
        requiredRoles: JSON.stringify(panel.requiredRoles || []),
        blacklistedRoles: JSON.stringify(panel.blacklistedRoles || []),
        metadata: JSON.stringify({
          exclusiveGroups: panel.exclusiveGroups || [],
          allowResetButton: panel.allowResetButton !== false,
          minSelect: panel.minSelect || null,
        }),
      },
    });

    // Pastikan exclusive groups terdaftar di database sebelum role options dibuat
    const validGroupIds = new Set();
    if (prisma.roleExclusiveGroup) {
      if (Array.isArray(panel.exclusiveGroups)) {
        for (const g of panel.exclusiveGroups) {
          if (g.id) {
            await prisma.roleExclusiveGroup.upsert({
              where: { id: g.id },
              update: { name: g.name || g.id },
              create: { id: g.id, panelId: panel.id, name: g.name || g.id },
            }).catch(() => {});
            validGroupIds.add(g.id);
          }
        }
      }
      for (const r of rawRoles) {
        if (r.exclusiveGroupId && !validGroupIds.has(r.exclusiveGroupId)) {
          await prisma.roleExclusiveGroup.upsert({
            where: { id: r.exclusiveGroupId },
            update: { name: r.exclusiveGroupId },
            create: { id: r.exclusiveGroupId, panelId: panel.id, name: r.exclusiveGroupId },
          }).catch(() => {});
          validGroupIds.add(r.exclusiveGroupId);
        }
      }
    }

    if (prisma.roleOption) {
      await prisma.roleOption.deleteMany({ where: { panelId: panel.id } });
      for (let i = 0; i < rawRoles.length; i++) {
        const r = rawRoles[i];
        await prisma.roleOption.create({
          data: {
            panelId: panel.id,
            roleId: r.roleId,
            roleName: r.roleName || null,
            label: r.label || r.roleName || null,
            emoji: r.emoji || null,
            emojiId: r.emojiId || null,
            emojiName: r.emojiName || null,
            description: r.description || null,
            style: r.style || 'Primary',
            enabled: r.enabled !== false,
            position: i,
            customSuccessMsg: r.customSuccessMsg || null,
            customRemoveMsg: r.customRemoveMsg || null,
            exclusiveGroupId: r.exclusiveGroupId && validGroupIds.has(r.exclusiveGroupId) ? r.exclusiveGroupId : null,
          },
        }).catch(() => {});
      }
    }
  } catch (err) {
    // Non-fatal
  }
}

async function deletePanelFromPrisma(panelId) {
  const prisma = getPrisma();
  if (!prisma || !prisma.rolePanel) return;
  try {
    const exists = await prisma.rolePanel.findUnique({ where: { id: panelId } }).catch(() => null);
    if (exists) {
      await prisma.rolePanel.delete({ where: { id: panelId } }).catch(() => {});
    }
  } catch (_) {}
}

/**
 * Memvalidasi apakah suatu role dapat dikelola dan dibagikan secara legal oleh bot
 */
function validateRoleManageable(guild, roleId) {
  if (!guild) return { manageable: false, reason: 'Server (Guild) tidak ditemukan' };
  const botMember = guild.members.me;
  if (!botMember) return { manageable: false, reason: 'Bot member tidak ditemukan di server ini' };
  if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
    return { manageable: false, reason: 'Bot tidak memiliki izin Manage Roles di server ini' };
  }
  const role = guild.roles.cache.get(roleId);
  if (!role) {
    return { manageable: false, reason: 'Role tidak ditemukan di server ini (mungkin telah dihapus)' };
  }
  if (role.id === guild.id) {
    return { manageable: false, reason: 'Role @everyone tidak dapat ditetapkan', role };
  }
  if (role.managed) {
    return { manageable: false, reason: `Role @${role.name} dikelola oleh bot/integrasi eksternal`, role };
  }
  if (role.position >= botMember.roles.highest.position) {
    return {
      manageable: false,
      reason: `Posisi role @${role.name} berada di atas atau sejajar dengan posisi role tertinggi bot`,
      role,
    };
  }
  return { manageable: true, role };
}

/**
 * Membuat panel baru
 */
function createPanel(guildId, options = {}) {
  const data = loadReactionRoles();
  const panelId = options.id || ('rr_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6));

  const newPanel = {
    id: panelId,
    guildId,
    channelId: options.channelId || null,
    messageId: options.messageId || null,
    name: options.name || options.title || 'Role Panel',
    title: options.title || '🎭 Ambil Role Server',
    description:
      options.description !== undefined
        ? options.description
        : 'Pilih role yang Anda inginkan di bawah ini untuk mendapatkan notifikasi dan akses saluran khusus.',
    customContent: options.customContent || null,
    color: options.color || '#5865F2',
    mode: options.mode || 'button', // 'button' | 'menu' | 'reaction'
    type: options.type || 'toggle', // 'toggle' | 'unique' | 'verify' | 'remove_only'
    maxSelect: options.maxSelect ? Math.max(1, parseInt(options.maxSelect, 10)) : null,
    minSelect: options.minSelect ? Math.max(0, parseInt(options.minSelect, 10)) : null,
    requiredRoles: Array.isArray(options.requiredRoles)
      ? options.requiredRoles
      : options.requiredRoleId
      ? [options.requiredRoleId]
      : [],
    blacklistedRoles: Array.isArray(options.blacklistedRoles)
      ? options.blacklistedRoles
      : options.blacklistedRoleId
      ? [options.blacklistedRoleId]
      : [],
    exclusiveGroups: Array.isArray(options.exclusiveGroups) ? options.exclusiveGroups : [],
    imageUrl: options.imageUrl || null,
    thumbnailUrl: options.thumbnailUrl || null,
    authorName: options.authorName || null,
    authorIconUrl: options.authorIconUrl || null,
    footerText: options.footerText || options.customFooter || null,
    footerIconUrl: options.footerIconUrl || null,
    showTimestamp: Boolean(options.showTimestamp),
    showMemberCount: Boolean(options.showMemberCount),
    showRoleList: Boolean(options.showRoleList), // default false (agar embed tidak panjang)
    allowResetButton: options.allowResetButton !== undefined ? Boolean(options.allowResetButton) : true,
    dmNotify: Boolean(options.dmNotify),
    customFooter: options.customFooter || options.footerText || null,
    boundMessage: Boolean(options.boundMessage),
    roles: Array.isArray(options.roles)
      ? options.roles.map((r) => ({
          roleId: r.roleId,
          roleName: r.roleName || 'Role',
          label: r.label || r.roleName || 'Role',
          emoji: r.emoji || '✨',
          emojiId: r.emojiId || null,
          emojiName: r.emojiName || null,
          style: r.style || 'Primary',
          description: r.description || null,
          enabled: r.enabled !== false,
          exclusiveGroupId: r.exclusiveGroupId || null,
          customSuccessMsg: r.customSuccessMsg || null,
          customRemoveMsg: r.customRemoveMsg || null,
        }))
      : [],
    status: options.status || 'draft', // 'draft' | 'active' | 'unpublished'
    createdAt: options.createdAt || Date.now(),
    updatedAt: Date.now(),
  };

  data.panels[panelId] = newPanel;
  saveReactionRoles();
  syncPanelToPrisma(newPanel).catch(() => {});
  return newPanel;
}

/**
 * Memperbarui data panel
 */
function updatePanel(panelId, updates = {}) {
  const data = loadReactionRoles();
  if (!data.panels[panelId]) return null;

  if (updates.roles && Array.isArray(updates.roles)) {
    updates.roles = updates.roles.map((r) => ({
      roleId: r.roleId,
      roleName: r.roleName || 'Role',
      label: r.label || r.roleName || 'Role',
      emoji: r.emoji || '✨',
      emojiId: r.emojiId || null,
      emojiName: r.emojiName || null,
      style: r.style || 'Primary',
      description: r.description || null,
      enabled: r.enabled !== false,
      exclusiveGroupId: r.exclusiveGroupId || null,
      customSuccessMsg: r.customSuccessMsg || null,
      customRemoveMsg: r.customRemoveMsg || null,
    }));
  }

  data.panels[panelId] = {
    ...data.panels[panelId],
    ...updates,
    updatedAt: Date.now(),
  };

  saveReactionRoles();
  syncPanelToPrisma(data.panels[panelId]).catch(() => {});
  return data.panels[panelId];
}

/**
 * Menghapus panel
 */
function deletePanel(panelId) {
  const data = loadReactionRoles();
  if (data.panels[panelId]) {
    delete data.panels[panelId];
    saveReactionRoles();
    deletePanelFromPrisma(panelId).catch(() => {});
    return true;
  }
  return false;
}

/**
 * Menduplikasi panel menjadi draf baru
 */
function duplicatePanel(panelId, newTitle = null) {
  const source = getPanel(panelId);
  if (!source) return null;

  const cloneOptions = JSON.parse(JSON.stringify(source));
  delete cloneOptions.id;
  delete cloneOptions.createdAt;
  delete cloneOptions.updatedAt;

  cloneOptions.name = (newTitle || source.name || source.title) + ' (Salinan)';
  cloneOptions.title = (newTitle || source.title) + ' (Salinan)';
  cloneOptions.messageId = null;
  cloneOptions.status = 'draft';

  return createPanel(source.guildId, cloneOptions);
}

/**
 * Mempublikasikan panel ke saluran Discord publik (Kirim baru atau Edit in-place)
 */
async function publishPanel(panelId, client, targetChannelId = null) {
  const panel = getPanel(panelId);
  if (!panel) return { success: false, error: 'Panel tidak ditemukan' };

  const guild = client?.guilds?.cache?.get(panel.guildId) || (await client?.guilds?.fetch?.(panel.guildId).catch(() => null));
  if (!guild) return { success: false, error: 'Server tidak ditemukan atau bot belum masuk' };

  const channelId = targetChannelId || panel.channelId;
  if (!channelId) return { success: false, error: 'Saluran tujuan belum dipilih' };

  const channel = guild.channels?.cache?.get(channelId) || (await guild.channels?.fetch?.(channelId).catch(() => null));
  if (!channel) return { success: false, error: 'Saluran Discord tidak ditemukan atau bot tidak memiliki akses' };

  const botMember = guild.members.me;
  if (!channel.permissionsFor(botMember)?.has([PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
    return { success: false, error: 'Bot tidak memiliki izin Kirim Pesan dan Sematkan Tautan di saluran ini' };
  }

  const payload = buildPanelPayload(panel, guild);
  const messageData = { embeds: [payload.embed], components: payload.components };
  if (payload.content) messageData.content = payload.content;

  let message = null;
  let isEdit = false;

  // Coba edit pesan jika sebelumnya sudah terpasang di saluran yang sama
  if (panel.messageId && panel.channelId === channelId) {
    try {
      message = await channel.messages.fetch(panel.messageId).catch(() => null);
      if (message) {
        await message.edit(messageData);
        isEdit = true;
      }
    } catch (_) {
      message = null;
    }
  }

  // Jika belum ada atau pesan lama terhapus, kirim pesan baru
  if (!message) {
    message = await channel.send(messageData);
  }

  // Jika mode reaksi klasik, pasang emoji reaksi secara otomatis
  if (panel.mode === 'reaction') {
    for (const r of (panel.roles || [])) {
      if (r.enabled !== false) {
        try {
          await message.react(r.emojiId || r.emoji).catch(() => {});
        } catch (_) {}
      }
    }
  }

  const updated = updatePanel(panelId, {
    channelId,
    messageId: message.id,
    status: 'active',
  });

  return {
    success: true,
    isEdit,
    panel: updated,
    messageId: message.id,
    channelId,
    messageUrl: message.url,
  };
}

/**
 * Mencabut publikasi panel (Unpublish)
 */
async function unpublishPanel(panelId, client) {
  const panel = getPanel(panelId);
  if (!panel) return { success: false, error: 'Panel tidak ditemukan' };

  if (panel.status === 'active' && panel.channelId && panel.messageId && client) {
    try {
      const guild = client.guilds?.cache?.get(panel.guildId);
      if (guild) {
        const channel = guild.channels?.cache?.get(panel.channelId);
        if (channel) {
          const message = await channel.messages.fetch(panel.messageId).catch(() => null);
          if (message) {
            // Nonaktifkan seluruh tombol atau hilangkan komponen
            const disabledComponents = (message.components || []).map((row) => {
              const newRow = ActionRowBuilder.from(row);
              newRow.components.forEach((c) => c.setDisabled(true));
              return newRow;
            });
            await message.edit({ components: disabledComponents }).catch(() => {});
          }
        }
      }
    } catch (_) {}
  }

  const updated = updatePanel(panelId, {
    status: 'unpublished',
  });

  return { success: true, panel: updated };
}

/**
 * Menambah role ke panel
 */
function addRoleToPanel(panelId, roleItem) {
  const panel = getPanel(panelId);
  if (!panel) return null;

  // Hindari duplikasi roleId yang sama di panel ini
  panel.roles = panel.roles.filter((r) => r.roleId !== roleItem.roleId);
  panel.roles.push({
    roleId: roleItem.roleId,
    roleName: roleItem.roleName || 'Role',
    emoji: roleItem.emoji || '✨',
    style: roleItem.style || 'Primary', // Primary, Secondary, Success, Danger
    description: roleItem.description || null,
  });

  return updatePanel(panelId, { roles: panel.roles });
}

/**
 * Menghapus role dari panel
 */
function removeRoleFromPanel(panelId, roleId) {
  const panel = getPanel(panelId);
  if (!panel) return null;

  panel.roles = panel.roles.filter((r) => r.roleId !== roleId);
  return updatePanel(panelId, { roles: panel.roles });
}

/**
 * Mengedit rincian role tertentu di dalam panel
 */
function editRoleInPanel(panelId, roleId, roleUpdates = {}) {
  const panel = getPanel(panelId);
  if (!panel) return null;

  const roleIndex = panel.roles.findIndex((r) => r.roleId === roleId);
  if (roleIndex === -1) return null;

  panel.roles[roleIndex] = {
    ...panel.roles[roleIndex],
    ...roleUpdates,
  };

  return updatePanel(panelId, { roles: panel.roles });
}

/**
 * Menyinkronkan pembaruan panel ke pesan Discord publik secara otomatis jika panel aktif
 */
async function syncLivePanelMessage(panelId, guild, client = null) {
  const panel = getPanel(panelId);
  if (!panel || panel.status !== 'active' || !panel.channelId || !panel.messageId) {
    return { success: false, reason: 'not_active' };
  }

  const g = guild || (client ? client.guilds.cache.get(panel.guildId) : null);
  if (!g) return { success: false, reason: 'guild_not_found' };

  const channel =
    g.channels.cache.get(panel.channelId) ||
    (await g.channels.fetch(panel.channelId).catch(() => null));
  if (!channel) return { success: false, reason: 'channel_not_found' };

  try {
    const msg = await channel.messages.fetch(panel.messageId).catch(() => null);
    if (!msg) return { success: false, reason: 'message_not_found' };

    const { embed, components } = buildPanelPayload(panel, g);
    await msg.edit({ embeds: [embed], components });

    if (panel.mode === 'reaction') {
      for (const r of panel.roles) {
        try {
          await msg.react(r.emojiId || r.emoji).catch(() => {});
        } catch (_) {}
      }
    }

    return { success: true, message: msg };
  } catch (err) {
    console.error(`[SYNC LIVE RR MESSAGE ERROR] Panel: ${panelId}:`, err);
    return { success: false, error: err };
  }
}

/**
 * Membantu pemetaan nama ButtonStyle
 */
function getButtonStyle(styleName) {
  switch ((styleName || '').toLowerCase()) {
    case 'success':
    case 'green':
      return ButtonStyle.Success;
    case 'danger':
    case 'red':
      return ButtonStyle.Danger;
    case 'secondary':
    case 'gray':
    case 'grey':
      return ButtonStyle.Secondary;
    case 'primary':
    case 'blurple':
    case 'blue':
    default:
      return ButtonStyle.Primary;
  }
}

/**
 * Mengamankan input warna agar tidak melempar pengecualian pada EmbedBuilder.setColor
 */
function safeColor(colorInput, fallback = '#5865F2') {
  if (!colorInput) return fallback;
  if (typeof colorInput === 'number') return colorInput;
  if (typeof colorInput === 'string') {
    const trimmed = colorInput.trim();
    if (/^#?[0-9A-Fa-f]{6}$/.test(trimmed)) {
      return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
    }
  }
  return fallback;
}

/**
 * Daftar shortcode emoji umum Discord untuk kemudahan pengguna
 */
const COMMON_EMOJI_SHORTCODES = {
  fire: '🔥',
  star: '⭐',
  stars: '✨',
  sparkles: '✨',
  crown: '👑',
  bell: '🔔',
  gem: '💎',
  diamond: '💎',
  shield: '🛡️',
  trophy: '🏆',
  medal: '🏅',
  rocket: '🚀',
  tada: '🎉',
  party: '🎉',
  game: '🎮',
  video_game: '🎮',
  computer: '💻',
  desktop: '🖥️',
  heart: '❤️',
  check: '✅',
  white_check_mark: '✅',
  cross: '❌',
  x: '❌',
  warning: '⚠️',
  bulb: '💡',
  gear: '⚙️',
  lock: '🔒',
  unlock: '🔓',
  pin: '📌',
  books: '📚',
  book: '📖',
  student: '🧑‍🎓',
  mortarboard: '🎓',
  boy: '👦',
  man: '👨',
  girl: '👧',
  woman: '👩',
  supervillain: '🦹',
  superhero: '🦸',
};

/**
 * Menyelesaikan input emoji ke format terstruktur dan aman.
 * Mendukung penuh:
 * - Emoji Unicode: '🎮', '⭐', '🔥', '🦹‍♂️'
 * - Emoji Discord Custom Statis: '<:its:123456789012345678>' atau '\<:its:123456789012345678>'
 * - Emoji Discord Custom Animasi: '<a:dance:123456789012345678>'
 * - Snowflake ID mentah: '123456789012345678'
 * - URL CDN Discord: 'https://cdn.discordapp.com/emojis/123456789.png'
 * - Nama emoji server: ':its:' atau 'its' atau 'its_boys'
 */
function parseAndResolveEmoji(input, guild = null, client = null) {
  if (!input || typeof input !== 'string') {
    return {
      formatted: '✨',
      component: '✨',
      display: '✨',
      id: null,
      name: '✨',
      animated: false,
      isCustom: false,
    };
  }

  const str = input.trim();

  // 1. Cek format lengkap Discord Custom Emoji <:name:id> atau <a:name:id> (termasuk jika ada backslash di depan)
  const customTagMatch = str.match(/\\?<(?<anim>a)?:(?<name>[a-zA-Z0-9_]+):(?<id>\d{17,21})>/);
  if (customTagMatch) {
    const animated = Boolean(customTagMatch[1]);
    const name = customTagMatch[2];
    const id = customTagMatch[3];
    return {
      formatted: `<${animated ? 'a' : ''}:${name}:${id}>`,
      component: { id, name, animated },
      display: `<${animated ? 'a' : ''}:${name}:${id}>`,
      id,
      name,
      animated,
      isCustom: true,
    };
  }

  // 2. Cek apakah berupa URL CDN Discord atau Snowflake ID murni
  const cdnMatch = str.match(/cdn\.discordapp\.com\/emojis\/(\d{17,21})/);
  const rawId = cdnMatch ? cdnMatch[1] : (/^\d{17,21}$/.test(str) ? str : null);
  if (rawId) {
    const botClient = client || guild?.client;
    const foundEmoji = guild?.emojis?.cache?.get(rawId) || botClient?.emojis?.cache?.get(rawId);
    if (foundEmoji) {
      return {
        formatted: `<${foundEmoji.animated ? 'a' : ''}:${foundEmoji.name}:${foundEmoji.id}>`,
        component: { id: foundEmoji.id, name: foundEmoji.name, animated: foundEmoji.animated },
        display: `<${foundEmoji.animated ? 'a' : ''}:${foundEmoji.name}:${foundEmoji.id}>`,
        id: foundEmoji.id,
        name: foundEmoji.name,
        animated: foundEmoji.animated,
        isCustom: true,
      };
    }
    return {
      formatted: `<:custom:${rawId}>`,
      component: rawId,
      display: `<:custom:${rawId}>`,
      id: rawId,
      name: 'custom',
      animated: false,
      isCustom: true,
    };
  }

  // 3. Cek pencarian nama emoji di server (misal user mengetik :its: atau its atau its_boys)
  const cleanName = str.replace(/^[:\\]+|[:\\]+$/g, '').trim().toLowerCase();
  const botClient = client || guild?.client;

  if (guild?.emojis?.cache || botClient?.emojis?.cache) {
    const emojiCollections = [guild?.emojis?.cache, botClient?.emojis?.cache].filter(Boolean);
    for (const collection of emojiCollections) {
      // a. Exact match nama
      let found = collection.find((e) => e.name.toLowerCase() === cleanName);
      // b. StartsWith match (misal nama di server 'its_boys' atau 'its_logo', user ketik 'its')
      if (!found) {
        found = collection.find((e) => e.name.toLowerCase().startsWith(cleanName) || cleanName.startsWith(e.name.toLowerCase()));
      }
      // c. Includes match (misal nama di server 'logo_its', user ketik 'its')
      if (!found) {
        found = collection.find((e) => e.name.toLowerCase().includes(cleanName) || cleanName.includes(e.name.toLowerCase()));
      }

      if (found) {
        return {
          formatted: `<${found.animated ? 'a' : ''}:${found.name}:${found.id}>`,
          component: { id: found.id, name: found.name, animated: found.animated },
          display: `<${found.animated ? 'a' : ''}:${found.name}:${found.id}>`,
          id: found.id,
          name: found.name,
          animated: found.animated,
          isCustom: true,
        };
      }
    }
  }

  // 4. Cek shortcode umum Discord (misal :fire: -> 🔥, :crown: -> 👑)
  if (COMMON_EMOJI_SHORTCODES[cleanName]) {
    const char = COMMON_EMOJI_SHORTCODES[cleanName];
    return {
      formatted: char,
      component: char,
      display: char,
      id: null,
      name: char,
      animated: false,
      isCustom: false,
    };
  }

  // 5. Cek Unicode Emoji murni (membersihkan kurung siku seperti 「🖥️」)
  const unicodeSeq = str.match(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}]+/u);
  if (unicodeSeq) {
    return {
      formatted: unicodeSeq[0],
      component: unicodeSeq[0],
      display: unicodeSeq[0],
      id: null,
      name: unicodeSeq[0],
      animated: false,
      isCustom: false,
    };
  }

  return {
    formatted: '✨',
    component: '✨',
    display: '✨',
    id: null,
    name: '✨',
    animated: false,
    isCustom: false,
    notFound: true,
    inputName: cleanName,
  };
}

/**
 * Membuat payload Discord (Embed + Komponen) yang dikirim ke saluran publik.
 * Didesain dengan estetika modern, layout terstruktur, banner media, dan dukungan penuh custom emoji.
 */
function buildPanelPayload(panel, guild = null) {
  const accentColor = safeColor(panel.color, '#5865F2');

  const embed = new EmbedBuilder()
    .setTitle(panel.title ? `🎭 ${panel.title.replace(/^🎭\s*/, '')}` : '🎭 Ambil Peran Komunitas')
    .setColor(accentColor);

  if (panel.showTimestamp) {
    embed.setTimestamp();
  }

  // Author Embed
  if (panel.authorName) {
    embed.setAuthor({
      name: panel.authorName,
      iconURL: panel.authorIconUrl && /^https?:\/\/.+/i.test(panel.authorIconUrl) ? panel.authorIconUrl : undefined,
    });
  } else if (guild) {
    embed.setAuthor({
      name: `${guild.name} • Pusat Pengaturan Peran`,
      iconURL: guild.iconURL?.({ dynamic: true }) || undefined,
    });
  }

  // Thumbnail Embed
  if (panel.thumbnailUrl && /^https?:\/\/.+/i.test(panel.thumbnailUrl)) {
    embed.setThumbnail(panel.thumbnailUrl);
  } else if (guild) {
    const guildIcon = guild.iconURL?.({ dynamic: true, size: 256 });
    if (guildIcon) embed.setThumbnail(guildIcon);
  }

  // Banner Image URL
  if (panel.imageUrl && /^https?:\/\/.+/i.test(panel.imageUrl)) {
    embed.setImage(panel.imageUrl);
  }

  // Format Header & Deskripsi Bergaya Modern
  const rawDesc =
    panel.description ||
    'Pilih peran yang Anda inginkan di bawah ini untuk mendapatkan notifikasi dan akses saluran khusus.';

  let descriptionContent = `> 📌 **Panduan Anggota:**\n> ${rawDesc.replace(/\n/g, '\n> ')}\n\n`;

  // Tampilkan Persyaratan & Larangan jika ada
  const requirementsList = [];
  if (panel.requiredRoles && panel.requiredRoles.length > 0) {
    const reqMentions = panel.requiredRoles.map((id) => `<@&${id}>`).join(' atau ');
    requirementsList.push(`🛡️ **Wajib Memiliki Peran:** ${reqMentions}`);
  }
  if (panel.blacklistedRoles && panel.blacklistedRoles.length > 0) {
    const blackMentions = panel.blacklistedRoles.map((id) => `<@&${id}>`).join(', ');
    requirementsList.push(`🚫 **Dilarang untuk Peran:** ${blackMentions}`);
  }

  // Tampilkan Grup Eksklusif jika ada
  if (panel.exclusiveGroups && Array.isArray(panel.exclusiveGroups) && panel.exclusiveGroups.length > 0) {
    const groupTexts = panel.exclusiveGroups.map((g) => {
      const gRoles = (g.roleIds || []).map((id) => `<@&${id}>`).join(', ');
      return `🔒 **${g.name || 'Grup Eksklusif'}:** Hanya 1 dari (${gRoles || 'peran grup'})`;
    });
    requirementsList.push(...groupTexts);
  }

  if (requirementsList.length > 0) {
    descriptionContent += `> 🔒 **Syarat & Pembatasan:**\n> ${requirementsList.join('\n> ')}\n\n`;
  }

  // Filter peran aktif saja
  const activeRoles = (panel.roles || []).filter((r) => r.enabled !== false);

  // Khusus jika opsi tampilkan daftar role diaktifkan oleh admin
  if (panel.showRoleList) {
    descriptionContent += `──────────────────────────────\n`;
    descriptionContent += `### 📋 Daftar Peran Tersedia\n\n`;

    if (activeRoles.length > 0) {
      const roleItemsFormatted = activeRoles.map((r, idx) => {
        const emojiInfo = parseAndResolveEmoji(r.emoji, guild);
        const displayEmoji = emojiInfo.display || '✦';
        const roleMention = `<@&${r.roleId}>`;
        const descLine = r.description ? `\n> ┗ *${r.description}*` : '';

        let countStr = '';
        if (panel.showMemberCount && guild) {
          const roleObj = guild.roles.cache.get(r.roleId);
          if (roleObj) {
            countStr = ` \`(${roleObj.members.size} anggota)\``;
          }
        }

        return `**${idx + 1}.** ${displayEmoji} ${roleMention} **— ${r.label || r.roleName}**${countStr}${descLine}`;
      });

      descriptionContent += roleItemsFormatted.join('\n\n') + '\n\n';
    } else {
      descriptionContent += `*(Belum ada peran yang ditambahkan ke panel ini)*\n\n`;
    }

    descriptionContent += `──────────────────────────────`;
  }

  embed.setDescription(descriptionContent.trim());

  // Field Aturan & Status Pemilihan
  let ruleText = '🔁 **Multi-Peran (Bebas)**\n*Bebas mengambil atau melepas beberapa peran.*';
  if (panel.type === 'unique') {
    ruleText = '🔒 **1 Peran Saja (Eksklusif)**\n*Memilih peran baru otomatis mencabut peran sebelumnya.*';
  } else if (panel.type === 'verify' || panel.type === 'give_only') {
    ruleText = '✅ **Sekali Ambil (Verifikasi)**\n*Peran permanen & tidak dicabut saat ditekan ulang.*';
  } else if (panel.type === 'remove_only') {
    ruleText = '🚫 **Pencabutan Saja**\n*Khusus untuk melepas peran yang telah dimiliki.*';
  } else if (panel.maxSelect && panel.maxSelect > 0) {
    ruleText = `🎯 **Maksimal ${panel.maxSelect} Peran**\n*Bebas memilih hingga maksimal ${panel.maxSelect} peran.*`;
  }

  let interactionGuide = '🔘 Klik tombol peran di bawah ini.';
  if (panel.mode === 'menu') {
    interactionGuide = '🔽 Buka menu dropdown di bawah ini.';
  } else if (panel.mode === 'reaction') {
    interactionGuide = '✨ Tekan reaksi emoji di bawah pesan ini.';
  }

  embed.addFields(
    {
      name: '⚙️ Aturan Kategori',
      value: ruleText,
      inline: true,
    },
    {
      name: '💡 Cara Mengambil',
      value: interactionGuide,
      inline: true,
    }
  );

  if (panel.dmNotify) {
    embed.addFields({
      name: '📬 Notifikasi',
      value: 'Bot akan mengirim konfirmasi perubahan peran melalui Pesan Langsung (DM).',
      inline: false,
    });
  }

  // Footer Embed
  const footerText = panel.footerText || panel.customFooter;
  if (footerText) {
    embed.setFooter({
      text: footerText,
      iconURL: panel.footerIconUrl && /^https?:\/\/.+/i.test(panel.footerIconUrl) ? panel.footerIconUrl : (guild?.iconURL?.({ dynamic: true }) || undefined),
    });
  } else if (guild) {
    embed.setFooter({
      text: `${guild.name} • Sistem Peran Otomatis • Terverifikasi`,
      iconURL: guild.iconURL?.({ dynamic: true }) || undefined,
    });
  }

  const components = [];

  // 1. Mode Tombol (Button Roles) - Maksimal 25 tombol (5 row x 5 tombol)
  if (panel.mode === 'button' && activeRoles.length > 0) {
    let currentRow = new ActionRowBuilder();
    let countInRow = 0;
    const maxButtons = 25;
    const rolesToRender = activeRoles.slice(0, maxButtons);

    rolesToRender.forEach((r, idx) => {
      const btn = new ButtonBuilder()
        .setCustomId(`rolepanel:btn:${panel.id}:${r.roleId}`)
        .setLabel((r.label || r.roleName).substring(0, 80))
        .setStyle(getButtonStyle(r.style));

      const emojiInfo = parseAndResolveEmoji(r.emoji, guild);
      if (emojiInfo.component) {
        try {
          btn.setEmoji(emojiInfo.component);
        } catch (_) {}
      }

      currentRow.addComponents(btn);
      countInRow++;

      if (countInRow === 5 || idx === rolesToRender.length - 1) {
        components.push(currentRow);
        currentRow = new ActionRowBuilder();
        countInRow = 0;
      }
    });

    // Tambahkan tombol 'Lepas Semua Peran' jika diizinkan
    if (panel.allowResetButton !== false && activeRoles.length > 1) {
      const resetBtn = new ButtonBuilder()
        .setCustomId(`rolepanel:reset:${panel.id}`)
        .setLabel('Lepas Semua Peran')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🔄');

      const lastRow = components[components.length - 1];
      if (lastRow && lastRow.components.length < 5) {
        lastRow.addComponents(resetBtn);
      } else if (components.length < 5) {
        components.push(new ActionRowBuilder().addComponents(resetBtn));
      }
    }

    if (components.length > 5) {
      components.length = 5;
    }
  }

  // 2. Mode Dropdown Select Menu - Maksimal 25 opsi
  else if (panel.mode === 'menu' && activeRoles.length > 0) {
    const options = activeRoles.slice(0, 25).map((r) => {
      const emojiInfo = parseAndResolveEmoji(r.emoji, guild);
      const opt = {
        label: (r.label || r.roleName).substring(0, 100),
        value: r.roleId,
        description: (r.description || `Ambil atau lepas peran @${r.roleName}`).substring(0, 100),
      };

      if (emojiInfo.component) {
        opt.emoji = emojiInfo.component;
      }

      return opt;
    });

    let maxVals = options.length;
    if (panel.type === 'unique') {
      maxVals = 1;
    } else if (panel.maxSelect && panel.maxSelect > 0) {
      maxVals = Math.min(panel.maxSelect, options.length);
    }

    const minVals = panel.minSelect ? Math.min(panel.minSelect, maxVals) : 0;

    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId(`rolepanel:menu:${panel.id}`)
      .setPlaceholder(panel.placeholder || '🔽 Pilih peran yang Anda inginkan di sini...')
      .setMinValues(minVals)
      .setMaxValues(maxVals)
      .addOptions(options);

    components.push(new ActionRowBuilder().addComponents(selectMenu));

    // Tambahkan tombol 'Lepas Semua Peran' jika diizinkan
    if (panel.allowResetButton !== false && activeRoles.length > 1) {
      const resetBtn = new ButtonBuilder()
        .setCustomId(`rolepanel:reset:${panel.id}`)
        .setLabel('Lepas Semua Peran')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('🔄');

      components.push(new ActionRowBuilder().addComponents(resetBtn));
    }
  }

  const result = { embed, components };
  if (panel.customContent && typeof panel.customContent === 'string' && panel.customContent.trim()) {
    result.content = panel.customContent.trim();
  }

  return result;
}

/**
 * Membuat Dashboard Studio Interaktif (Ephemeral) untuk Admin merancang panel
 */
function buildStudioDashboard(panel, guild) {
  const { embed: previewEmbed, components: previewComponents } = buildPanelPayload(panel, guild);

  const modeLabels = {
    button: '🔘 Tombol (Button Roles)',
    menu: '🔽 Menu Dropdown (Select Menu)',
    reaction: '✨ Reaksi Emoji (Reactions)',
  };

  const typeLabels = {
    toggle: panel.maxSelect ? `🎯 Multi-Role (Maks. ${panel.maxSelect})` : '🔁 Multi-Role (Bebas)',
    unique: '🔒 Single-Role (Eksklusif)',
    verify: '✅ Sekali Ambil (Verifikasi)',
    give_only: '✅ Sekali Ambil (Verifikasi)',
    remove_only: '🚫 Lepas Saja (Remove-Only)',
  };

  const isActive = panel.status === 'active' && Boolean(panel.messageId);

  const studioEmbed = new EmbedBuilder()
    .setTitle('🛠️ Studio Desain Reaction Role')
    .setDescription(
      `Selamat datang di **Studio Desain Interaktif**. Rancang panel peran server Anda secara visual dan periksa **Pratinjau Live** di bawah sebelum dipublikasikan ke publik.\n\n` +
      `💡 *Gunakan menu dropdown di bawah untuk menambah role, mengubah tampilan, atau mempublikasikan panel ke saluran.*`
    )
    .setColor(safeColor(panel.color, '#5865F2'))
    .addFields(
      {
        name: '📌 Informasi Panel',
        value:
          `• **ID Panel:** \`${panel.id}\`\n` +
          `• **Status:** ${isActive ? '🟢 **Aktif di Saluran**' : '🟡 **Draf / Pratinjau**'}\n` +
          `• **Saluran:** ${panel.channelId ? (panel.boundMessage ? `<#${panel.channelId}> *(Tertaut)*` : `<#${panel.channelId}>`) : '⚠️ *Belum Ditentukan*'}`,
        inline: true,
      },
      {
        name: '⚙️ Konfigurasi Peran',
        value:
          `• **Tampilan:** ${modeLabels[panel.mode] || panel.mode}\n` +
          `• **Aturan:** ${typeLabels[panel.type] || panel.type}\n` +
          `• **Total Role:** **${panel.roles.length}** / 25 role`,
        inline: true,
      },
      {
        name: '🎨 Visual & Notifikasi',
        value:
          `• **Warna Embed:** \`${panel.color || '#5865F2'}\`\n` +
          `• **Media:** ${panel.imageUrl ? '🖼️ Banner' : (panel.thumbnailUrl ? '🔲 Custom Thumb' : '✖️ Standar')}\n` +
          `• **Notif DM:** ${panel.dmNotify ? '🔔 Aktif' : '🔕 Nonaktif'}`,
        inline: true,
      }
    );

  if (panel.requiredRoles?.length > 0 || panel.blacklistedRoles?.length > 0) {
    const reqStr = panel.requiredRoles?.length ? `• **Wajib:** ${panel.requiredRoles.map((id) => `<@&${id}>`).join(', ')}` : '';
    const blackStr = panel.blacklistedRoles?.length ? `• **Dilarang:** ${panel.blacklistedRoles.map((id) => `<@&${id}>`).join(', ')}` : '';
    studioEmbed.addFields({
      name: '🛡️ Syarat & Pembatasan Role:',
      value: [reqStr, blackStr].filter(Boolean).join('\n') || 'Tidak ada',
      inline: false,
    });
  }

  if (guild) {
    const icon = guild.iconURL?.({ dynamic: true });
    if (icon) {
      studioEmbed.setThumbnail(icon);
    }
  }

  // List role yang sudah terdaftar
  if (panel.roles.length > 0) {
    const listFormatted = panel.roles
      .map((r, i) => {
        const emojiInfo = parseAndResolveEmoji(r.emoji, guild);
        return `**${i + 1}.** ${emojiInfo.display} <@&${r.roleId}> (**${r.roleName}**) \`[${r.style || 'Blurple'}]\``;
      })
      .join('\n');
    studioEmbed.addFields({
      name: `📋 Daftar Role Terdaftar (${panel.roles.length}/25):`,
      value: listFormatted.length > 1024 ? listFormatted.substring(0, 1020) + '...' : listFormatted,
      inline: false,
    });
  } else {
    studioEmbed.addFields({
      name: '📋 Daftar Role Terdaftar (0/25):',
      value: '*(Belum ada role yang didaftarkan. Pilih opsi **➕ Tambah Role Baru** pada dropdown di bawah).*',
      inline: false,
    });
  }

  // Menu Dropdown Rapi untuk Seluruh Aksi Setup Studio
  const setupOptions = [
    {
      label: 'Tambah Role Baru',
      value: 'add_role',
      description: `Tambahkan role baru ke panel (Saat ini: ${panel.roles.length}/25)`,
      emoji: '➕',
    },
    {
      label: 'Edit Role Terdaftar',
      value: 'edit_role',
      description: panel.roles.length > 0
        ? `Ubah emoji, nama, atau gaya dari ${panel.roles.length} role`
        : 'Belum ada role terdaftar untuk diedit',
      emoji: '✏️',
    },
    {
      label: 'Hapus Role dari Panel',
      value: 'rem_role',
      description: panel.roles.length > 0
        ? `Hapus salah satu role dari daftar panel`
        : 'Belum ada role terdaftar untuk dihapus',
      emoji: '➖',
    },
    {
      label: 'Ubah Saluran Tujuan',
      value: 'channel',
      description: panel.channelId
        ? `Saluran saat ini: #${guild?.channels?.cache?.get(panel.channelId)?.name || panel.channelId}`
        : 'Tentukan saluran teks tempat panel akan dipasang',
      emoji: '📢',
    },
    {
      label: 'Judul, Deskripsi & Warna Embed',
      value: 'cfg',
      description: `Ubah teks judul, instruksi, dan warna (${panel.color || '#5865F2'})`,
      emoji: '🎨',
    },
    {
      label: `Ganti Mode Tampilan (${panel.mode === 'button' ? 'Tombol' : panel.mode === 'menu' ? 'Dropdown' : 'Reaksi'})`,
      value: 'mode',
      description: `Beralih ke: ${panel.mode === 'button' ? 'Menu Dropdown' : panel.mode === 'menu' ? 'Reaksi Emoji' : 'Tombol Interaktif'}`,
      emoji: panel.mode === 'button' ? '🔘' : panel.mode === 'menu' ? '🔽' : '✨',
    },
    {
      label: `Ganti Aturan Peran (${panel.type === 'toggle' ? 'Multi-Role' : panel.type === 'unique' ? 'Single-Role' : panel.type === 'verify' ? 'Verifikasi' : 'Lepas Saja'})`,
      value: 'type',
      description: `Beralih ke: ${panel.type === 'toggle' ? 'Single-Role (Eksklusif)' : panel.type === 'unique' ? 'Verifikasi' : panel.type === 'verify' ? 'Lepas Saja' : 'Multi-Role (Bebas)'}`,
      emoji: panel.type === 'toggle' ? '🔁' : panel.type === 'unique' ? '🔒' : panel.type === 'verify' ? '✅' : '🚫',
    },
    {
      label: 'Banner & Thumbnail Media',
      value: 'visual',
      description: (panel.imageUrl || panel.thumbnailUrl)
        ? 'Ubah gambar banner besar atau thumbnail kustom'
        : 'Pasang URL gambar banner besar atau thumbnail kustom',
      emoji: '🖼️',
    },
    {
      label: 'Notifikasi DM, Limit & Pengaturan',
      value: 'extras',
      description: `DM: ${panel.dmNotify ? 'Ya' : 'Tidak'} | Batas: ${panel.maxSelect || 'Bebas'} | Reset: ${panel.allowResetButton !== false ? 'Ya' : 'Tidak'}`,
      emoji: '🔔',
    },
    {
      label: 'Syarat Prasyarat & Blacklist Role',
      value: 'req',
      description: (panel.requiredRoles?.length || panel.blacklistedRoles?.length)
        ? `Syarat: ${panel.requiredRoles?.length || 0} role | Dilarang: ${panel.blacklistedRoles?.length || 0} role`
        : 'Atur batasan siapa yang boleh atau dilarang mengambil role',
      emoji: '🛡️',
    },
    {
      label: isActive ? 'Sinkronkan Perubahan ke Saluran' : 'Pasang Panel ke Saluran',
      value: 'deploy',
      description: isActive
        ? 'Perbarui pesan live di saluran dengan data terbaru'
        : (panel.channelId ? `Publikasikan panel ini ke saluran tujuan` : 'Tentukan saluran tujuan terlebih dahulu'),
      emoji: isActive ? '🔄' : '🚀',
    },
    {
      label: isActive ? 'Hapus Panel dari Server' : 'Batalkan & Hapus Draf',
      value: 'cancel',
      description: isActive
        ? 'Hapus pesan live di Discord dan hapus dari database'
        : 'Batalkan dan hapus draf panel reaction role ini',
      emoji: '🗑️',
    },
  ];

  const setupSelectMenu = new StringSelectMenuBuilder()
    .setCustomId(`rr_setup_menu|${panel.id}`)
    .setPlaceholder('⚙️ Pilih menu konfigurasi & aksi reaction role...')
    .addOptions(setupOptions);

  const setupRow = new ActionRowBuilder().addComponents(setupSelectMenu);

  return {
    studioEmbed,
    previewEmbed,
    components: [setupRow],
  };
}

/**
 * Logika Eksekusi Pemberian / Pelepasan Role yang 100% Bebas Error (Error-Proof)
 * Lengkap dengan Validasi Syarat/Larangan, Batas Maksimal, Notifikasi DM, dan Audit Log
 */
async function assignOrRemoveRole(member, roleId, panel, interaction = null, client = null, method = 'Tombol') {
  if (!member || !member.guild) {
    return { success: false, message: 'Data member server tidak ditemukan.' };
  }

  const guild = member.guild;
  const botMember = guild.members.me;

  // 1. Validasi Hierarki, Izin Bot, dan Kelayakan Role
  const manageCheck = validateRoleManageable(guild, roleId);
  if (!manageCheck.manageable) {
    return {
      success: false,
      message: `⚠️ **Gagal Memberikan Peran:** ${manageCheck.reason}.`,
    };
  }
  const role = manageCheck.role;

  const roleItem = (panel.roles || []).find((r) => r.roleId === roleId);

  // 2. Cek Pembatasan Blacklisted Roles
  if (panel.blacklistedRoles && panel.blacklistedRoles.length > 0) {
    const hasBlacklisted = panel.blacklistedRoles.find((bId) => member.roles.cache.has(bId));
    if (hasBlacklisted) {
      const bRole = guild.roles.cache.get(hasBlacklisted);
      return {
        success: false,
        message: `🚫 **Akses Dibatasi:** Anda tidak dapat mengambil peran ini karena memiliki peran **@${bRole?.name || 'terlarang'}**.`,
      };
    }
  }

  // 3. Cek Syarat Required Roles
  if (panel.requiredRoles && panel.requiredRoles.length > 0) {
    const hasRequired = panel.requiredRoles.some((rId) => member.roles.cache.has(rId));
    if (!hasRequired) {
      const reqNames = panel.requiredRoles
        .map((rId) => (guild.roles.cache.get(rId)?.name ? `@${guild.roles.cache.get(rId).name}` : `<@&${rId}>`))
        .join(' atau ');
      return {
        success: false,
        message: `🛡️ **Syarat Belum Terpenuhi:** Anda harus memiliki minimal salah satu peran berikut terlebih dahulu: **${reqNames}**.`,
      };
    }
  }

  const hasRole = member.roles.cache.has(roleId);
  let actionResult = null;
  let replacedRoles = [];

  try {
    // Mode VERIFY / GIVE_ONLY (Hanya memberi peran permanen, tidak dilepas saat diklik lagi)
    if (panel.type === 'verify' || panel.type === 'give_only') {
      if (hasRole) {
        return {
          success: false,
          action: 'none',
          roleName: role.name,
          message: `ℹ️ Anda sudah memiliki peran **@${role.name}**!`,
        };
      }
      await member.roles.add(roleId);
      actionResult = {
        success: true,
        action: 'added',
        roleName: role.name,
        message: `✅ Peran **@${role.name}** berhasil **diberikan**!`,
      };
    }

    // Mode REMOVE_ONLY (Hanya mencabut peran)
    else if (panel.type === 'remove_only') {
      if (!hasRole) {
        return {
          success: false,
          action: 'none',
          roleName: role.name,
          message: `ℹ️ Anda tidak memiliki peran **@${role.name}** untuk dilepas.`,
        };
      }
      await member.roles.remove(roleId);
      actionResult = {
        success: true,
        action: 'removed',
        roleName: role.name,
        message: `❌ Peran **@${role.name}** berhasil **dilepas**!`,
      };
    }

    // Mode UNIQUE (Single-Role / Seluruh panel adalah eksklusif)
    else if (panel.type === 'unique') {
      if (hasRole) {
        // Toggle lepas jika diklik lagi
        await member.roles.remove(roleId);
        actionResult = {
          success: true,
          action: 'removed',
          roleName: role.name,
          message: `❌ Peran **@${role.name}** berhasil **dilepas**!`,
        };
      } else {
        // Lepas role lain yang berasal dari panel ini
        const otherRoleIds = (panel.roles || [])
          .map((r) => r.roleId)
          .filter((id) => id !== roleId && member.roles.cache.has(id));

        for (const oId of otherRoleIds) {
          const oRole = guild.roles.cache.get(oId);
          if (oRole && oRole.position < botMember.roles.highest.position && !oRole.managed && oRole.id !== guild.id) {
            replacedRoles.push(oRole);
          }
        }

        if (replacedRoles.length > 0) {
          await member.roles.remove(replacedRoles.map((r) => r.id));
        }

        await member.roles.add(roleId);
        const replacedNote =
          replacedRoles.length > 0
            ? ` *(Menggantikan peran @${replacedRoles.map((r) => r.name).join(', ')})*`
            : '';

        actionResult = {
          success: true,
          action: 'added',
          roleName: role.name,
          replacedRoles,
          message: `✅ Peran **@${role.name}** berhasil **diberikan**!${replacedNote}`,
        };
      }
    }

    // Mode TOGGLE / MULTI (Mendukung Grup Eksklusif & Batas Maksimal)
    else {
      if (hasRole) {
        await member.roles.remove(roleId);
        actionResult = {
          success: true,
          action: 'removed',
          roleName: role.name,
          message: `❌ Peran **@${role.name}** berhasil **dilepas**!`,
        };
      } else {
        // 1. Cek apakah role ini termasuk dalam Grup Eksklusif tertentu
        let targetGroup = null;
        if (Array.isArray(panel.exclusiveGroups)) {
          targetGroup = panel.exclusiveGroups.find(
            (g) => (g.roleIds && g.roleIds.includes(roleId)) || (roleItem?.exclusiveGroupId && g.id === roleItem.exclusiveGroupId)
          );
        }
        if (!targetGroup && roleItem?.exclusiveGroupId) {
          targetGroup = {
            id: roleItem.exclusiveGroupId,
            name: 'Grup Eksklusif',
            roleIds: (panel.roles || []).filter((r) => r.exclusiveGroupId === roleItem.exclusiveGroupId).map((r) => r.roleId),
          };
        }

        if (targetGroup && Array.isArray(targetGroup.roleIds)) {
          const groupConflictingIds = targetGroup.roleIds.filter((id) => id !== roleId && member.roles.cache.has(id));
          for (const cId of groupConflictingIds) {
            const cRole = guild.roles.cache.get(cId);
            if (cRole && cRole.position < botMember.roles.highest.position && !cRole.managed && cRole.id !== guild.id) {
              replacedRoles.push(cRole);
            }
          }
          if (replacedRoles.length > 0) {
            await member.roles.remove(replacedRoles.map((r) => r.id));
          }
        }

        // 2. Cek Limit Max Select jika diaktifkan
        if (panel.maxSelect && panel.maxSelect > 0) {
          const currentCount = (panel.roles || []).filter(
            (r) => member.roles.cache.has(r.roleId) && !replacedRoles.some((rr) => rr.id === r.roleId)
          ).length;

          if (currentCount >= panel.maxSelect) {
            return {
              success: false,
              action: 'none',
              message: `⚠️ **Batas Maksimal Tercapai:** Panel ini membatasi maksimal **${panel.maxSelect}** peran secara bersamaan. Lepas salah satu peran Anda terlebih dahulu.`,
            };
          }
        }

        await member.roles.add(roleId);
        const replacedNote =
          replacedRoles.length > 0
            ? ` *(Menggantikan peran @${replacedRoles.map((r) => r.name).join(', ')})*`
            : '';

        actionResult = {
          success: true,
          action: 'added',
          roleName: role.name,
          replacedRoles,
          message: `✅ Peran **@${role.name}** berhasil **diberikan**!${replacedNote}`,
        };
      }
    }

    // Resolusi Custom Message Template jika diatur per role
    if (actionResult && actionResult.action === 'added' && roleItem?.customSuccessMsg) {
      actionResult.message = placeholderEngine.resolve(roleItem.customSuccessMsg, {
        user: member.user,
        member,
        role,
        guild,
        panel,
      });
    } else if (actionResult && actionResult.action === 'removed' && roleItem?.customRemoveMsg) {
      actionResult.message = placeholderEngine.resolve(roleItem.customRemoveMsg, {
        user: member.user,
        member,
        role,
        guild,
        panel,
      });
    }

    // Post-actions: Audit Logging & DM Notification & Active Roles Summary
    if (actionResult && actionResult.success) {
      // Ringkasan peran aktif member saat ini di panel ini
      const activeRoleNames = (panel.roles || [])
        .filter((r) => {
          if (actionResult.action === 'added' && r.roleId === roleId) return true;
          if (actionResult.action === 'removed' && r.roleId === roleId) return false;
          if (replacedRoles.some((rr) => rr.id === r.roleId)) return false;
          return member.roles.cache.has(r.roleId);
        })
        .map((r) => `@${r.label || r.roleName || guild.roles.cache.get(r.roleId)?.name || 'Role'}`);

      const activeStr =
        activeRoleNames.length > 0 ? activeRoleNames.join(', ') : '*(Tidak ada peran aktif)*';

      actionResult.message += `\n📌 **Peran Aktif Anda di Panel Ini:** ${activeStr}`;

      // 1. Catat ke Audit Log Server
      LogManager.logReactionRole(guild, member, role, actionResult.action, panel, method).catch(() => {});

      // 2. Kirim Notifikasi DM jika diaktifkan
      if (panel.dmNotify && member.user) {
        try {
          const isAdd = actionResult.action === 'added';
          const dmEmbed = new EmbedBuilder()
            .setColor(isAdd ? '#10B981' : '#EF4444')
            .setTitle(`🎭 Pembaruan Peran • ${guild.name}`)
            .setDescription(
              isAdd
                ? `Selamat! Anda telah mendapatkan peran **@${role.name}** di server **${guild.name}**.`
                : `Peran **@${role.name}** telah dilepaskan dari akun Anda di server **${guild.name}**.`
            )
            .addFields(
              { name: '📋 Dari Panel', value: panel.title || 'Reaction Roles', inline: true },
              { name: '🎯 Status', value: isAdd ? '✅ Ditambahkan' : '❌ Dicabut', inline: true }
            )
            .setFooter({
              text: `${guild.name} • Pusat Notifikasi Peran Otomatis`,
              iconURL: guild.iconURL?.({ dynamic: true }) || undefined,
            })
            .setTimestamp();

          await member.user.send({ embeds: [dmEmbed] }).catch(() => {});
        } catch (_) {}
      }
    }

    return actionResult;
  } catch (err) {
    console.error(`[ROLE ASSIGN ERROR] Role: ${role?.name || roleId} (${roleId}), User: ${member?.user?.tag}:`, err);
    if (err.code === 50013) {
      return {
        success: false,
        message: '❌ Gagal: Discord menolak izin (Missing Permissions). Pastikan role bot berada di atas role yang ingin dibagikan.',
      };
    }
    return {
      success: false,
      message: '❌ Terjadi kesalahan teknis saat memperbarui role Anda. Silakan coba sesaat lagi.',
    };
  }
}

/**
 * Melakukan audit kesehatan seluruh panel reaction roles di guild
 */
async function auditPanels(guild) {
  if (!guild) return null;
  const panels = getPanelsByGuild(guild.id);
  const botMember = guild.members.me;

  const results = {
    totalPanels: panels.length,
    activePanels: panels.filter((p) => p.status === 'active').length,
    draftPanels: panels.filter((p) => p.status === 'draft').length,
    boundPanels: panels.filter((p) => p.boundMessage).length,
    issues: [],
  };

  for (const panel of panels) {
    // 1. Cek Saluran
    if (panel.channelId && !guild.channels.cache.has(panel.channelId)) {
      results.issues.push({
        panelId: panel.id,
        panelTitle: panel.title,
        type: 'missing_channel',
        message: `Saluran \`${panel.channelId}\` sudah tidak ditemukan di server.`,
      });
    }

    // 2. Cek Role di Panel
    for (const r of panel.roles) {
      const role = guild.roles.cache.get(r.roleId);
      if (!role) {
        results.issues.push({
          panelId: panel.id,
          panelTitle: panel.title,
          roleId: r.roleId,
          roleName: r.roleName,
          type: 'missing_role',
          message: `Role **@${r.roleName}** (\`${r.roleId}\`) sudah dihapus dari server.`,
        });
      } else if (botMember && role.position >= botMember.roles.highest.position) {
        results.issues.push({
          panelId: panel.id,
          panelTitle: panel.title,
          roleId: r.roleId,
          roleName: role.name,
          type: 'hierarchy_warning',
          message: `Role **@${role.name}** berada di atas/sejajar dengan role bot.`,
        });
      }
    }
  }

  return results;
}

/**
 * Membersihkan otomatis role-role mati (yang sudah dihapus dari server) dari semua panel
 */
async function cleanInvalidRoles(guild, client = null) {
  if (!guild) return { cleanedCount: 0, panelsUpdated: 0 };
  const panels = getPanelsByGuild(guild.id);

  let cleanedCount = 0;
  let panelsUpdated = 0;

  for (const panel of panels) {
    const initialCount = panel.roles.length;
    panel.roles = panel.roles.filter((r) => guild.roles.cache.has(r.roleId));
    const removedFromPanel = initialCount - panel.roles.length;

    if (removedFromPanel > 0) {
      cleanedCount += removedFromPanel;
      panelsUpdated++;
      updatePanel(panel.id, { roles: panel.roles });

      if (panel.status === 'active' && panel.messageId) {
        await syncLivePanelMessage(panel.id, guild, client).catch(() => {});
      }
    }
  }

  return { cleanedCount, panelsUpdated };
}

/**
 * Handler saat event roleDelete terjadi di server
 */
async function handleRoleDelete(deletedRole, client = null) {
  if (!deletedRole?.guild) return;
  const guild = deletedRole.guild;
  const panels = getPanelsByGuild(guild.id);

  for (const panel of panels) {
    let changed = false;

    if (panel.roles.some((r) => r.roleId === deletedRole.id)) {
      panel.roles = panel.roles.filter((r) => r.roleId !== deletedRole.id);
      changed = true;
    }

    if (panel.requiredRoles?.includes(deletedRole.id)) {
      panel.requiredRoles = panel.requiredRoles.filter((id) => id !== deletedRole.id);
      changed = true;
    }

    if (panel.blacklistedRoles?.includes(deletedRole.id)) {
      panel.blacklistedRoles = panel.blacklistedRoles.filter((id) => id !== deletedRole.id);
      changed = true;
    }

    if (changed) {
      updatePanel(panel.id, {
        roles: panel.roles,
        requiredRoles: panel.requiredRoles,
        blacklistedRoles: panel.blacklistedRoles,
      });

      if (panel.status === 'active' && panel.messageId) {
        await syncLivePanelMessage(panel.id, guild, client).catch(() => {});
      }
    }
  }
}

/**
 * Menautkan panel ke pesan Discord yang sudah ada
 */
async function attachPanelToMessage(panelId, channel, message, guild = null) {
  const panel = getPanel(panelId);
  if (!panel) return { success: false, reason: 'panel_not_found' };

  panel.channelId = channel.id;
  panel.messageId = message.id;
  panel.boundMessage = true;
  panel.status = 'active';

  const g = guild || channel.guild;

  // Jika pesan dikirim oleh bot, pasang embed dan komponen langsung
  if (message.author.id === channel.client.user.id) {
    const { embed, components } = buildPanelPayload(panel, g);
    await message.edit({ embeds: [embed], components });
  } else {
    // Pesan member lain: mode reaksi emoji
    panel.mode = 'reaction';
    for (const r of panel.roles) {
      try {
        await message.react(r.emojiId || r.emoji).catch(() => {});
      } catch (_) {}
    }
  }

  updatePanel(panelId, {
    channelId: channel.id,
    messageId: message.id,
    boundMessage: true,
    mode: panel.mode,
    status: 'active',
  });

  return { success: true, panel };
}

module.exports = {
  loadReactionRoles,
  saveReactionRoles,
  isPanelMessage,
  getPanel,
  getPanelByMessageId,
  getPanelsByGuild,
  createPanel,
  updatePanel,
  deletePanel,
  duplicatePanel,
  publishPanel,
  unpublishPanel,
  validateRoleManageable,
  syncPanelToPrisma,
  addRoleToPanel,
  editRoleInPanel,
  removeRoleFromPanel,
  syncLivePanelMessage,
  buildPanelPayload,
  buildStudioDashboard,
  assignOrRemoveRole,
  getButtonStyle,
  parseAndResolveEmoji,
  safeColor,
  flushReactionRolesSync,
  auditPanels,
  cleanInvalidRoles,
  handleRoleDelete,
  attachPanelToMessage,
};
