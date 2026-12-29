const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  RoleSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { getServerConfig } = require('../config/database.js');

const CHANNEL_MODE_LABELS = {
  current: 'Saluran Pesan Dikirim (Current)',
  channel: 'Saluran Pengumuman Khusus',
  dm: 'Pesan Langsung (DM)',
  none: 'Hening (Tanpa Notifikasi)',
};

const CARD_MODE_LABELS = {
  embed: 'Discord Embed Minimalis',
  text: 'Teks Ringkas',
};

/**
 * Helper sub-view Role Rewards (dipakai bersama oleh levelBtns & levelSelects)
 */
function buildLevelRewardsSubView(guildId, guild) {
  const cfg = getServerConfig(guildId);
  const rewards = cfg.levelingRoleRewards || {};
  const entries = Object.entries(rewards).sort(([a], [b]) => parseInt(a, 10) - parseInt(b, 10));

  const embed = new EmbedBuilder()
    .setColor('#2B2D31')
    .setAuthor({ name: `${guild.name} • Leveling`, iconURL: guild.iconURL({ dynamic: true }) || undefined })
    .setTitle(`Hadiah Role Otomatis (${entries.length})`)
    .setDescription(
      `Mode Role: \`${cfg.levelingStackRoles !== false ? 'Tumpuk (Stack)' : 'Ganti Role Lama (Replace)'}\`\n\n` +
      (entries.length > 0
        ? entries.map(([lvl, rId]) => `**Level ${lvl}** → <@&${rId}>`).join('\n')
        : '*Belum ada hadiah role yang didaftarkan.*')
    )
    .setFooter({ text: 'Pilih role di menu bawah untuk menetapkan level hadiahnya.' });

  const rows = [];
  if (entries.length > 0) {
    rows.push(
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('level_remove_reward_select')
          .setPlaceholder('Pilih hadiah role yang ingin dihapus...')
          .addOptions(
            entries.slice(0, 25).map(([lvl, rId]) =>
              new StringSelectMenuOptionBuilder()
                .setLabel(`Hapus Hadiah Level ${lvl}`)
                .setValue(lvl)
                .setDescription(`Role ID: ${rId}`)
            )
          )
      )
    );
  }

  rows.push(
    new ActionRowBuilder().addComponents(
      new RoleSelectMenuBuilder()
        .setCustomId('level_sel_add_reward_role')
        .setPlaceholder('Pilih role untuk ditambahkan sebagai hadiah level...')
        .setMinValues(1)
        .setMaxValues(1)
    )
  );

  rows.push(
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('btn_level_stack_toggle')
        .setLabel(`Mode: ${cfg.levelingStackRoles !== false ? 'Stack' : 'Replace'}`)
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('btn_level_back_dash')
        .setLabel('Kembali ke Dashboard')
        .setStyle(ButtonStyle.Secondary)
    )
  );

  return { embed, components: rows };
}

/**
 * Dashboard Pengaturan Sistem Leveling Terpadu (Minimalis, 4 Row)
 */
