const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const { tempVoiceChannels } = require('./tempVoiceManager.js');

/**
 * Dashboard Pengaturan Temp Voice (Join-To-Create) Minimalis untuk Admin
 */
function buildVoiceDashboard(guildId, guild, notice = null) {
  const serverConfig = getServerConfig(guildId);

  const hubChannel = serverConfig.tempVoiceMasterChannel
    ? guild.channels.cache.get(serverConfig.tempVoiceMasterChannel)
    : null;
  const catChannel = serverConfig.tempVoiceCategory
    ? guild.channels.cache.get(serverConfig.tempVoiceCategory)
    : null;

  const isEnabled = Boolean(serverConfig.tempVoiceEnabled && hubChannel);
  const hubChanText = hubChannel ? `<#${hubChannel.id}>` : '`Belum ditentukan`';
  const catText = catChannel ? `\`${catChannel.name}\`` : '`Mengikuti kategori Hub`';

  // Hitung room temp voice aktif di server ini
  const activeRooms = [];
  for (const [chanId, data] of tempVoiceChannels.entries()) {
    if (data.guildId !== guildId) continue;
    const ch = guild.channels.cache.get(chanId);
    if (ch) activeRooms.push({ channel: ch, ownerId: data.ownerId });
  }

  let statusLabel = 'Nonaktif — Pilih Channel Hub atau klik Auto-Setup';
  if (isEnabled) {
    statusLabel = 'Aktif — Join-To-Create berjalan';
  } else if (hubChannel) {
    statusLabel = 'Siap Diaktifkan (Status OFF)';
  }

  const defaultLimitText = serverConfig.voiceDefaultLimit > 0 ? `${serverConfig.voiceDefaultLimit} orang` : 'Tanpa batas';
  const defaultBitrateKbps = Math.round((serverConfig.voiceDefaultBitrate || 64000) / 1000);

  const activeListText =
    activeRooms.length > 0
      ? activeRooms
          .slice(0, 8)
          .map((r) => `<#${r.channel.id}> — <@${r.ownerId}> (\`${r.channel.members?.size || 0}/${r.channel.userLimit || '∞'}\`)`)
          .join('\n') + (activeRooms.length > 8 ? `\n*+${activeRooms.length - 8} room lainnya*` : '')
      : '*Belum ada room sementara yang sedang aktif.*';

  const embed = new EmbedBuilder()
    .setColor(isEnabled ? '#22C55E' : '#2B2D31')
    .setAuthor({
      name: `${guild.name} • Temp Voice (Join-To-Create)`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle('Pengaturan Temp Voice Room')
    .setDescription(
      (notice ? `> ${notice}\n\n` : '') +
      'Member yang masuk ke saluran **Hub** otomatis dibuatkan voice room pribadi lengkap dengan Control Deck interaktif dan auto-delete saat kosong.'
    )
    .addFields(
      {
        name: 'Konfigurasi Utama',
        value:
          `**Status:** \`${statusLabel}\`\n` +
          `**Channel Hub:** ${hubChanText}\n` +
          `**Kategori Room:** ${catText}`,
        inline: true,
      },
      {
        name: 'Default Room Baru',
        value:
          `**Format Nama:** \`${serverConfig.voiceDefaultName || 'Room {user}'}\`\n` +
          `**Batas User:** \`${defaultLimitText}\`\n` +
          `**Bitrate:** \`${defaultBitrateKbps} kbps\``,
        inline: true,
      },
      {
        name: `Room Aktif Saat Ini (${activeRooms.length})`,
        value: activeListText,
        inline: false,
      }
    )
    .setFooter({ text: 'Gunakan placeholder {user} pada format nama default (misal: Room {user}).' });

  const rowHub = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('v_cfg_select_hub')
      .setPlaceholder('Pilih Voice Channel Hub (Join-To-Create)...')
      .setChannelTypes(ChannelType.GuildVoice)
      .setMaxValues(1)
  );

  const rowCat = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('v_cfg_select_category')
      .setPlaceholder('Pilih Kategori penempatan room baru...')
      .setChannelTypes(ChannelType.GuildCategory)
      .setMaxValues(1)
  );

  const rowBtns1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('v_cfg_toggle_status')
      .setLabel(serverConfig.tempVoiceEnabled ? 'Matikan Temp Voice' : 'Aktifkan Temp Voice')
      .setStyle(serverConfig.tempVoiceEnabled ? ButtonStyle.Danger : ButtonStyle.Success)
      .setDisabled(!hubChannel),
    new ButtonBuilder()
      .setCustomId('v_cfg_defaults_modal')
      .setLabel('Default Room')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('v_cfg_edit_modal')
      .setLabel('Tampilan Panel')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('v_cfg_auto_setup')
      .setLabel('Auto-Setup 1-Klik')
      .setStyle(ButtonStyle.Success)
  );

  const rowBtns2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('v_cfg_cleanup')
      .setLabel('Bersihkan Room Kosong')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('v_cfg_delete')
      .setLabel('Reset Konfigurasi')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(!serverConfig.tempVoiceMasterChannel && !serverConfig.tempVoiceEnabled)
  );

  return { embed, components: [rowHub, rowCat, rowBtns1, rowBtns2] };
}

module.exports = {
  buildVoiceDashboard,
};
