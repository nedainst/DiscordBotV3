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

  const embed = new EmbedBuilder()
    .setColor(serverConfig.suggestionColor || config.colors?.accent || config.colors?.primary || '#5865F2')
    .setTitle(serverConfig.suggestionTitle || '💡 Kotak Kritik, Saran & Ide Server')
    .setDescription(
      serverConfig.suggestionDesc ||
      `Punya ide kreatif atau kritik membangun untuk kemajuan server **${guild.name}**?\n` +
      `Ingin menyarankan fitur bot baru, event komunitas, perbaikan saluran, atau keluhan lainnya?\n\n` +
      `Pilih kategori pada menu dropdown di bawah ini untuk mengisi **Formulir Kritik & Saran**. ` +
      `Anda juga dapat mengirimkan masukan secara **Anonim** jika diinginkan!\n\n` +
      `Setiap masukan yang masuk akan diproses secara transparan demi kenyamanan bersama.`
    )
    .setThumbnail(guild.iconURL({ dynamic: true }))
    .setFooter({ text: serverConfig.suggestionFooter || 'Suara dan masukan Anda sangat berharga bagi komunitas kami.' })
    .setTimestamp();

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('sug_select_category')
    .setPlaceholder('📝 Pilih Kategori Kritik / Saran...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Fitur Bot')
        .setDescription('Saran mengenai penambahan atau perbaikan fitur bot')
        .setValue('Fitur Bot')
        .setEmoji('🤖'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Event & Kegiatan')
        .setDescription('Ide turnamen, giveaway, atau kegiatan komunitas')
        .setValue('Event')
        .setEmoji('🎉'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Saluran & Peran (Role)')
        .setDescription('Saran penambahan text/voice channel atau role baru')
        .setValue('Server')
        .setEmoji('📁'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Kritik & Keluhan Server')
        .setDescription('Kritik membangun, privasi, atau kenyamanan server (Opsi Anonim)')
        .setValue('Kritik & Keluhan')
        .setEmoji('⚠️'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Website & Media Sosial')
        .setDescription('Saran terkait web, branding, dan sosial media server')
        .setValue('Website & Sosmed')
        .setEmoji('🌐'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Saran Umum / Lainnya')
        .setDescription('Saran atau masukan umum di luar kategori di atas')
        .setValue('Umum')
        .setEmoji('💡')
    );

  const rowMenu = new ActionRowBuilder().addComponents(selectMenu);

  const rowButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('btn_sug_quick_create')
      .setLabel('Buat Usulan')
      .setStyle(ButtonStyle.Success)
      .setEmoji('💡'),
    new ButtonBuilder()
      .setCustomId('btn_sug_my_history')
      .setLabel('Usulan Saya')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('📜'),
    new ButtonBuilder()
      .setCustomId('btn_sug_public_stats')
      .setLabel('Top Ide & Statistik')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('📊')
  );

  return { embed, components: [rowMenu, rowButtons] };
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
  const staffRoleText = serverConfig.suggestionStaffRole
    ? `<@&${serverConfig.suggestionStaffRole}>`
    : '`Admin & Manage Guild`';

  const isFormConfigured = Boolean(formChannelId);
  const isDeployed = Boolean(isFormConfigured && (serverConfig.suggestionFormMessageId || serverConfig.suggestionMessageId));

  let statusBadge = '🔴 Belum Diatur (Pilih Saluran Form di bawah)';
  if (isDeployed) {
    statusBadge = '🟢 Aktif (Panel Formulir terpasang di saluran)';
  } else if (isFormConfigured) {
    statusBadge = '🟡 Siap Dipasang (Klik "Pasang Form" di bawah)';
  }

  const autoThreadText = serverConfig.suggestionAutoThread !== false ? '🟢 Aktif' : '🔴 Nonaktif';
  const flowModeText = serverConfig.suggestionDirectVote ? '⚡ Langsung Voting Publik' : '🛡️ Review Staf Dulu';
  const anonText = serverConfig.suggestionAllowAnonymous !== false ? '🟢 Diizinkan' : '🔴 Dilarang';
  const notifyText = serverConfig.suggestionNotifyAuthor !== false ? '🟢 Aktif' : '🔴 Nonaktif';
  const thresholdText = `${serverConfig.suggestionUpvoteThreshold || 5} Upvote`;

  const embed = new EmbedBuilder()
    .setColor(isDeployed ? config.colors.success : (serverConfig.suggestionColor || config.colors.primary))
    .setTitle('💡 Panel Kontrol & Setup Kritik & Saran Pro')
    .setDescription(
      `Kelola sistem pengumpulan kritik, ide, voting komunitas, dan moderasi saran untuk server **${guild.name}**.\n` +
      `Sistem mendukung **Mode Anonim**, **Auto-Thread Diskusi**, **Notifikasi DM Otomatis**, dan **Alur Review Staf**.`
    )
    .addFields(
      { name: '📊 Status Panel Form', value: statusBadge, inline: false },
      { name: '📝 Saluran Panel Form', value: formChannelText, inline: true },
      { name: '🗳️ Saluran Voting Publik', value: voteChannelText, inline: true },
      { name: '🛡️ Saluran Review Staf', value: staffChannelText, inline: true },
      { name: '👑 Role Staf Pengelola', value: staffRoleText, inline: true },
      { name: '🧵 Auto-Thread Diskusi', value: autoThreadText, inline: true },
      { name: '🔄 Alur Pemrosesan', value: flowModeText, inline: true },
      { name: '🕵️ Opsi Pengusul Anonim', value: anonText, inline: true },
      { name: '📬 Notifikasi DM Author', value: notifyText, inline: true },
      { name: '⭐ Batas Bintang Populer', value: thresholdText, inline: true },
      {
        name: '📈 Statistik Saran Server',
        value:
          `• Total Masuk: **${stats.total}**\n` +
          `• Menunggu Review: **${stats.reviewCount}** | Voting Aktif: **${stats.votingCount}**\n` +
          `• Diterima: **${stats.acceptedCount}** | Rilis: **${stats.implementedCount}** | Ditolak: **${stats.rejectedCount}**`,
        inline: false,
      }
    )
    .setFooter({ text: `${guild.name} • Manajemen Saran & Kritik` })
    .setTimestamp();

  // Menu 1: Saluran Form Saran
  const formChannelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('sug_cfg_select_form_channel')
    .setPlaceholder('📝 1. Pilih saluran Panel Formulir dipasang...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);

  if (formChannelId && guild.channels.cache.has(formChannelId)) {
    formChannelSelect.setDefaultChannels(formChannelId);
  }

  // Menu 2: Saluran Voting Publik
  const voteChannelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('sug_cfg_select_vote_channel')
    .setPlaceholder('🗳️ 2. Pilih saluran untuk Voting Publik...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);

  if (serverConfig.suggestionChannel && guild.channels.cache.has(serverConfig.suggestionChannel)) {
    voteChannelSelect.setDefaultChannels(serverConfig.suggestionChannel);
  }

  // Menu 3: Saluran Review Staff
  const staffChannelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('sug_cfg_select_staff_channel')
    .setPlaceholder('🛡️ 3. Pilih saluran khusus Review Staf (Opsional)...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);

  if (serverConfig.suggestionStaffChannel && guild.channels.cache.has(serverConfig.suggestionStaffChannel)) {
    staffChannelSelect.setDefaultChannels(serverConfig.suggestionStaffChannel);
  }

  const rowFormChannel = new ActionRowBuilder().addComponents(formChannelSelect);
  const rowVoteChannel = new ActionRowBuilder().addComponents(voteChannelSelect);
  const rowStaffChannel = new ActionRowBuilder().addComponents(staffChannelSelect);

  const rowButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('sug_cfg_edit_modal')
      .setLabel('Edit Tampilan')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🎨'),
    new ButtonBuilder()
      .setCustomId('sug_cfg_features_modal')
      .setLabel('Atur Fitur & Toggle')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('⚙️'),
    new ButtonBuilder()
      .setCustomId('sug_cfg_deploy')
      .setLabel('Pasang Form')
      .setStyle(ButtonStyle.Success)
      .setEmoji('📢')
      .setDisabled(!isFormConfigured),
    new ButtonBuilder()
      .setCustomId('sug_cfg_delete')
      .setLabel('Hapus Form')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🗑️')
      .setDisabled(!isDeployed)
  );

  return {
    embed,
    components: [rowFormChannel, rowVoteChannel, rowStaffChannel, rowButtons],
  };
}

module.exports = {
  generateSuggestionPanel,
  buildSuggestionDashboard,
};