function buildLevelDashboard(guildId, guild, notice = null) {
  const cfg = getServerConfig(guildId);

  const isEnabled = Boolean(cfg.levelingEnabled);
  const voiceEnabled = cfg.levelingVoiceEnabled !== false;
  const ecoXpEnabled = cfg.levelingEcosystemXpEnabled !== false;
  const coinBonusEnabled = cfg.levelingCoinBonusEnabled !== false;
  const coinBonusBase = Math.max(0, Number(cfg.levelingCoinBonusBase) || 100);
  const globalMult = parseFloat(cfg.levelingGlobalMultiplier) || 1;
  const isDoubleXp = globalMult >= 2;
  const stackRoles = cfg.levelingStackRoles !== false;

  const chanMode = cfg.levelingChannelMode || 'current';
  const cardMode = cfg.levelingCardMode === 'text' ? 'text' : 'embed';
  const targetChannelStr = cfg.levelingChannel ? `<#${cfg.levelingChannel}>` : '`Belum dipilih`';

  const rewardEntries = Object.entries(cfg.levelingRoleRewards || {}).sort(
    ([a], [b]) => parseInt(a, 10) - parseInt(b, 10)
  );
  const rewardsStr =
    rewardEntries.length > 0
      ? rewardEntries
          .slice(0, 6)
          .map(([lvl, rId]) => `Lv.${lvl} → <@&${rId}>`)
          .join('\n') + (rewardEntries.length > 6 ? `\n*+${rewardEntries.length - 6} lainnya*` : '')
      : '*Belum diatur*';

  const multEntries = Object.entries(cfg.levelingMultipliers || {});
  const multStr =
    multEntries.length > 0
      ? multEntries.slice(0, 5).map(([rId, val]) => `<@&${rId}> (\`${val}x\`)`).join('\n')
      : '*Belum diatur*';

  const exemptChans = (cfg.levelingExemptChannels || []).map((id) => `<#${id}>`);
  const exemptRoles = (cfg.levelingExemptRoles || []).map((id) => `<@&${id}>`);

  const embed = new EmbedBuilder()
    .setColor(isEnabled ? '#2B2D31' : '#64748B')
    .setAuthor({
      name: `${guild.name} • Sistem Leveling Terpadu`,
      iconURL: guild.iconURL({ dynamic: true }) || undefined,
    })
    .setTitle('Pengaturan Leveling & Ekosistem XP')
    .setDescription(
      (notice ? `> ${notice}\n\n` : '') +
      'Kelola perolehan XP lintas modul (Chat, Voice, Arcade, Fun, Quest, Chat Drop, Ekonomi), bonus koin level-up, dan hadiah role otomatis.'
    )
    .addFields(
      {
        name: 'Status & Pengumuman',
        value:
          `**Status:** \`${isEnabled ? 'Aktif' : 'Nonaktif'}\`\n` +
          `**Tujuan:** \`${CHANNEL_MODE_LABELS[chanMode] || CHANNEL_MODE_LABELS.current}\`\n` +
          `**Saluran:** ${targetChannelStr}  •  **Format:** \`${CARD_MODE_LABELS[cardMode]}\``,
        inline: true,
      },
      {
        name: 'Ekosistem XP & Ekonomi',
        value:
          `**Chat:** \`${cfg.levelingMinXp || 15}–${cfg.levelingMaxXp || 25} XP\` / \`${cfg.levelingCooldownSec || 60}d\`\n` +
          `**Voice:** \`${voiceEnabled ? `${cfg.levelingVoiceXpPerMin || 10} XP/mnt` : 'OFF'}\`  •  **Event:** \`${globalMult}x XP\`\n` +
          `**Ekosistem XP:** \`${ecoXpEnabled ? 'ON' : 'OFF'}\`  •  **Bonus Koin:** \`${coinBonusEnabled ? `${coinBonusBase}×Lv` : 'OFF'}\``,
        inline: true,
      },
      {
        name: `Hadiah Role (${rewardEntries.length} • ${stackRoles ? 'Stack' : 'Replace'})`,
        value: rewardsStr,
        inline: true,
      },
      {
        name: `Role Multiplier (${multEntries.length})`,
        value: multStr,
        inline: true,
      },
      {
        name: 'Pengecualian (Exempt)',
        value:
          `**Saluran:** ${exemptChans.length > 0 ? exemptChans.join(', ') : '`Semua aktif`'}  •  ` +
          `**Role:** ${exemptRoles.length > 0 ? exemptRoles.join(', ') : '`Semua aktif`'}`,
        inline: false,
      }
    )
    .setFooter({ text: 'Gunakan menu konfigurasi atau tombol cepat di bawah untuk mengatur sistem.' });

  const menuSelect = new StringSelectMenuBuilder()
    .setCustomId('level_setup_menu')
    .setPlaceholder('Pilih pengaturan detail leveling...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('Mode Saluran Pengumuman')
        .setValue('cfg_announce_mode')
        .setDescription('Pilih tujuan pesan naik level (Current, Khusus, DM, Hening)'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Format Pesan Level-Up')
        .setValue('cfg_card_mode')
        .setDescription('Pilih tampilan Discord Embed Minimalis atau Teks Ringkas'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Kelola Hadiah Role (Rewards)')
        .setValue('cfg_rewards')
        .setDescription('Tambah atau hapus role otomatis saat mencapai level tertentu'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Kelola Role Multiplier (XP Boost)')
        .setValue('cfg_multipliers')
        .setDescription('Atur bonus 1.5x / 2.0x XP untuk role Booster atau VIP'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Kelola Pengecualian (Exempt)')
        .setValue('cfg_exempt')
        .setDescription('Kecualikan saluran atau role tertentu dari perolehan XP'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Parameter XP, Cooldown & Bonus Koin')
        .setValue('cfg_xp_numbers')
        .setDescription('Atur XP chat, voice, cooldown, dan besaran bonus koin level-up'),
      new StringSelectMenuOptionBuilder()
        .setLabel('Reset Leaderboard Server')
        .setValue('cfg_reset_leaderboard')
        .setDescription('Hapus seluruh data XP & level server (dengan konfirmasi)')
    );

  const channelSelect = new ChannelSelectMenuBuilder()
    .setCustomId('level_sel_channel')
    .setPlaceholder('Pilih saluran khusus pengumuman naik level...')
    .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement);

  const btnRow1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('btn_level_toggle')
      .setLabel(isEnabled ? 'Matikan' : 'Aktifkan')
      .setStyle(isEnabled ? ButtonStyle.Danger : ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('btn_level_voice_toggle')
      .setLabel(`Voice XP: ${voiceEnabled ? 'ON' : 'OFF'}`)
      .setStyle(voiceEnabled ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('btn_level_eco_xp_toggle')
      .setLabel(`Ekosistem XP: ${ecoXpEnabled ? 'ON' : 'OFF'}`)
      .setStyle(ecoXpEnabled ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('btn_level_coin_bonus_toggle')
      .setLabel(`Bonus Koin: ${coinBonusEnabled ? 'ON' : 'OFF'}`)
      .setStyle(coinBonusEnabled ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('btn_level_double_xp')
      .setLabel(isDoubleXp ? '2x XP: ON' : 'Event 2x XP')
      .setStyle(isDoubleXp ? ButtonStyle.Success : ButtonStyle.Secondary)
  );

  const btnRow2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('btn_level_stack_toggle')
      .setLabel(`Role: ${stackRoles ? 'Stack' : 'Replace'}`)
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('btn_level_msg_modal')
      .setLabel('Edit Pesan Level-Up')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('btn_level_add_reward')
      .setLabel('Kelola Hadiah Role')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('btn_level_test')
      .setLabel('Uji Coba')
      .setStyle(ButtonStyle.Success)
  );

  return {
    embed,
    components: [
      new ActionRowBuilder().addComponents(menuSelect),
      new ActionRowBuilder().addComponents(channelSelect),
      btnRow1,
      btnRow2,
    ],
  };
}

module.exports = {
  buildLevelDashboard,
  buildLevelRewardsSubView,
  CHANNEL_MODE_LABELS,
  CARD_MODE_LABELS,
};
