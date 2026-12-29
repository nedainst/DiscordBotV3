const {
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildLevelDashboard, buildLevelRewardsSubView } = require('../../utils/levelDashboard.js');
const { sendLevelUpAnnouncement, resetGuild } = require('../../utils/levelManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: [
    'btn_level_toggle',
    'btn_level_voice_toggle',
    'btn_level_eco_xp_toggle',
    'btn_level_coin_bonus_toggle',
    'btn_level_stack_toggle',
    'btn_level_double_xp',
    'btn_level_msg_modal',
    'btn_level_add_reward',
    'btn_level_add_mult',
    'btn_level_back_dash',
    'btn_level_test',
    'btn_level_reset_confirm',
    'btn_level_reset_cancel',
  ],

  async execute(interaction) {
    const customId = interaction.customId;
    const cfg = getServerConfig(interaction.guildId);

    if (customId === 'btn_level_toggle') {
      const next = !Boolean(cfg.levelingEnabled);
      updateServerConfig(interaction.guildId, { levelingEnabled: next });
      const dash = buildLevelDashboard(interaction.guildId, interaction.guild, `Sistem Leveling diubah menjadi ${next ? 'Aktif' : 'Nonaktif'}.`);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'btn_level_voice_toggle') {
      const next = !(cfg.levelingVoiceEnabled !== false);
      updateServerConfig(interaction.guildId, { levelingVoiceEnabled: next });
      const dash = buildLevelDashboard(interaction.guildId, interaction.guild, `Voice XP diubah menjadi ${next ? 'ON' : 'OFF'}.`);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'btn_level_eco_xp_toggle') {
      const next = !(cfg.levelingEcosystemXpEnabled !== false);
      updateServerConfig(interaction.guildId, { levelingEcosystemXpEnabled: next });
      const dash = buildLevelDashboard(
        interaction.guildId,
        interaction.guild,
        `Ekosistem XP (Games/Fun/Quest/Drop/Ekonomi) diubah menjadi ${next ? 'ON' : 'OFF'}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'btn_level_coin_bonus_toggle') {
      const next = !(cfg.levelingCoinBonusEnabled !== false);
      updateServerConfig(interaction.guildId, { levelingCoinBonusEnabled: next });
      const dash = buildLevelDashboard(
        interaction.guildId,
        interaction.guild,
        `Bonus Koin otomatis saat naik level diubah menjadi ${next ? 'ON' : 'OFF'}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'btn_level_stack_toggle') {
      const next = !(cfg.levelingStackRoles !== false);
      updateServerConfig(interaction.guildId, { levelingStackRoles: next });
      const dash = buildLevelDashboard(
        interaction.guildId,
        interaction.guild,
        `Mode Hadiah Role diubah menjadi ${next ? 'Stack (Tumpuk)' : 'Replace (Ganti Role Lama)'}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'btn_level_double_xp') {
      const isDouble = (parseFloat(cfg.levelingGlobalMultiplier) || 1) >= 2;
      updateServerConfig(interaction.guildId, { levelingGlobalMultiplier: isDouble ? 1 : 2 });
      const dash = buildLevelDashboard(
        interaction.guildId,
        interaction.guild,
        isDouble ? 'Event 2x XP dimatikan (kembali ke 1x).' : 'Event 2x XP Global diaktifkan untuk seluruh ekosistem.'
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'btn_level_msg_modal') {
      const modal = new ModalBuilder()
        .setCustomId('level_msg_modal')
        .setTitle('Kustomisasi Pesan Level-Up');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('level_title_input')
            .setLabel('Judul Embed Level-Up')
            .setStyle(TextInputStyle.Short)
            .setValue((cfg.levelingTitle || 'Naik Level • Level {level}').slice(0, 100))
            .setPlaceholder('Variabel: {user}, {level}, {tier_name}, {guild}')
            .setMaxLength(100)
            .setRequired(false)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('level_msg_input')
            .setLabel('Pesan / Deskripsi Level-Up')
            .setStyle(TextInputStyle.Paragraph)
            .setValue((cfg.levelingMessage || 'Selamat {user}, Anda naik ke **Level {level}** ({tier_name}).').slice(0, 500))
            .setPlaceholder('Variabel: {user}, {username}, {level}, {xp}, {tier_name}, {role}')
            .setMaxLength(500)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('level_footer_input')
            .setLabel('Footer Embed')
            .setStyle(TextInputStyle.Short)
            .setValue((cfg.levelingFooter || '{guild} • Sistem Leveling').slice(0, 100))
            .setMaxLength(100)
            .setRequired(false)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('level_color_input')
            .setLabel('Warna Hex (contoh: #2B2D31)')
            .setStyle(TextInputStyle.Short)
            .setValue(cfg.levelingColor || '#2B2D31')
            .setMaxLength(7)
            .setRequired(false)
        )
      );
      return interaction.showModal(modal);
    }

    // Perbaikan bug: langsung buka sub-view RoleSelectMenu in-place agar tidak perlu mengetik Role ID manual
    if (customId === 'btn_level_add_reward') {
      const view = buildLevelRewardsSubView(interaction.guildId, interaction.guild);
      return interaction.update({ embeds: [view.embed], components: view.components });
    }

    if (customId === 'btn_level_add_mult') {
      const modal = new ModalBuilder()
        .setCustomId('level_mult_modal')
        .setTitle('Tambah Role Multiplier');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('level_mult_role')
            .setLabel('ID Role Discord')
            .setStyle(TextInputStyle.Short)
            .setMaxLength(22)
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('level_mult_val')
            .setLabel('Nilai Multiplier (contoh: 1.5 atau 2.0)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('1.5')
            .setMaxLength(4)
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    if (customId === 'btn_level_back_dash' || customId === 'btn_level_reset_cancel') {
      const dash = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'btn_level_test') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const bonusPreview = cfg.levelingCoinBonusEnabled !== false ? (cfg.levelingCoinBonusBase || 100) * 5 : 0;
        await sendLevelUpAnnouncement(
          { channel: interaction.channel },
          interaction.member,
          5,
          1250,
          null,
          cfg,
          bonusPreview
        );
        return interaction.editReply({
          embeds: [
            BotEmbed.success(
              'Uji Coba Terkirim',
              `Simulasi pengumuman naik level dikirim menggunakan mode \`${cfg.levelingChannelMode || 'current'}\` (${cfg.levelingCardMode === 'text' ? 'Teks' : 'Embed'}).`
            ),
          ],
        });
      } catch (err) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Gagal Mengirim Uji Coba', err.message)],
        });
      }
    }

    if (customId === 'btn_level_reset_confirm') {
      await interaction.deferUpdate();
      resetGuild(interaction.guildId);
      const dash = buildLevelDashboard(
        interaction.guildId,
        interaction.guild,
        'Seluruh data XP dan level member di server berhasil direset.'
      );
      return interaction.editReply({ embeds: [dash.embed], components: dash.components });
    }
  },
};
