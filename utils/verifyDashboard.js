const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const config = require('../config.json');

const MODE_LABELS = {
  image: '🖼️ Canvas Image Captcha (Tinggi / Anti-Bot)',
  emoji: '🎯 Emoji Match Picker (Mudah & Ramah Ponsel)',
  math: '➕ Hitungan Matematika (Aritmatika Pintar)',
  text: '🔤 Teks Kode Acak (Alfanumerik)',
  direct: '⚡ 1-Klik Langsung (Tanpa Tantangan)',
  rules: '📜 Persetujuan Rules Interaktif (Wajib Baca & Setuju)',
  manual: '✍️ Review Pendaftaran Staf (Antrean Manual Intake)',
};

const MODE_DESCRIPTIONS = {
  image: 'Member membaca & mengetik kode dari gambar canvas dengan distorsi noise anti-bot.',
  emoji: 'Member mencocokkan simbol tertentu dari tombol emoji dalam 1 kali sentuh.',
  math: 'Member menjawab hitungan matematika dasar acak (+, −, ×).',
  text: 'Member menyalin kode alfanumerik acak 6 karakter.',
  direct: 'Member langsung mendapatkan role hanya dengan 1 kali klik.',
  rules: 'Member wajib membaca lembar peraturan server dan menekan tombol persetujuan.',
  manual: 'Member mengisi formulir pendaftaran, staf meninjau via kartu review sebelum meloloskan.',
};

const CLEAN_MODE_NAMES = {
  image: 'Image Captcha',
  emoji: 'Emoji Match',
  math: 'Hitungan Matematika',
  text: 'Kode Keamanan',
  direct: 'Verifikasi 1-Klik',
  rules: 'Persetujuan Aturan',
  manual: 'Peninjauan Staf',
};

/**
 * Membuat Embed dan Komponen Panel Live Verifikasi (Minimalis, Bersih, Tanpa Gambar Visual)
 */
