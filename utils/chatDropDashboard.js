const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');

function buildChatDropDashboard(guildId, guild) {
  const cfg = getServerConfig(guildId);
  const enabled = Boolean(cfg.chatDropEnabled);
  const interval = cfg.chatDropInterval || 35;
  const cooldownSec = cfg.chatDropCooldownSec || 600;
  const cooldownMin = Math.round(cooldownSec / 60);
  const channels = Array.isArray(cfg.chatDropChannels) ? cfg.chatDropChannels : [];

  const channelsText =
    channels.length > 0
      ? channels.map((id) => `<#${id}>`).join(', ')
      : '🌐 **Semua channel teks aktif** *(kecuali Trap & Saran)*';

  const embed = new EmbedBuilder()
    .setColor(enabled ? '#10B981' : '#6B7280')
    .setTitle(`🎁 Panel Pengaturan Random Chat Drop • ${guild.name}`)
    .setDescription(
      'Atur event **Peti Harta Karun Acak** (5 Tier hingga Mythic Jackpot + mode Fastest, Party 5 Orang, & Key Challenge) dengan mudah di bawah ini.'
    )
    .addFields(
      {
        name: '📊 Status Event',
        value: enabled ? '🟢 **AKTIF**' : '🔴 **NONAKTIF**',
        inline: true,
      },
      {
        name: '💬 Interval Pesan',
        value: `Setiap **${interval} pesan**`,
        inline: true,
      },
      {
        name: '⏳ Cooldown Antar Drop',
        value: `**${cooldownMin} menit** (\`${cooldownSec} detik\`)`,
        inline: true,
      },
      {
        name: '📍 Saluran Target Drop',
        value: channelsText,
        inline: false,
      }
    )
    .setFooter({ text: 'Pilih channel lewat dropdown atau gunakan tombol di bawah untuk mengatur secara instan' })
    .setTimestamp();

  const channelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('chatdrop_select_channels')
    .setPlaceholder('📍 Pilih 1–5 channel khusus Chat Drop (opsional)...')
    .setChannelTypes(ChannelType.GuildText)
    .setMinValues(1)
    .setMaxValues(5);

  const rowSelect = new ActionRowBuilder().addComponents(channelSelect);

  const rowButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('chatdrop_btn_toggle')
      .setLabel(enabled ? 'Matikan Drop' : 'Aktifkan Drop')
      .setStyle(enabled ? ButtonStyle.Danger : ButtonStyle.Success)
      .setEmoji(enabled ? '⏹️' : '▶️'),
    new ButtonBuilder()
      .setCustomId('chatdrop_btn_timing')
      .setLabel('Atur Interval & Cooldown')
      .setStyle(ButtonStyle.Primary)
      .setEmoji('⚙️'),
    new ButtonBuilder()
      .setCustomId('chatdrop_btn_allchan')
      .setLabel('Semua Channel')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🌐')
      .setDisabled(channels.length === 0),
    new ButtonBuilder()
      .setCustomId('chatdrop_btn_spawn')
      .setLabel('Tes Jatuhkan Peti')
      .setStyle(ButtonStyle.Success)
      .setEmoji('🎁'),
    new ButtonBuilder()
      .setCustomId('chat_drop_lb')
      .setLabel('Top Pemburu')
      .setStyle(ButtonStyle.Secondary)
      .setEmoji('🏆')
  );

  return { embed, components: [rowSelect, rowButtons] };
}

module.exports = {
  buildChatDropDashboard,
};
