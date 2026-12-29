const {
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildLevelDashboard, buildLevelRewardsSubView } = require('../../utils/levelDashboard.js');

module.exports = {
  customId: [
    'level_setup_menu',
    'level_sel_channel',
    'level_sel_announce_mode',
    'level_sel_card_mode',
    'level_remove_reward_select',
    'level_remove_mult_select',
    'level_exempt_chan_select',
    'level_exempt_role_select',
    'level_sel_add_reward_role',
    'level_sel_add_mult_role',
  ],

  async execute(interaction) {
    const customId = interaction.customId;
    const cfg = getServerConfig(interaction.guildId);

    if (customId === 'level_sel_channel') {
      const selectedChannelId = interaction.values[0];
      if (selectedChannelId) {
        updateServerConfig(interaction.guildId, {
          levelingChannel: selectedChannelId,
          levelingChannelMode: 'channel',
        });
      }
      const dash = buildLevelDashboard(interaction.guildId, interaction.guild, 'Saluran pengumuman level-up diperbarui.');
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'level_setup_menu') {
      const selected = interaction.values[0];

      if (selected === 'cfg_announce_mode') {
        const modeSelect = new StringSelectMenuBuilder()
          .setCustomId('level_sel_announce_mode')
          .setPlaceholder('Pilih tujuan pengumuman level-up...')
          .addOptions(
            new StringSelectMenuOptionBuilder()
              .setLabel('Saluran Pesan Dikirim (Current)')
              .setValue('current')
              .setDescription('Dikirim langsung ke saluran tempat member aktif'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Saluran Pengumuman Khusus')
              .setValue('channel')
              .setDescription('Dikumpulkan di satu saluran khusus yang dipilih'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Pesan Langsung (DM)')
              .setValue('dm')
              .setDescription('Dikirim secara pribadi ke DM member'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Hening (Tanpa Notifikasi)')
              .setValue('none')
              .setDescription('Level tetap naik tanpa mengirim pesan pengumuman')
          );

        const embed = new EmbedBuilder()
          .setColor('#2B2D31')
          .setTitle('Mode Saluran Pengumuman Level-Up')
          .setDescription('Pilih tujuan pengiriman notifikasi setiap kali member naik level.');

        return interaction.update({
          embeds: [embed],
          components: [
            new ActionRowBuilder().addComponents(modeSelect),
            new ActionRowBuilder().addComponents(
              new ButtonBuilder().setCustomId('btn_level_back_dash').setLabel('Kembali ke Dashboard').setStyle(ButtonStyle.Secondary)
            ),
          ],
        });
      }

      if (selected === 'cfg_card_mode') {
        const cardSelect = new StringSelectMenuBuilder()
          .setCustomId('level_sel_card_mode')
          .setPlaceholder('Pilih format pesan level-up...')
          .addOptions(
            new StringSelectMenuOptionBuilder()
              .setLabel('Discord Embed Minimalis')
              .setValue('embed')
              .setDescription('Embed ringkas dengan tier, total XP, bonus koin, & role reward'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Teks Ringkas')
              .setValue('text')
              .setDescription('Satu pesan teks singkat tanpa kotak embed')
          );

        const embed = new EmbedBuilder()
          .setColor('#2B2D31')
          .setTitle('Format Pesan Level-Up')
          .setDescription('Pilih gaya pengumuman kenaikan level di server ini.');

        return interaction.update({
          embeds: [embed],
          components: [
            new ActionRowBuilder().addComponents(cardSelect),
            new ActionRowBuilder().addComponents(
              new ButtonBuilder().setCustomId('btn_level_back_dash').setLabel('Kembali ke Dashboard').setStyle(ButtonStyle.Secondary)
            ),
          ],
        });
      }

      if (selected === 'cfg_rewards') {
        const view = buildLevelRewardsSubView(interaction.guildId, interaction.guild);
        return interaction.update({ embeds: [view.embed], components: view.components });
      }

      if (selected === 'cfg_multipliers') {
        const entries = Object.entries(cfg.levelingMultipliers || {});
        const embed = new EmbedBuilder()
          .setColor('#2B2D31')
          .setTitle(`Role XP Multiplier (${entries.length})`)
          .setDescription(
            'Role dengan multiplier mendapat bonus XP lebih tinggi pada aktivitas chat dan ekosistem.\n\n' +
            (entries.length > 0 ? entries.map(([rId, val]) => `<@&${rId}> → \`${val}x XP\``).join('\n') : '*Belum ada role booster diatur.*')
          );

        const rows = [];
        if (entries.length > 0) {
          rows.push(
            new ActionRowBuilder().addComponents(
              new StringSelectMenuBuilder()
                .setCustomId('level_remove_mult_select')
                .setPlaceholder('Pilih role multiplier untuk dihapus...')
                .addOptions(
                  entries.slice(0, 25).map(([rId, val]) =>
                    new StringSelectMenuOptionBuilder()
                      .setLabel(`Hapus Multiplier (${val}x)`)
                      .setValue(rId)
                      .setDescription(`Role ID: ${rId}`)
                  )
                )
            )
          );
        }

        rows.push(
          new ActionRowBuilder().addComponents(
            new RoleSelectMenuBuilder()
              .setCustomId('level_sel_add_mult_role')
              .setPlaceholder('Pilih role untuk ditambahkan multiplier...')
              .setMinValues(1)
              .setMaxValues(1)
          )
        );
        rows.push(
          new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('btn_level_back_dash').setLabel('Kembali ke Dashboard').setStyle(ButtonStyle.Secondary)
          )
        );

        return interaction.update({ embeds: [embed], components: rows });
      }

      if (selected === 'cfg_exempt') {
        const embed = new EmbedBuilder()
          .setColor('#2B2D31')
          .setTitle('Pengecualian XP (Exempt)')
          .setDescription('Saluran atau role yang dipilih tidak akan menerima XP chat (cocok untuk saluran command/spam bot).');

        return interaction.update({
          embeds: [embed],
          components: [
            new ActionRowBuilder().addComponents(
              new ChannelSelectMenuBuilder()
                .setCustomId('level_exempt_chan_select')
                .setPlaceholder('Pilih saluran yang dikecualikan (0–10)...')
                .setMinValues(0)
                .setMaxValues(10)
                .addChannelTypes(ChannelType.GuildText)
            ),
            new ActionRowBuilder().addComponents(
              new RoleSelectMenuBuilder()
                .setCustomId('level_exempt_role_select')
                .setPlaceholder('Pilih role yang dikecualikan (0–10)...')
                .setMinValues(0)
                .setMaxValues(10)
            ),
            new ActionRowBuilder().addComponents(
              new ButtonBuilder().setCustomId('btn_level_back_dash').setLabel('Kembali ke Dashboard').setStyle(ButtonStyle.Secondary)
            ),
          ],
        });
      }

      if (selected === 'cfg_xp_numbers') {
        const modal = new ModalBuilder()
          .setCustomId('level_xp_modal')
          .setTitle('Parameter XP & Bonus Koin');

        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('level_min_xp')
              .setLabel('Minimal XP per Pesan')
              .setStyle(TextInputStyle.Short)
              .setValue(String(cfg.levelingMinXp || 15))
              .setMaxLength(3)
              .setRequired(true)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('level_max_xp')
              .setLabel('Maksimal XP per Pesan')
              .setStyle(TextInputStyle.Short)
              .setValue(String(cfg.levelingMaxXp || 25))
              .setMaxLength(3)
              .setRequired(true)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('level_cooldown')
              .setLabel('Cooldown Anti-Spam (detik)')
              .setStyle(TextInputStyle.Short)
              .setValue(String(cfg.levelingCooldownSec || 60))
              .setMaxLength(4)
              .setRequired(true)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('level_voice_xp')
              .setLabel('XP Voice Chat per Menit')
              .setStyle(TextInputStyle.Short)
              .setValue(String(cfg.levelingVoiceXpPerMin || 10))
              .setMaxLength(3)
              .setRequired(true)
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('level_coin_bonus')
              .setLabel('Basis Bonus Koin Level-Up (0 = mati)')
              .setStyle(TextInputStyle.Short)
              .setValue(String(cfg.levelingCoinBonusBase ?? 100))
              .setMaxLength(4)
              .setRequired(true)
          )
        );

        return interaction.showModal(modal);
      }

      if (selected === 'cfg_reset_leaderboard') {
        const embed = new EmbedBuilder()
          .setColor('#ED4245')
          .setTitle('Konfirmasi Reset Leaderboard')
          .setDescription(
            `Anda akan menghapus permanen seluruh data XP, level, dan pencapaian member di **${interaction.guild.name}**.\nTindakan ini tidak dapat dibatalkan.`
          );

        return interaction.update({
          embeds: [embed],
          components: [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder().setCustomId('btn_level_reset_confirm').setLabel('Ya, Reset Seluruh Data').setStyle(ButtonStyle.Danger),
              new ButtonBuilder().setCustomId('btn_level_reset_cancel').setLabel('Batalkan').setStyle(ButtonStyle.Secondary)
            ),
          ],
        });
      }
    }

    if (customId === 'level_sel_announce_mode') {
      updateServerConfig(interaction.guildId, { levelingChannelMode: interaction.values[0] });
      const dash = buildLevelDashboard(interaction.guildId, interaction.guild, 'Mode pengumuman level-up diperbarui.');
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'level_sel_card_mode') {
      updateServerConfig(interaction.guildId, { levelingCardMode: interaction.values[0] });
      const dash = buildLevelDashboard(interaction.guildId, interaction.guild, 'Format pesan level-up diperbarui.');
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'level_remove_reward_select') {
      const targetLevel = interaction.values[0];
      const rewards = { ...(cfg.levelingRoleRewards || {}) };
      delete rewards[targetLevel];
      updateServerConfig(interaction.guildId, { levelingRoleRewards: rewards });
      const dash = buildLevelDashboard(interaction.guildId, interaction.guild, `Hadiah role Level ${targetLevel} dihapus.`);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'level_remove_mult_select') {
      const targetRoleId = interaction.values[0];
      const multipliers = { ...(cfg.levelingMultipliers || {}) };
      delete multipliers[targetRoleId];
      updateServerConfig(interaction.guildId, { levelingMultipliers: multipliers });
      const dash = buildLevelDashboard(interaction.guildId, interaction.guild, 'Role multiplier dihapus.');
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'level_exempt_chan_select') {
      updateServerConfig(interaction.guildId, { levelingExemptChannels: interaction.values });
      const dash = buildLevelDashboard(interaction.guildId, interaction.guild, 'Daftar saluran dikecualikan diperbarui.');
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'level_exempt_role_select') {
      updateServerConfig(interaction.guildId, { levelingExemptRoles: interaction.values });
      const dash = buildLevelDashboard(interaction.guildId, interaction.guild, 'Daftar role dikecualikan diperbarui.');
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'level_sel_add_reward_role') {
      const roleId = interaction.values[0];
      const modal = new ModalBuilder()
        .setCustomId(`level_reward_modal|${roleId}`)
        .setTitle('Tetapkan Target Level Hadiah');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('level_reward_target')
            .setLabel('Target Level (1 - 250)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Contoh: 5, 10, 20')
            .setMaxLength(3)
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    if (customId === 'level_sel_add_mult_role') {
      const roleId = interaction.values[0];
      const modal = new ModalBuilder()
        .setCustomId(`level_mult_modal|${roleId}`)
        .setTitle('Tetapkan Nilai Multiplier');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('level_mult_val')
            .setLabel('Nilai Multiplier (1.1 - 10.0)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Contoh: 1.5 atau 2.0')
            .setMaxLength(4)
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }
  },
};
