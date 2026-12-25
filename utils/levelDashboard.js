const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const config = require('../config.json');

const CHANNEL_MODE_LABELS = {
  current: '💬 Saluran Tempat Pesan Dikirim (Current Channel)',
  channel: '📢 Saluran Pengumuman Khusus',
  dm: '📩 Pesan Langsung (Direct Message / DM)',
  none: '🔕 Hening (Tanpa Notifikasi)',
};

const CARD_MODE_LABELS = {
  card: '🖼️ Kartu Canvas Modern (Gambar Grafis Mewah)',
  embed: '🌟 Discord Rich Embed (Thumbnail & Aksen)',
  text: '📝 Pesan Teks Sederhana',
};

/**
 * Membangun Panel Kontrol & Dashboard Setup Leveling Interaktif
 * @param {string} guildId
 * @param {import('discord.js').Guild} guild
 */
function buildLevelDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);

  const isEnabled = Boolean(serverConfig.levelingEnabled);
  const statusStr = isEnabled ? '🟢 **Sistem Aktif**' : '🔴 **Sistem Nonaktif**';

  const chanMode = serverConfig.levelingChannelMode || 'current';
  const chanModeStr = CHANNEL_MODE_LABELS[chanMode] || CHANNEL_MODE_LABELS.current;

  const targetChannelStr = serverConfig.levelingChannel
    ? `<#${serverConfig.levelingChannel}>`
    : '`Belum ditentukan`';

  const cardMode = serverConfig.levelingCardMode || 'card';
  const cardModeStr = CARD_MODE_LABELS[cardMode] || CARD_MODE_LABELS.card;

  const voiceEnabled = serverConfig.levelingVoiceEnabled !== false;
  const voiceStr = voiceEnabled
    ? `🟢 Aktif (\`${serverConfig.levelingVoiceXpPerMin || 10} XP / menit\`)`
    : '🔴 Nonaktif';

  const minXp = serverConfig.levelingMinXp || 15;
  const maxXp = serverConfig.levelingMaxXp || 25;
  const cdSec = serverConfig.levelingCooldownSec || 60;
  const globalMult = parseFloat(serverConfig.levelingGlobalMultiplier) || 1;
  const isDoubleXp = globalMult >= 2;
  const xpConfigStr =
    `• **Rentang XP Pesan:** \`${minXp} - ${maxXp} XP / pesan\`\n` +
    `• **Cooldown Anti-Spam:** \`${cdSec} detik\`\n` +
    `• **Voice Chat XP:** ${voiceStr}\n` +
    `• **Event Global Multiplier:** ${isDoubleXp ? '⚡ **2x XP AKTIF (Event Bonus)**' : '1x (Normal)'}`;

  // Format Role Rewards
  const roleRewards = serverConfig.levelingRoleRewards || {};
  const rewardEntries = Object.entries(roleRewards).sort(([a], [b]) => parseInt(a, 10) - parseInt(b, 10));
  let rewardsStr = '*(Belum ada role reward diatur)*';
  if (rewardEntries.length > 0) {
    rewardsStr = rewardEntries
      .map(([lvl, roleId]) => `• **Level ${lvl}:** <@&${roleId}>`)
      .slice(0, 8)
      .join('\n');
    if (rewardEntries.length > 8) {
      rewardsStr += `\n*...dan ${rewardEntries.length - 8} role reward lainnya.*`;
    }
  }

  // Format Multipliers
  const multipliers = serverConfig.levelingMultipliers || {};
  const multEntries = Object.entries(multipliers);
  let multStr = '*(Tidak ada booster multiplier aktif)*';
  if (multEntries.length > 0) {
    multStr = multEntries.map(([rId, val]) => `• <@&${rId}> ➔ **${val}x XP**`).join('\n');
  }

  // Format Exempt Channels & Roles
  const exemptChans = (serverConfig.levelingExemptChannels || []).map((id) => `<#${id}>`);
  const exemptRoles = (serverConfig.levelingExemptRoles || []).map((id) => `<@&${id}>`);
  const exemptStr =
    `• **Saluran:** ${exemptChans.length > 0 ? exemptChans.join(', ') : '*(Semua saluran aktif)*'}\n` +
    `• **Peran:** ${exemptRoles.length > 0 ? exemptRoles.join(', ') : '*(Semua member dapat XP)*'}`;

  const embed = new EmbedBuilder()
    .setColor(isEnabled ? config.colors.primary || '#5865F2' : '#64748b')
    .setTitle('🏆 Panel Kontrol & Pengaturan Sistem Leveling')
    .setDescription(
      `Kelola sistem leveling, perolehan XP chat & suara, hadiah role otomatis, serta kartu rank interaktif untuk **${guild.name}**.\n\n` +
      `Gunakan menu pilihan dan tombol di bawah ini untuk mengonfigurasi sistem dengan mudah.`
    )
    .addFields(
      {
        name: '⚙️ Status & Saluran Pengumuman',
        value:
          `• **Status Utama:** ${statusStr}\n` +
          `• **Mode Pengumuman:** ${chanModeStr}\n` +
          `• **Saluran Khusus:** ${targetChannelStr}\n` +
          `• **Format Tampilan:** ${cardModeStr}`,
        inline: false,
      },
      {
        name: '⚡ Parameter & Perolehan XP',
        value: xpConfigStr,
        inline: false,
      },
      {
        name: '🎁 Hadiah Role Otomatis (Role Rewards)',
        value: rewardsStr,
        inline: true,
      },
      {
        name: '🚀 Role Booster Multiplier',
        value: multStr,
        inline: true,
      },
      {
        name: '🛡️ Saluran & Peran Dikecualikan (Exempt)',
        value: exemptStr,
        inline: false,
      },
      {
        name: '💬 Tampilan Pesan & Embed Level Up',
        value:
          `• **Judul Embed:** \`${serverConfig.levelingTitle || '🎉 LEVEL UP! {tier_emoji} Level {level}'}\`\n` +
          `• **Pesan/Deskripsi:** >>> ${serverConfig.levelingMessage || 'Selamat {user}! Kamu berhasil naik ke **Level {level}**! 🎉'}\n` +
          `• **Footer Embed:** \`${serverConfig.levelingFooter || '{guild} • Tingkatkan terus aktivitasmu!'}\`\n` +
          `• **Warna Embed:** \`${serverConfig.levelingColor || 'Otomatis (Rank Tier)'}\``,
        inline: false,
      }
    )
    .setFooter({ text: `${guild.name} • Pusat Manajemen Leveling Terpadu` })
    .setTimestamp();

  // Components:
  // Row 1: StringSelectMenu Navigasi Menu Pengaturan Cepat
  const menuSelect = new StringSelectMenuBuilder()
    .setCustomId('level_setup_menu')
    .setPlaceholder('⚙️ Pilih Konfigurasi yang Ingin Diubah...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Mode Saluran Pengumuman')
        .setValue('cfg_announce_mode')
        .setDescription('Ubah tujuan pesan level up (Current, Khusus, DM, Hening)')
        .setEmoji('📢'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Mode Tampilan (Kartu/Embed/Teks)')
        .setValue('cfg_card_mode')
        .setDescription('Pilih antara Kartu Canvas Mewah, Rich Embed, atau Teks')
        .setEmoji('🎨'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Kelola Hadiah Role (Rewards)')
        .setValue('cfg_rewards')
        .setDescription('Atur role otomatis saat member mencapai level tertentu')
        .setEmoji('🎁'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Kelola Role Multiplier (XP Boost)')
        .setValue('cfg_multipliers')
        .setDescription('Berikan bonus 1.5x / 2.0x XP untuk Server Booster / VIP')
        .setEmoji('⚡'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Kelola Pengecualian (Exempt)')
        .setValue('cfg_exempt')
        .setDescription('Kecualikan channel bot/spam atau role dari perolehan XP')
        .setEmoji('🛡️'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Atur Rentang XP & Cooldown')
        .setValue('cfg_xp_numbers')
        .setDescription('Sesuaikan minimal/maksimal XP dan interval cooldown')
        .setEmoji('⏱️'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Reset Leaderboard Server')
        .setValue('cfg_reset_leaderboard')
        .setDescription('Reset seluruh data XP server (Dengan konfirmasi aman)')
        .setEmoji('⚠️')
    );

  // Row 2: Channel Select Menu Khusus untuk Saluran Pengumuman
  const channelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('level_sel_channel')
    .setPlaceholder('📢 Pilih Saluran Pengumuman Kenaikan Level...')
    .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement);

  // Row 3: Action Buttons
  const btnRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('btn_level_toggle')
      .setLabel(isEnabled ? 'Nonaktifkan Leveling' : 'Aktifkan Leveling')
      .setStyle(isEnabled ? ButtonStyle.Danger : ButtonStyle.Success)
      .setEmoji(isEnabled ? '🔴' : '🟢'),
    new ButtonBuilder()
      .setCustomId('btn_level_voice_toggle')
      .setLabel(voiceEnabled ? 'Voice XP: ON' : 'Voice XP: OFF')
      .setStyle(voiceEnabled ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji('🎙️'),
    new ButtonBuilder()
      .setCustomId('btn_level_msg_modal')
      .setLabel('Edit Teks & Embed')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('💬'),
    new ButtonBuilder()
      .setCustomId('btn_level_add_reward')
      .setLabel('Tambah Role Hadiah')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🎁'),
    new ButtonBuilder()
      .setCustomId('btn_level_test')
      .setLabel('Uji Coba')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🧪')
  );

  // Row 4: Event 2x XP Toggle
  const btnRow2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('btn_level_double_xp')
      .setLabel(isDoubleXp ? 'Event 2x XP: ON ⚡' : 'Aktifkan Event 2x XP ⚡')
      .setStyle(isDoubleXp ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('⚡')
  );

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(menuSelect),
      new ActionRowBuilder().addComponents(channelSelect),
      btnRow,
      btnRow2,
    ],
  };
}

module.exports = {
  buildLevelDashboard,
  CHANNEL_MODE_LABELS,
  CARD_MODE_LABELS,
};
