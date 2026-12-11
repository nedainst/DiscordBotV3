const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const config = require('../config.json');

/**
 * Membuat Dashboard Pengaturan Voice Chat Pribadi untuk Admin
 */
function buildVoiceDashboard(guildId, guild) {
  const serverConfig = getServerConfig(guildId);

  const isEnabled = Boolean(serverConfig.tempVoiceEnabled && serverConfig.tempVoiceMasterChannel);
  const hubChanText = serverConfig.tempVoiceMasterChannel ? `<#${serverConfig.tempVoiceMasterChannel}>` : '`Belum ditentukan`';
  const catText = serverConfig.tempVoiceCategory ? `<#${serverConfig.tempVoiceCategory}>` : '`Mengikuti letak Hub`';

  let statusBadge = '🔴 Nonaktif (Hub belum ditentukan)';
  if (isEnabled) {
    statusBadge = '🟢 Aktif — Sistem Join-To-Create Siap Digunakan!';
  } else if (serverConfig.tempVoiceMasterChannel) {
    statusBadge = '🟡 Siap Diaktifkan (Status masih OFF)';
  }

  const embed = new EmbedBuilder()
    .setColor(isEnabled ? config.colors.success : config.colors.warning)
    .setTitle('🎙️ Panel Kontrol Voice Chat Pribadi (Join-To-Create)')
    .setDescription(
      `Kelola sistem pembuatan voice chat sementara otomatis untuk **${guild.name}**.\n\n` +
      `**Cara Kerja Sistem:**\n` +
      `1. Member mengklik/bergabung ke channel Hub (misal: \`➕ Buat Voice\`).\n` +
      `2. Bot **otomatis membuat voice channel baru** dan langsung memindahkan member ke room tersebut.\n` +
      `3. Pembuat room memiliki kontrol penuh untuk **mengunci room**, **mengatur batas pengguna**, atau **mengubah nama**.\n` +
      `4. **Auto-Delete:** Room tersebut akan **langsung otomatis dihapus** saat seluruh orang telah keluar!`
    )
    .addFields(
      { name: '📊 Status Sistem', value: statusBadge, inline: false },
      { name: '📍 Channel Hub (Klik untuk Buat)', value: hubChanText, inline: true },
      { name: '📂 Kategori Penempatan Room', value: catText, inline: true }
    )
    .setFooter({ text: 'Klik "Buat Otomatis" untuk memasang kategori & channel hub instan.' })
    .setTimestamp();

  // Dropdown Pilih Channel Hub Voice
  const hubSelect = new ChannelSelectMenuBuilder()
    .setCustomId('v_cfg_select_hub')
    .setPlaceholder('➕ Pilih channel Voice yang dijadikan Hub Pembuat Room...')
    .setChannelTypes(ChannelType.GuildVoice)
    .setMaxValues(1);

  // Dropdown Pilih Kategori
  const catSelect = new ChannelSelectMenuBuilder()
    .setCustomId('v_cfg_select_category')
    .setPlaceholder('📂 Pilih Kategori tempat room-room baru akan ditaruh...')
    .setChannelTypes(ChannelType.GuildCategory)
    .setMaxValues(1);

  const rowHub = new ActionRowBuilder().addComponents(hubSelect);
  const rowCat = new ActionRowBuilder().addComponents(catSelect);

  const rowBtns = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('v_cfg_edit_modal')
      .setLabel('Edit Teks & Warna')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('🎨'),
    new ButtonBuilder()
      .setCustomId('v_cfg_auto_setup')
      .setLabel('Buat Otomatis (Instan 1-Klik)')
      .setStyle(ButtonStyle.Success)
      .setEmoji('⚡'),
    new ButtonBuilder()
      .setCustomId('v_cfg_toggle_status')
      .setLabel(`Status: ${serverConfig.tempVoiceEnabled ? 'ON' : 'OFF'}`)
      .setStyle(serverConfig.tempVoiceEnabled ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setEmoji(serverConfig.tempVoiceEnabled ? '🟢' : '🔴')
      .setDisabled(!serverConfig.tempVoiceMasterChannel),
    new ButtonBuilder()
      .setCustomId('v_cfg_delete')
      .setLabel('Matikan & Reset')
      .setStyle(ButtonStyle.Danger)
      .setEmoji('🗑️')
      .setDisabled(!serverConfig.tempVoiceMasterChannel && !serverConfig.tempVoiceEnabled)
  );

  return { embed, components: [rowHub, rowCat, rowBtns] };
}

module.exports = {
  buildVoiceDashboard,
};
