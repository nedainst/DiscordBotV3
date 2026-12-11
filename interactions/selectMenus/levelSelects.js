const {
  MessageFlags,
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
const { buildLevelDashboard } = require('../../utils/levelDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const config = require('../../config.json');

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
    const currentConfig = getServerConfig(interaction.guildId);

    // 1. Pemilihan Saluran Khusus Pengumuman Level Up
    if (customId === 'level_sel_channel') {
      const selectedChannelId = interaction.values[0];
      if (selectedChannelId) {
        updateServerConfig(interaction.guildId, {
          levelingChannel: selectedChannelId,
          levelingChannelMode: 'channel',
        });
      }

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 2. Menu Navigasi Pengaturan Utama
    if (customId === 'level_setup_menu') {
      const selected = interaction.values[0];

      // A. Ubah Mode Saluran Pengumuman
      if (selected === 'cfg_announce_mode') {
        const modeSelect = new StringSelectMenuBuilder()
          .setCustomId('level_sel_announce_mode')
          .setPlaceholder('Pilih Tujuan Pengiriman Notifikasi Level Up...')
          .addOptions(
            new StringSelectMenuOptionBuilder()
              .setLabel('Saluran Tempat Pesan Dikirim (Current)')
              .setValue('current')
              .setDescription('Paling ramai & responsif, dikirim langsung ke obrolan')
              .setEmoji('💬'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Saluran Pengumuman Khusus')
              .setValue('channel')
              .setDescription('Pesan level up dikumpulkan di channel khusus tertentu')
              .setEmoji('📢'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Pesan Langsung (DM Pribadi)')
              .setValue('dm')
              .setDescription('Notifikasi dikirim langsung ke obrolan pribadi member')
              .setEmoji('📩'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Hening (Tanpa Notifikasi)')
              .setValue('none')
              .setDescription('Level tetap naik di background tanpa pesan apapun')
              .setEmoji('🔕')
          );

        return interaction.update({
          embeds: [
            BotEmbed.info(
              'Pilih Mode Saluran Pengumuman Level Up',
              'Tentukan di mana pesan perayaan kenaikan level akan dipublikasikan.'
            ),
          ],
          components: [new ActionRowBuilder().addComponents(modeSelect)],
        });
      }

      // B. Ubah Mode Tampilan (Kartu Canvas / Embed / Teks)
      if (selected === 'cfg_card_mode') {
        const cardSelect = new StringSelectMenuBuilder()
          .setCustomId('level_sel_card_mode')
          .setPlaceholder('Pilih Format Tampilan Pengumuman Level Up...')
          .addOptions(
            new StringSelectMenuOptionBuilder()
              .setLabel('Kartu Canvas Modern (Gambar Grafis Mewah)')
              .setValue('card')
              .setDescription('Banner gambar visual estetik beranimasi gradien modern')
              .setEmoji('🖼️'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Discord Rich Embed Modern')
              .setValue('embed')
              .setDescription('Pesan embed dengan thumbnail avatar dan warna aksen')
              .setEmoji('🌟'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Pesan Teks Sederhana')
              .setValue('text')
              .setDescription('Hanya satu baris teks bersih tanpa gambar/embed')
              .setEmoji('📝')
          );

        return interaction.update({
          embeds: [
            BotEmbed.info(
              'Pilih Format Tampilan Pesan Naik Level',
              'Pilih apakah pesan level up menggunakan gambar visual Canvas Skia, Rich Embed, atau teks murni.'
            ),
          ],
          components: [new ActionRowBuilder().addComponents(cardSelect)],
        });
      }

      // C. Kelola Hadiah Role (Role Rewards)
      if (selected === 'cfg_rewards') {
        const rewards = currentConfig.levelingRoleRewards || {};
        const entries = Object.entries(rewards);

        const embed = new EmbedBuilder()
          .setColor(config.colors.primary || '#5865F2')
          .setTitle('🎁 Kelola Hadiah Role Otomatis (Level Rewards)')
          .setDescription(
            'Saat member mencapai level tertentu, bot akan otomatis memberikan role ini.\n\n' +
            (entries.length > 0
              ? entries.map(([lvl, rId]) => `• **Level ${lvl}** ➔ <@&${rId}>`).join('\n')
              : '*(Belum ada role reward yang didaftarkan)*')
          );

        const rows = [];
        if (entries.length > 0) {
          const removeSelect = new StringSelectMenuBuilder()
            .setCustomId('level_remove_reward_select')
            .setPlaceholder('Hapus Hadiah Role...')
            .addOptions(
              entries.map(([lvl, rId]) =>
                new StringSelectMenuOptionBuilder()
                  .setLabel(`Hapus Hadiah Level ${lvl}`)
                  .setValue(lvl)
                  .setDescription(`Lepaskan role ID ${rId}`)
                  .setEmoji('🗑️')
              )
            );
          rows.push(new ActionRowBuilder().addComponents(removeSelect));
        }

        const roleAddSelect = new RoleSelectMenuBuilder()
          .setCustomId('level_sel_add_reward_role')
          .setPlaceholder('➕ Pilih Role untuk ditambahkan sebagai Hadiah...')
          .setMinValues(1)
          .setMaxValues(1);
          
        rows.push(new ActionRowBuilder().addComponents(roleAddSelect));

        const btnRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('btn_level_back_dash')
            .setLabel('Kembali ke Dashboard')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('🔙')
        );
        rows.push(btnRow);

        return interaction.update({
          embeds: [embed],
          components: rows,
        });
      }

      // D. Kelola Role Multiplier
      if (selected === 'cfg_multipliers') {
        const multipliers = currentConfig.levelingMultipliers || {};
        const entries = Object.entries(multipliers);

        const embed = new EmbedBuilder()
          .setColor(config.colors.primary || '#5865F2')
          .setTitle('⚡ Kelola Role XP Multipliers (Booster / VIP)')
          .setDescription(
            'Role dengan multiplier akan mendapatkan bonus XP lebih banyak di setiap pesan/voice.\n\n' +
            (entries.length > 0
              ? entries.map(([rId, val]) => `• <@&${rId}> ➔ **${val}x XP**`).join('\n')
              : '*(Belum ada role booster yang diatur)*')
          );

        const rows = [];
        if (entries.length > 0) {
          const removeMultSelect = new StringSelectMenuBuilder()
            .setCustomId('level_remove_mult_select')
            .setPlaceholder('Hapus Role Multiplier...')
            .addOptions(
              entries.map(([rId, val]) =>
                new StringSelectMenuOptionBuilder()
                  .setLabel(`Hapus Role Multiplier (${val}x)`)
                  .setValue(rId)
                  .setDescription(`Role ID: ${rId}`)
                  .setEmoji('🗑️')
              )
            );
          rows.push(new ActionRowBuilder().addComponents(removeMultSelect));
        }

        const roleAddMultSelect = new RoleSelectMenuBuilder()
          .setCustomId('level_sel_add_mult_role')
          .setPlaceholder('➕ Pilih Role untuk ditambahkan sebagai Booster...')
          .setMinValues(1)
          .setMaxValues(1);
          
        rows.push(new ActionRowBuilder().addComponents(roleAddMultSelect));

        const btnRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('btn_level_back_dash')
            .setLabel('Kembali ke Dashboard')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('🔙')
        );
        rows.push(btnRow);

        return interaction.update({
          embeds: [embed],
          components: rows,
        });
      }

      // E. Kelola Pengecualian Saluran & Role
      if (selected === 'cfg_exempt') {
        const embed = new EmbedBuilder()
          .setColor(config.colors.primary || '#5865F2')
          .setTitle('🛡️ Kelola Pengecualian (Exempt Channels & Roles)')
          .setDescription(
            'Saluran atau role yang dipilih tidak akan mendapatkan XP (misal saluran spam bot atau role bot/muted).'
          );

        const chanSelect = new ChannelSelectMenuBuilder()
          .setCustomId('level_exempt_chan_select')
          .setPlaceholder('Pilih Saluran yang Dikecualikan dari XP...')
          .setMinValues(0)
          .setMaxValues(10)
          .addChannelTypes(ChannelType.GuildText);

        const roleSelect = new RoleSelectMenuBuilder()
          .setCustomId('level_exempt_role_select')
          .setPlaceholder('Pilih Role yang Dikecualikan dari XP...')
          .setMinValues(0)
          .setMaxValues(10);

        const btnRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('btn_level_back_dash')
            .setLabel('Kembali ke Dashboard')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('🔙')
        );

        return interaction.update({
          embeds: [embed],
          components: [
            new ActionRowBuilder().addComponents(chanSelect),
            new ActionRowBuilder().addComponents(roleSelect),
            btnRow,
          ],
        });
      }

      // F. Atur Rentang XP & Cooldown (Modal Input)
      if (selected === 'cfg_xp_numbers') {
        const modal = new ModalBuilder()
          .setCustomId('level_xp_modal')
          .setTitle('Pengaturan Angka XP & Cooldown');

        const minInput = new TextInputBuilder()
          .setCustomId('level_min_xp')
          .setLabel('Minimal XP per Pesan (Default: 15)')
          .setStyle(TextInputStyle.Short)
          .setValue(String(currentConfig.levelingMinXp || 15))
          .setMaxLength(3)
          .setRequired(true);

        const maxInput = new TextInputBuilder()
          .setCustomId('level_max_xp')
          .setLabel('Maksimal XP per Pesan (Default: 25)')
          .setStyle(TextInputStyle.Short)
          .setValue(String(currentConfig.levelingMaxXp || 25))
          .setMaxLength(3)
          .setRequired(true);

        const cdInput = new TextInputBuilder()
          .setCustomId('level_cooldown')
          .setLabel('Interval Cooldown Detik (Default: 60)')
          .setStyle(TextInputStyle.Short)
          .setValue(String(currentConfig.levelingCooldownSec || 60))
          .setMaxLength(4)
          .setRequired(true);

        const voiceXpInput = new TextInputBuilder()
          .setCustomId('level_voice_xp')
          .setLabel('XP Voice Chat per Menit (Default: 10)')
          .setStyle(TextInputStyle.Short)
          .setValue(String(currentConfig.levelingVoiceXpPerMin || 10))
          .setMaxLength(3)
          .setRequired(true);

        modal.addComponents(
          new ActionRowBuilder().addComponents(minInput),
          new ActionRowBuilder().addComponents(maxInput),
          new ActionRowBuilder().addComponents(cdInput),
          new ActionRowBuilder().addComponents(voiceXpInput)
        );

        return interaction.showModal(modal);
      }

      // G. Reset Leaderboard Server
      if (selected === 'cfg_reset_leaderboard') {
        const confirmRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('btn_level_reset_confirm')
            .setLabel('Ya, Hapus Bersih Seluruh Data XP Server')
            .setStyle(ButtonStyle.Danger)
            .setEmoji('🗑️'),
          new ButtonBuilder()
            .setCustomId('btn_level_reset_cancel')
            .setLabel('Batalkan')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('❌')
        );

        return interaction.update({
          embeds: [
            BotEmbed.warning(
              'Konfirmasi Reset Seluruh Data Leveling Server',
              `⚠️ **PERINGATAN KERAS:** Anda akan menghapus permanen seluruh data XP dan level semua member di server **${interaction.guild.name}**!\n\n` +
              `Tindakan ini tidak dapat dibatalkan.`
            ),
          ],
          components: [confirmRow],
        });
      }
    }

    // 3. Update Mode Saluran Pengumuman
    if (customId === 'level_sel_announce_mode') {
      const mode = interaction.values[0];
      updateServerConfig(interaction.guildId, { levelingChannelMode: mode });

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 4. Update Mode Format Tampilan
    if (customId === 'level_sel_card_mode') {
      const format = interaction.values[0];
      updateServerConfig(interaction.guildId, { levelingCardMode: format });

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 5. Hapus Role Reward
    if (customId === 'level_remove_reward_select') {
      const targetLevel = interaction.values[0];
      const rewards = { ...(currentConfig.levelingRoleRewards || {}) };
      delete rewards[targetLevel];

      updateServerConfig(interaction.guildId, { levelingRoleRewards: rewards });

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 6. Hapus Role Multiplier
    if (customId === 'level_remove_mult_select') {
      const targetRoleId = interaction.values[0];
      const multipliers = { ...(currentConfig.levelingMultipliers || {}) };
      delete multipliers[targetRoleId];

      updateServerConfig(interaction.guildId, { levelingMultipliers: multipliers });

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 7. Update Saluran Dikecualikan (Exempt Channels)
    if (customId === 'level_exempt_chan_select') {
      const channels = interaction.values;
      updateServerConfig(interaction.guildId, { levelingExemptChannels: channels });

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 8. Update Role Dikecualikan (Exempt Roles)
    if (customId === 'level_exempt_role_select') {
      const roles = interaction.values;
      updateServerConfig(interaction.guildId, { levelingExemptRoles: roles });

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 9. Add Role Reward (Opens Modal)
    if (customId === 'level_sel_add_reward_role') {
      const roleId = interaction.values[0];
      const modal = new ModalBuilder()
        .setCustomId(`level_reward_modal|${roleId}`)
        .setTitle('Tentukan Target Level Hadiah');

      const levelInput = new TextInputBuilder()
        .setCustomId('level_reward_target')
        .setLabel('Target Level (Angka)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: 5, 10, 20')
        .setMaxLength(3)
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(levelInput));
      return interaction.showModal(modal);
    }

    // 10. Add Role Multiplier (Opens Modal)
    if (customId === 'level_sel_add_mult_role') {
      const roleId = interaction.values[0];
      const modal = new ModalBuilder()
        .setCustomId(`level_mult_modal|${roleId}`)
        .setTitle('Tentukan Nilai Multiplier');

      const valInput = new TextInputBuilder()
        .setCustomId('level_mult_val')
        .setLabel('Nilai (Contoh: 1.5 atau 2.0)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('1.5')
        .setMaxLength(4)
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(valInput));
      return interaction.showModal(modal);
    }
  },
};
