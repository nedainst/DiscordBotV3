const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const { getSuggestionStats } = require('./suggestionManager.js');
const config = require('../config.json');

function generateSuggestionPanel(guildId, guild) {
  const serverConfig = getServerConfig(guildId);
  const hasSeparateVote =
    serverConfig.suggestionFormChannel &&
    serverConfig.suggestionChannel &&
    serverConfig.suggestionFormChannel !== serverConfig.suggestionChannel;

  const defaultDesc =
    `Sampaikan ide pengembangan atau kritik membangun untuk **${guild.name}**.\n` +
    'Pilih kategori di bawah untuk mulai menulis — tersedia opsi **anonim**.' +
    (hasSeparateVote ? `\n\nLihat usulan & voting komunitas di <#${serverConfig.suggestionChannel}>.` : '');

  const embed = new EmbedBuilder()
    .setColor(serverConfig.suggestionColor || '#2B2D31')
    .setAuthor({
      name: guild.name,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(serverConfig.suggestionTitle || 'Kritik & Saran')
    .setDescription(serverConfig.suggestionDesc || defaultDesc)
    .setFooter({
      text: serverConfig.suggestionFooter || 'Setiap masukan ditinjau secara transparan oleh tim staf.',
    });

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('sug_select_category')
    .setPlaceholder('Pilih kategori untuk menulis...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Fitur Bot')
        .setDescription('Usulan fitur baru atau peningkatan bot')
        .setValue('Fitur Bot'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Event & Komunitas')
        .setDescription('Ide kegiatan, turnamen, atau giveaway')
        .setValue('Event'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Channel & Role')
        .setDescription('Penataan saluran teks, voice, atau role')
        .setValue('Server'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Kritik & Keluhan')
        .setDescription('Masukan kenyamanan server (default anonim)')
        .setValue('Kritik & Keluhan'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Website & Media Sosial')
        .setDescription('Saran seputar web atau media sosial')
        .setValue('Website & Sosmed'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Umum')
        .setDescription('Ide atau masukan lainnya')
        .setValue('Umum')
    );

  const actionBtns = [
    new ButtonBuilder()
      .setCustomId('btn_sug_compose')
      .setLabel('Tulis Usulan')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('btn_sug_my_history')
      .setLabel('Usulan Saya')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('btn_sug_public_stats')
      .setLabel('Jelajahi & Statistik')
      .setStyle(ButtonStyle.Secondary),
  ];

  if (hasSeparateVote) {
    actionBtns.push(
      new ButtonBuilder()
        .setLabel('Saluran Voting')
        .setStyle(ButtonStyle.Link)
        .setURL(`https://discord.com/channels/${guildId}/${serverConfig.suggestionChannel}`)
    );
  }

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(selectMenu),
      new ActionRowBuilder().addComponents(actionBtns),
    ],
  };
}

function buildSuggestionDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);
  const stats = getSuggestionStats(guildId);

  const formChannelId = serverConfig.suggestionFormChannel || serverConfig.suggestionChannel;
  const formChannelText = formChannelId ? `<#${formChannelId}>` : '`Belum ditentukan`';
  const voteChannelText = serverConfig.suggestionChannel ? `<#${serverConfig.suggestionChannel}>` : '`Belum ditentukan`';
  const staffChannelText = serverConfig.suggestionStaffChannel
    ? `<#${serverConfig.suggestionStaffChannel}>`
    : '`Belum ditentukan (Langsung Voting Publik)`';

  const isFormConfigured = Boolean(formChannelId);
  const isDeployed = Boolean(isFormConfigured && (serverConfig.suggestionFormMessageId || serverConfig.suggestionMessageId));

  let statusBadge = '🔴 Belum Diatur (Klik Auto-Setup 1-Klik atau pilih channel)';
  if (isDeployed) {
    statusBadge = '🟢 Aktif (Panel Kritik & Saran 3.0 terpasang)';
  } else if (isFormConfigured) {
    statusBadge = '🟡 Siap Dipasang (Klik "Pasang Panel" di bawah)';
  }

  const autoThread = serverConfig.suggestionAutoThread !== false;
  const directVote = Boolean(serverConfig.suggestionDirectVote);
  const allowAnon = serverConfig.suggestionAllowAnonymous !== false;
  const notifyDm = serverConfig.suggestionNotifyAuthor !== false;
  const stickyPanel = serverConfig.suggestionStickyPanel !== false;
  const threshold = serverConfig.suggestionUpvoteThreshold || 5;
  const cooldownSec = serverConfig.suggestionCooldownSec || 30;

  const embed = new EmbedBuilder()
    .setColor(isDeployed ? config.colors.success : (serverConfig.suggestionColor || config.colors.primary))
    .setTitle('💡 Panel Kontrol Kritik & Saran 3.0')
    .setDescription(
      `Kelola sistem aspirasi, voting komunitas, Roadmap visual PNG, dan moderasi saran untuk **${guild.name}**.\n` +
      'Semua fitur utama kini bisa di-toggle **1-klik langsung** tanpa mengetik `Ya/Tidak`!'
    )
    .addFields(
      { name: '📊 Status Panel', value: statusBadge, inline: false },
      { name: '📝 Saluran Panel Form', value: formChannelText, inline: true },
      { name: '🗳️ Saluran Voting Publik', value: voteChannelText, inline: true },
      { name: '🛡️ Saluran Review Staf', value: staffChannelText, inline: true },
      {
        name: '⚙️ Pengaturan Aktif',
        value:
          `• 🧵 Auto-Thread: ${autoThread ? '🟢 ON' : '🔴 OFF'} • ⚡ Alur: ${directVote ? '**Voting Langsung**' : '**Review Staf**'}\n` +
          `• 🕵️ Anonim: ${allowAnon ? '🟢 ON' : '🔴 OFF'} • 📬 DM Author: ${notifyDm ? '🟢 ON' : '🔴 OFF'} • 📌 Sticky: ${stickyPanel ? '🟢 ON' : '🔴 OFF'}\n` +
          `• ⭐ Populer: **${threshold} Upvote** • ⏳ Cooldown: **${cooldownSec} detik**`,
        inline: false,
      },
      {
        name: '📈 Statistik Aspirasi',
        value:
          `Total: **${stats.total}** • ⏳ Review: **${stats.reviewCount}** • 🗳️ Voting: **${stats.votingCount}** • 🟢 Terima: **${stats.acceptedCount}** • 🚀 Rilis: **${stats.implementedCount}**`,
        inline: false,
      }
    )
    .setFooter({ text: `${guild.name} • Tip: Klik "Auto-Setup 1-Klik" untuk langsung membuat channel & pasang panel!` })
    .setTimestamp();

  const formChannelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('sug_cfg_select_form_channel')
    .setPlaceholder('📝 1. Pilih saluran Panel Form dipasang...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);
  if (formChannelId && guild.channels.cache.has(formChannelId)) {
    formChannelSelect.setDefaultChannels(formChannelId);
  }

  const voteChannelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('sug_cfg_select_vote_channel')
    .setPlaceholder('🗳️ 2. Pilih saluran Voting Publik...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);
  if (serverConfig.suggestionChannel && guild.channels.cache.has(serverConfig.suggestionChannel)) {
    voteChannelSelect.setDefaultChannels(serverConfig.suggestionChannel);
  }

  const staffChannelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('sug_cfg_select_staff_channel')
    .setPlaceholder('🛡️ 3. Pilih saluran Review Staf (Opsional)...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);
  if (serverConfig.suggestionStaffChannel && guild.channels.cache.has(serverConfig.suggestionStaffChannel)) {
    staffChannelSelect.setDefaultChannels(serverConfig.suggestionStaffChannel);
  }

  const rowToggles = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sug_cfg_toggle_thread')
      .setLabel(`Thread: ${autoThread ? 'ON' : 'OFF'}`)
      .setStyle(autoThread ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🧵'),
    new ButtonBuilder()
      .setCustomId('sug_cfg_toggle_flow')
      .setLabel(directVote ? 'Langsung Vote' : 'Review Staf')
      .setStyle(directVote ? ButtonStyle.Success : ButtonStyle.Primary)
      .setEmoji(directVote ? '⚡' : '🛡️'),
    new ButtonBuilder()
      .setCustomId('sug_cfg_toggle_anon')
      .setLabel(`Anonim: ${allowAnon ? 'ON' : 'OFF'}`)
      .setStyle(allowAnon ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🕵️'),
    new ButtonBuilder()
      .setCustomId('sug_cfg_toggle_dm')
      .setLabel(`DM: ${notifyDm ? 'ON' : 'OFF'}`)
      .setStyle(notifyDm ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('📬'),
    new ButtonBuilder()
      .setCustomId('sug_cfg_toggle_sticky')
      .setLabel(`Sticky: ${stickyPanel ? 'ON' : 'OFF'}`)
      .setStyle(stickyPanel ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('📌')
  );

  const rowActions = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sug_cfg_autosetup')
      .setLabel('Auto-Setup 1-Klik')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🤖'),
    new ButtonBuilder()
      .setCustomId('sug_cfg_edit_modal')
      .setLabel('Tampilan')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🎨'),
    new ButtonBuilder()
      .setCustomId('sug_cfg_features_modal')
      .setLabel('Batas & CD')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('⏱️'),
    new ButtonBuilder()
      .setCustomId('sug_cfg_deploy')
      .setLabel('Pasang Panel')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('📢')
      .setDisabled(!isFormConfigured),
    new ButtonBuilder()
      .setCustomId('sug_cfg_delete')
      .setLabel('Hapus')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🗑️')
      .setDisabled(!isDeployed)
  );

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(formChannelSelect),
      new ActionRowBuilder().addComponents(voteChannelSelect),
      new ActionRowBuilder().addComponents(staffChannelSelect),
      rowToggles,
      rowActions,
    ],
  };
}

module.exports = {
  generateSuggestionPanel,
  buildSuggestionDashboard,
};
