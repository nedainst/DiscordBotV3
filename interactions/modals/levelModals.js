const { MessageFlags } = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildLevelDashboard } = require('../../utils/levelDashboard.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: [
    'level_msg_modal',
    'level_reward_modal',
    'level_xp_modal',
    'level_mult_modal',
  ],

  async execute(interaction) {
    const parts = interaction.customId.split('|');
    const customId = parts[0];
    const targetRoleId = parts[1];
    const currentConfig = getServerConfig(interaction.guildId);

    // 1. Modal Kustomisasi Pesan & Embed Level Up
    if (customId === 'level_msg_modal') {
      const newTitle = interaction.fields.getTextInputValue('level_title_input')?.trim() || '🎉 LEVEL UP! {tier_emoji} Level {level}';
      const newMsg = interaction.fields.getTextInputValue('level_msg_input')?.trim() || 'Selamat {user}! Kamu berhasil naik ke **Level {level}**! 🎉';
      const newFooter = interaction.fields.getTextInputValue('level_footer_input')?.trim() || '{guild} • Tingkatkan terus aktivitasmu!';
      let newColor = interaction.fields.getTextInputValue('level_color_input')?.trim() || '#10B981';

      if (newColor && !newColor.startsWith('#') && /^[0-9A-Fa-f]{6}$/.test(newColor)) {
        newColor = `#${newColor}`;
      }

      updateServerConfig(interaction.guildId, {
        levelingTitle: newTitle,
        levelingMessage: newMsg,
        levelingFooter: newFooter,
        levelingColor: newColor,
      });

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 2. Modal Tambah Role Reward
    if (customId === 'level_reward_modal') {
      const rawLevel = interaction.fields.getTextInputValue('level_reward_target').trim();
      const level = parseInt(rawLevel, 10);
      if (isNaN(level) || level < 1 || level > 250) {
        return interaction.reply({
          embeds: [BotEmbed.error('Input Tidak Valid', 'Target level harus berupa angka antara 1 sampai 250!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const role = interaction.guild.roles.cache.get(targetRoleId);
      if (!role) {
        return interaction.reply({
          embeds: [BotEmbed.error('Role Tidak Ditemukan', `Role tidak ditemukan di server ini.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const botMember = interaction.guild.members.me;
      if (botMember.roles.highest.position <= role.position) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Hierarki Role Tidak Cukup',
              `Posisi role bot tidak cukup tinggi untuk memberikan role ${role} ke member. Geser role bot di atas role tersebut di Server Settings -> Roles!`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const rewards = { ...(currentConfig.levelingRoleRewards || {}) };
      rewards[String(level)] = role.id;

      updateServerConfig(interaction.guildId, { levelingRoleRewards: rewards });

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 3. Modal Atur Angka XP & Cooldown
    if (customId === 'level_xp_modal') {
      const minXp = parseInt(interaction.fields.getTextInputValue('level_min_xp').trim(), 10) || 15;
      const maxXp = parseInt(interaction.fields.getTextInputValue('level_max_xp').trim(), 10) || 25;
      const cdSec = parseInt(interaction.fields.getTextInputValue('level_cooldown').trim(), 10) || 60;
      const voiceXp = parseInt(interaction.fields.getTextInputValue('level_voice_xp').trim(), 10) || 10;

      const validMin = Math.max(1, Math.min(100, minXp));
      const validMax = Math.max(validMin, Math.min(200, maxXp));
      const validCd = Math.max(5, Math.min(3600, cdSec));
      const validVoice = Math.max(1, Math.min(100, voiceXp));

      updateServerConfig(interaction.guildId, {
        levelingMinXp: validMin,
        levelingMaxXp: validMax,
        levelingCooldownSec: validCd,
        levelingVoiceXpPerMin: validVoice,
      });

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }

    // 4. Modal Tambah Role Multiplier
    if (customId === 'level_mult_modal') {
      const rawVal = interaction.fields.getTextInputValue('level_mult_val').trim();

      const role = interaction.guild.roles.cache.get(targetRoleId);
      if (!role) {
        return interaction.reply({
          embeds: [BotEmbed.error('Role Tidak Ditemukan', `Role tidak ditemukan di server ini.`)],
          flags: MessageFlags.Ephemeral,
        });
      }

      const val = parseFloat(rawVal);
      if (isNaN(val) || val < 1.1 || val > 10.0) {
        return interaction.reply({
          embeds: [BotEmbed.error('Multiplier Tidak Valid', 'Multiplier harus berupa angka desimal antara 1.1x sampai 10.0x (Contoh: 1.5 atau 2.0).')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const multipliers = { ...(currentConfig.levelingMultipliers || {}) };
      multipliers[role.id] = val;

      updateServerConfig(interaction.guildId, { levelingMultipliers: multipliers });

      const dashboard = buildLevelDashboard(interaction.guildId, interaction.guild);
      return interaction.update({
        embeds: [dashboard.embed],
        components: dashboard.components,
      });
    }
  },
};