function generateLivePanel(guildId, guild) {
  const serverConfig = getServerConfig(guildId);
  const currentMode = serverConfig.verifyMode || 'image';
  const btnText = serverConfig.verifyButtonText || 'Verifikasi';
  const minAge = serverConfig.verifyMinAccountAgeDays || 0;

  const defaultDesc =
    `Selamat datang di **${guild.name}**.\n` +
    `Klik tombol **${btnText}** di bawah untuk menyelesaikan verifikasi singkat dan membuka akses seluruh saluran server.`;

  const fields = [
    { name: 'Metode', value: `\`${CLEAN_MODE_NAMES[currentMode] || 'Image Captcha'}\``, inline: true },
    { name: 'Proteksi', value: '`Anti-Bot Aktif`', inline: true },
  ];
  if (minAge > 0) {
    fields.push({ name: 'Syarat Akun', value: `\`Min. ${minAge} hari\``, inline: true });
  }

  const embed = new EmbedBuilder()
    .setColor(serverConfig.verifyColor || '#2B2D31')
    .setAuthor({
      name: guild.name,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle(serverConfig.verifyTitle || 'Verifikasi Member')
    .setDescription(serverConfig.verifyDesc || defaultDesc)
    .addFields(fields)
    .setFooter({
      text: serverConfig.verifyFooter || 'Akses penuh diberikan otomatis setelah verifikasi selesai.',
    });

  if (serverConfig.verifyThumbnail) {
    embed.setThumbnail(serverConfig.verifyThumbnail);
  }
  if (serverConfig.verifyImage) {
    embed.setImage(serverConfig.verifyImage);
  }

  const buttonStyle =
    serverConfig.verifyButtonStyle === 'Primary'
      ? ButtonStyle.Primary
      : serverConfig.verifyButtonStyle === 'Danger'
      ? ButtonStyle.Danger
      : serverConfig.verifyButtonStyle === 'Secondary'
      ? ButtonStyle.Secondary
      : ButtonStyle.Success;

  const verifyBtn = new ButtonBuilder()
    .setCustomId('verify_start_btn')
    .setLabel(btnText)
    .setStyle(buttonStyle);

  if (serverConfig.verifyButtonEmoji) {
    verifyBtn.setEmoji(serverConfig.verifyButtonEmoji);
  }

  const helpBtn = new ButtonBuilder()
    .setCustomId('verify_help_btn')
    .setLabel('Bantuan')
    .setStyle(ButtonStyle.Secondary);

  const row = new ActionRowBuilder().addComponents(verifyBtn, helpBtn);

  return { embed, components: [row], files: [] };
}

/**
 * Membuat Dashboard Pengaturan Panel Verifikasi untuk Admin
 */
function buildVerifyDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);

  const channelText = serverConfig.verifyChannel ? `<#${serverConfig.verifyChannel}>` : '`Belum ditentukan`';
  const roleText = serverConfig.verifyRole ? `<@&${serverConfig.verifyRole}>` : '`Belum ditentukan`';
  const removeRoleText = serverConfig.verifyRemoveRole ? `<@&${serverConfig.verifyRemoveRole}>` : '`Tidak ada (Hanya tambah role)`';
  const logText = serverConfig.logVerifyChannel
    ? `<#${serverConfig.logVerifyChannel}>`
    : serverConfig.logChannel
    ? `<#${serverConfig.logChannel}> _(Fallback Umum)_`
    : '`Belum ditentukan`';

  const currentMode = serverConfig.verifyMode || 'image';
  const modeLabel = MODE_LABELS[currentMode] || MODE_LABELS.image;
  const modeDesc = MODE_DESCRIPTIONS[currentMode] || MODE_DESCRIPTIONS.image;

  const isConfigured = Boolean(serverConfig.verifyChannel && serverConfig.verifyRole);
  const isDeployed = Boolean(isConfigured && serverConfig.verifyMessageId);
  const isLocked = Boolean(serverConfig.hideChannelsEnabled);

  let statusBadge = '🔴 Nonaktif (Pilih Saluran & Role Hadiah di bawah)';
  if (isDeployed) {
    statusBadge = '🟢 Aktif (Panel sedang terpasang di channel)';
  } else if (isConfigured) {
    statusBadge = '🟡 Siap Dipasang (Klik "Pasang / Kirim Ulang" di bawah)';
  }

  const minAgeText = (serverConfig.verifyMinAccountAgeDays || 0) > 0
    ? `🛡️ **${serverConfig.verifyMinAccountAgeDays} Hari**`
    : '⚪ **Nonaktif (0 hari)**';

  const maxAttemptsText = `⚡ **${serverConfig.verifyMaxAttempts || 3}x Percobaan** _(Lockout 5 mnt)_`;
  const dmWelcomeText = serverConfig.verifyDmWelcome ? '🟢 **Aktif (Kirim DM)**' : '⚪ **Nonaktif**';

  const embed = new EmbedBuilder()
    .setColor(isDeployed ? config.colors.success : config.colors.warning)
    .setTitle('⚙️ Panel Kontrol & Pengaturan Verifikasi')
    .setDescription(
      `Kelola sistem verifikasi mutakhir di **${guild.name}**.\n` +
      `Gunakan menu pilihan & tombol di bawah untuk menentukan channel, role hadiah, role unverified yang dicabut, filter keamanan, dan mode verifikasi.`
    )
    .addFields(
      { name: '📊 Status Sistem', value: statusBadge, inline: false },
      { name: '📍 Channel Penempatan', value: channelText, inline: true },
      { name: '🎭 Role Verifikasi (Hadiah)', value: roleText, inline: true },
      { name: '🗑️ Role Unverified (Dicabut)', value: removeRoleText, inline: true },
      { name: '📋 Channel Audit Log', value: logText, inline: true },
      {
        name: '🛡️ Proteksi Anti-Alt & Brute-Force',
        value: `• Usia Akun Min: ${minAgeText}\n• Batas Gagal: ${maxAttemptsText}\n• Sambutan DM: ${dmWelcomeText}`,
        inline: true,
      },
      {
        name: '🔒 Status Sembunyikan Channel',
        value: isLocked
          ? '🟢 **Aktif** — Channel lain disembunyikan untuk member unverified'
          : '⚪ **Nonaktif** — Semua channel saat ini dapat dilihat member unverified',
        inline: false,
      },
      {
        name: '🧩 Mode Verifikasi Aktif',
        value: `**${modeLabel}**\n↳ ${modeDesc}`,
        inline: false,
      },
      {
        name: '📝 Tampilan Teks Saat Ini',
        value:
          `• **Judul:** ${serverConfig.verifyTitle || '_(Default: Verifikasi Keamanan)_'}\n` +
          `• **Teks Tombol:** \`${serverConfig.verifyButtonText || 'Mulai Verifikasi'}\` (${serverConfig.verifyButtonEmoji || '🛡️'})`,
        inline: false,
      }
    )
    .setFooter({ text: 'Pilih saluran & role pada menu dropdown di bawah ini.' })
    .setTimestamp();

  // Baris 1: Dropdown Pilih Channel
  const channelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('verify_cfg_select_channel')
    .setPlaceholder('📍 Pilih saluran tempat panel dipasang...')
    .setChannelTypes(ChannelType.GuildText)
    .setMaxValues(1);

  // Baris 2: Dropdown Pilih Role Verifikasi (Hadiah)
  const roleSelect = new RoleSelectMenuBuilder()
    .setCustomId('verify_cfg_select_role')
    .setPlaceholder('🎭 Pilih role yang akan DIBERIKAN saat verifikasi...')
    .setMaxValues(1);

  // Baris 3: Dropdown Pilih Role Unverified yang Akan Dicabut
  const removeRoleSelect = new RoleSelectMenuBuilder()
    .setCustomId('verify_cfg_select_remove_role')
    .setPlaceholder('🗑️ Pilih role unverified yang akan DICABUT (Opsional)...')
    .setMinValues(0)
    .setMaxValues(1);

  const rowChannel = new ActionRowBuilder().addComponents(channelSelect);
  const rowRole = new ActionRowBuilder().addComponents(roleSelect);
  const rowRemoveRole = new ActionRowBuilder().addComponents(removeRoleSelect);

  // Baris 4: Tombol Pengaturan Tampilan, Mode, Proteksi, & Visibilitas Channel
  const rowBtns1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('verify_cfg_edit_text')
      .setLabel('Edit Teks')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🎨'),
    new ButtonBuilder()
      .setCustomId('verify_cfg_toggle_mode')
      .setLabel('Ganti Mode')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔀'),
    new ButtonBuilder()
      .setCustomId('verify_cfg_sec_modal')
      .setLabel('Proteksi & DM')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🛡️'),
    new ButtonBuilder()
      .setCustomId('verify_cfg_hide_menu')
      .setLabel('Sembunyikan Saluran')
      .setStyle(isLocked ? ButtonStyle.Success : ButtonStyle.Secondary)
      .setEmoji('🔒')
  );

  // Baris 5: Tombol Aksi Deployment, Sinkronisasi, & Deletion
  const rowBtns2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('verify_cfg_deploy')
      .setLabel('Pasang / Kirim Ulang')
      .setStyle(ButtonStyle.Success)
      .setEmoji('📢')
      .setDisabled(!isConfigured),
    new ButtonBuilder()
      .setCustomId('verify_cfg_sync')
      .setLabel('Sinkronkan')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔄')
      .setDisabled(!isDeployed),
    new ButtonBuilder()
      .setCustomId('verify_cfg_delete')
      .setLabel('Hapus & Matikan')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🗑️')
      .setDisabled(!isDeployed)
  );

  return { embed, components: [rowChannel, rowRole, rowRemoveRole, rowBtns1, rowBtns2] };
}

