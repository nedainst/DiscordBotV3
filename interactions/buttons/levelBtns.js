const {
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');
const { updateServerConfig, getServerConfig } = require('../../config/database.js');
const { buildLevelDashboard } = require('../../utils/levelDashboard.js');
const {
  sendLevelUpAnnouncement,
  resetGuild,
} = require('../../utils/levelManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: [
    'btn_level_toggle',
    'btn_level_voice_toggle',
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

    // 1. Toggle Sistem Leveling On/Off
    if (customId === 'btn_level_toggle') {
      const currentConfig = getServerConfig(interaction.guildId);
      const newStatus = !Boolean(currentConfig.levelingEnabled);

      updateServerConfig(interaction.guildId, { levelingEnabled: newStatus });
      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);

      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 2. Toggle Voice XP On/Off
    if (customId === 'btn_level_voice_toggle') {
      const currentConfig = getServerConfig(interaction.guildId);
      const newStatus = !(currentConfig.levelingVoiceEnabled !== false);

      updateServerConfig(interaction.guildId, { levelingVoiceEnabled: newStatus });
      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);

      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 2b. Toggle Event 2x XP Global On/Off
    if (customId === 'btn_level_double_xp') {
      const currentConfig = getServerConfig(interaction.guildId);
      const isCurrentlyDouble = (parseFloat(currentConfig.levelingGlobalMultiplier) || 1) >= 2;
      updateServerConfig(interaction.guildId, {
        levelingGlobalMultiplier: isCurrentlyDouble ? 1 : 2,
      });
      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 3. Modal Kustomisasi Pesan & Embed Level Up
    if (customId === 'btn_level_msg_modal') {
      const currentConfig = getServerConfig(interaction.guildId);
      const modal = new ModalBuilder()
        .setCustomId('level_msg_modal')
        .setTitle('Kustomisasi Embed & Pesan Level');

      const titleInput = new TextInputBuilder()
        .setCustomId('level_title_input')
        .setLabel('Judul Embed Level Up')
        .setStyle(TextInputStyle.Short)
        .setValue(currentConfig.levelingTitle || '🎉 LEVEL UP! {tier_emoji} Level {level}')
        .setPlaceholder('Variabel: {user}, {level}, {tier_emoji}, {tier_name}, {guild}')
        .setMaxLength(100)
        .setRequired(false);

      const msgInput = new TextInputBuilder()
        .setCustomId('level_msg_input')
        .setLabel('Pesan / Deskripsi Level Up')
        .setStyle(TextInputStyle.Paragraph)
        .setValue(
          currentConfig.levelingMessage ||
            'Selamat {user}! Kamu berhasil naik ke **Level {level}**! 🎉'
        )
        .setPlaceholder('Variabel: {user}, {username}, {level}, {xp}, {role}, {server}')
        .setMaxLength(500)
        .setRequired(true);

      const footerInput = new TextInputBuilder()
        .setCustomId('level_footer_input')
        .setLabel('Footer Embed Level Up')
        .setStyle(TextInputStyle.Short)
        .setValue(currentConfig.levelingFooter || '{guild} • Tingkatkan terus aktivitasmu!')
        .setPlaceholder('Contoh: {guild} • Leveling System')
        .setMaxLength(100)
        .setRequired(false);

      const colorInput = new TextInputBuilder()
        .setCustomId('level_color_input')
        .setLabel('Warna Aksen Embed (Hex Code)')
        .setStyle(TextInputStyle.Short)
        .setValue(currentConfig.levelingColor || '#10B981')
        .setPlaceholder('#10B981 (kosongkan untuk warna rank tier)')
        .setMaxLength(7)
        .setRequired(false);

      modal.addComponents(
        new ActionRowBuilder().addComponents(titleInput),
        new ActionRowBuilder().addComponents(msgInput),
        new ActionRowBuilder().addComponents(footerInput),
        new ActionRowBuilder().addComponents(colorInput)
      );
      return interaction.showModal(modal);
    }

    // 4. Modal Tambah Role Reward
    if (customId === 'btn_level_add_reward') {
      const modal = new ModalBuilder()
        .setCustomId('level_reward_modal')
        .setTitle('Tambah Hadiah Role (Level Reward)');

      const levelInput = new TextInputBuilder()
        .setCustomId('level_reward_target')
        .setLabel('Target Level (Angka)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: 5, 10, 20')
        .setMaxLength(3)
        .setRequired(true);

      const roleInput = new TextInputBuilder()
        .setCustomId('level_reward_role')
        .setLabel('ID Role Discord Hadiah')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Masukkan ID role (Contoh: 123456789012345678)')
        .setMaxLength(22)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(levelInput),
        new ActionRowBuilder().addComponents(roleInput)
      );
      return interaction.showModal(modal);
    }

    // 4b. Modal Tambah Role Multiplier
    if (customId === 'btn_level_add_mult') {
      const modal = new ModalBuilder()
        .setCustomId('level_mult_modal')
        .setTitle('Tambah Role Booster Multiplier');

      const roleInput = new TextInputBuilder()
        .setCustomId('level_mult_role')
        .setLabel('ID Role Discord')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Contoh: 123456789012345678')
        .setMaxLength(22)
        .setRequired(true);

      const valInput = new TextInputBuilder()
        .setCustomId('level_mult_val')
        .setLabel('Nilai Multiplier (Contoh: 1.5 atau 2.0)')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('1.5')
        .setMaxLength(4)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(roleInput),
        new ActionRowBuilder().addComponents(valInput)
      );
      return interaction.showModal(modal);
    }

    // 4c. Kembali ke Dashboard Utama
    if (customId === 'btn_level_back_dash') {
      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 5. Uji Coba Simulasi Level Up
    if (customId === 'btn_level_test') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const currentConfig = getServerConfig(interaction.guildId);
      const testMember = interaction.member;

      try {
        await sendLevelUpAnnouncement(
          { channel: interaction.channel },
          testMember,
          5,
          1250,
          null,
          currentConfig
        );

        return interaction.editReply({
          embeds: [
            BotEmbed.success(
              'Simulasi Uji Coba Berhasil Dikirim!',
              `Pesan simulasi pengumuman level up telah berhasil dikirimkan sesuai mode **${currentConfig.levelingChannelMode || 'current'}**.`
            ),
          ],
        });
      } catch (err) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Gagal Mengirim Simulasi',
              `Terjadi kendala saat mengirimkan pesan uji coba: ${err.message}`
            ),
          ],
        });
      }
    }

    // 6. Konfirmasi Reset Seluruh Data Leveling Server
    if (customId === 'btn_level_reset_confirm') {
      await interaction.deferUpdate();

      resetGuild(interaction.guildId);

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);

      await interaction.editReply({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });

      return interaction.followUp({
        embeds: [
          BotEmbed.success(
            'Reset Berhasil Dilakukan',
            'Seluruh data perolehan XP dan level member di server ini telah berhasil dihapus bersih.'
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    // 7. Batalkan Reset
    if (customId === 'btn_level_reset_cancel') {
      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }
  },
};
