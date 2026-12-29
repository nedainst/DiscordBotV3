const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');
const { getGuildDropStats, getChannelDropProgress } = require('./chatDropManager.js');

const MODE_LABELS = {
  all: 'Semua Mode (Acak)',
  fastest: 'Fastest Saja',
  party: 'Party Chest Saja',
  challenge: 'Tantangan (Kunci & Kode)',
};

function buildChatDropDashboard(guildId, guild, notice = null, currentChannelId = null) {
  const cfg = getServerConfig(guildId);
  const enabled = Boolean(cfg.chatDropEnabled);
  const interval = cfg.chatDropInterval || 35;
  const cooldownSec = cfg.chatDropCooldownSec || 600;
  const cooldownMin = Math.max(1, Math.round(cooldownSec / 60));
  const durationSec = cfg.chatDropDurationSec || 60;
  const modeKey = cfg.chatDropMode || 'all';
  const mult = Number(cfg.chatDropMultiplier) || 1;
  const autoClean = cfg.chatDropAutoClean !== false;
  const minUsers = cfg.chatDropMinUsers || 1;
  const channels = Array.isArray(cfg.chatDropChannels) ? cfg.chatDropChannels : [];

  const stats = getGuildDropStats(guildId);
  const progressLine = currentChannelId
    ? (() => {
        const p = getChannelDropProgress(currentChannelId, guildId);
        if (!p.isAllowedChannel) return '\n**Channel Ini:** `Bukan target drop`';
        const cdStr = p.remainingCooldownSec > 0 ? ` • Cooldown \`${p.remainingCooldownSec}d\`` : '';
        return `\n**Progres Channel Ini:** \`${p.count}/${p.interval} pesan\` • Speaker \`${p.speakers}/${p.minUsers}\`${cdStr}`;
      })()
    : '';
  const fastestStr = stats.fastestRecord
    ? `<@${stats.fastestRecord.userId}> (\`${(stats.fastestRecord.ms / 1000).toFixed(2)}d\`)`
    : '`Belum ada`';

  const channelsText =
    channels.length > 0
      ? channels.map((id) => `<#${id}>`).join(', ')
      : '`Semua channel teks aktif` *(kecuali Spam Trap & Saran)*';

  const embed = new EmbedBuilder()
    .setColor(enabled ? '#2B2D31' : '#64748B')
    .setAuthor({
      name: `${guild.name} • Random Chat Drop`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle('Pengaturan Chat Drop')
    .setDescription(
      (notice ? `> ${notice}\n\n` : '') +
      'Event peti harta karun acak (5 Tier Common–Mythic) dengan 4 mode: **Fastest**, **Party 5 Orang**, **Key Lock**, dan **Kode Cepat**. Hadiah langsung terhubung ke Ekonomi & Leveling.'
    )
    .addFields(
      {
        name: 'Status & Pemicu',
        value:
          `**Status:** \`${enabled ? 'Aktif' : 'Nonaktif'}\`\n` +
          `**Interval:** \`${interval} pesan\`  •  **Min. Speaker:** \`${minUsers} orang\`\n` +
          `**Cooldown:** \`${cooldownMin} menit\`  •  **Durasi Klaim:** \`${durationSec} detik\``,
        inline: true,
      },
      {
        name: 'Mode & Hadiah',
        value:
          `**Mode Event:** \`${MODE_LABELS[modeKey] || MODE_LABELS.all}\`\n` +
          `**Multiplier Hadiah:** \`${mult}x Koin & XP\`\n` +
          `**Auto-Hapus Expired:** \`${autoClean ? 'ON' : 'OFF'}\``,
        inline: true,
      },
      {
        name: 'Statistik Server',
        value:
          `**Total Klaim:** \`${stats.totalClaims}\`  •  **Pemburu:** \`${stats.totalHunters}\`  •  **Rekor Tercepat:** ${fastestStr}${progressLine}`,
        inline: false,
      },
      {
        name: 'Saluran Target',
        value: channelsText,
        inline: false,
      }
    )
    .setFooter({ text: 'Gunakan preset cepat (Ramai/Santai) atau atur parameter manual sesuai ritme obrolan server.' });

  const rowSelect = new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder()
      .setCustomId('chatdrop_select_channels')
      .setPlaceholder('Pilih 1–5 channel khusus Chat Drop (opsional)...')
      .setChannelTypes(ChannelType.GuildText)
      .setMinValues(1)
      .setMaxValues(5)
  );

  const rowControls1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('chatdrop_btn_toggle')
      .setLabel(enabled ? 'Matikan' : 'Aktifkan')
      .setStyle(enabled ? ButtonStyle.Danger : ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('chatdrop_btn_cycle_mode')
      .setLabel(`Mode: ${modeKey === 'all' ? 'Semua' : modeKey === 'fastest' ? 'Fastest' : modeKey === 'party' ? 'Party' : 'Tantangan'}`)
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('chatdrop_btn_cycle_mult')
      .setLabel(`Hadiah: ${mult}x`)
      .setStyle(mult > 1 ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('chatdrop_btn_toggle_autoclean')
      .setLabel(`Auto-Clean: ${autoClean ? 'ON' : 'OFF'}`)
      .setStyle(autoClean ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('chatdrop_btn_allchan')
      .setLabel('Semua Channel')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(channels.length === 0)
  );

  const rowControls2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('chatdrop_btn_timing')
      .setLabel('Atur Timing')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('chatdrop_preset|chill')
      .setLabel('Preset Santai')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('chatdrop_preset|active')
      .setLabel('Preset Ramai')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('chatdrop_btn_spawn')
      .setLabel('Tes Jatuhkan Peti')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('chat_drop_lb|claims')
      .setLabel('Top Pemburu')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embed, components: [rowSelect, rowControls1, rowControls2] };
}

module.exports = {
  MODE_LABELS,
  buildChatDropDashboard,
};