/**
 * Membuat Dashboard Pengaturan Sembunyikan Channel & Pengecualian
 */
function buildHideChannelsDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);

  const isLocked = Boolean(serverConfig.hideChannelsEnabled);
  const verifyRoleText = serverConfig.verifyRole ? `<@&${serverConfig.verifyRole}>` : '`Belum ditentukan`';
  const verifyChannelText = serverConfig.verifyChannel ? `<#${serverConfig.verifyChannel}>` : '`Belum ditentukan`';

  // Kumpulkan channel pengecualian
  const exemptList = (serverConfig.exemptChannels || []).filter((id) => id !== serverConfig.verifyChannel);
  let exemptDisplay = `• ${verifyChannelText} _(Wajib terlihat untuk tempat verifikasi)_`;
  if (exemptList.length > 0) {
    exemptDisplay += '\n' + exemptList.map((id) => `• <#${id}>`).join('\n');
  }

  const embed = new EmbedBuilder()
    .setColor(isLocked ? config.colors.success : config.colors.warning)
    .setTitle('🔒 Pengaturan Visibilitas Saluran (Hide Unverified)')
    .setDescription(
      `Atur proteksi saluran agar member yang **belum terverifikasi** (@everyone) tidak dapat melihat teks chat, voice chat, atau kategori lainnya di server.\n\n` +
      `Member unverified **hanya akan melihat Saluran Pengecualian** di bawah ini. Semua saluran lainnya akan otomatis **disembunyikan** hingga mereka terverifikasi!`
    )
    .addFields(
      {
        name: '📊 Status Proteksi Saluran',
        value: isLocked
          ? '🟢 **Aktif** — Channel lain disembunyikan untuk member unverified'
          : '🔴 **Nonaktif** — Semua channel saat ini masih bisa dilihat oleh siapapun',
        inline: false,
      },
      { name: '🎭 Role Akses Penuh', value: verifyRoleText, inline: true },
      { name: '📍 Channel Verifikasi', value: verifyChannelText, inline: true },
      {
        name: `👁️ Saluran Pengecualian (${(serverConfig.exemptChannels || []).length + (serverConfig.verifyChannel ? 1 : 0)} channel tetap terlihat):`,
        value: exemptDisplay,
        inline: false,
      }
    )
    .setFooter({ text: 'Pilih saluran pengecualian di bawah, lalu klik Terapkan Sembunyikan Saluran.' })
    .setTimestamp();

  // Dropdown Multi-Select Channel Pengecualian
  const availableCount = guild.channels.cache.filter((c) => c.isTextBased() || c.isVoiceBased()).size || 1;
  const maxAllowed = Math.min(25, availableCount);

  const exemptSelect = new ChannelSelectMenuBuilder()
    .setCustomId('verify_cfg_select_exempt_channels')
    .setPlaceholder('👁️ Pilih channel yang TETAP DILIHAT oleh unverified...')
    .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice)
    .setMinValues(0)
    .setMaxValues(maxAllowed);

  const rowSelect = new ActionRowBuilder().addComponents(exemptSelect);

  // Tombol Aksi
  const rowBtns = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('verify_cfg_apply_lockdown')
      .setLabel('Terapkan Sembunyikan Saluran')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🔒')
      .setDisabled(!serverConfig.verifyRole),
    new ButtonBuilder()
      .setCustomId('verify_cfg_unlock_all')
      .setLabel('Buka Semua (Reset Izin)')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🔓')
      .setDisabled(!isLocked),
    new ButtonBuilder()
      .setCustomId('verify_cfg_back_to_main')
      .setLabel('Kembali')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('⬅️')
  );

  return { embed, components: [rowSelect, rowBtns] };
}

module.exports = {
  MODE_LABELS,
  MODE_DESCRIPTIONS,
  CLEAN_MODE_NAMES,
  generateLivePanel,
  buildVerifyDashboard,
  buildHideChannelsDashboard,
};
