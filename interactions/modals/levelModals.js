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
    const [customId, customRoleId] = interaction.customId.split('|');
    const cfg = getServerConfig(interaction.guildId);

    if (customId === 'level_msg_modal') {
      const newTitle = interaction.fields.getTextInputValue('level_title_input')?.trim() || 'Naik Level • Level {level}';
      const newMsg = interaction.fields.getTextInputValue('level_msg_input')?.trim() || 'Selamat {user}, Anda naik ke **Level {level}** ({tier_name}).';
      const newFooter = interaction.fields.getTextInputValue('level_footer_input')?.trim() || '{guild} • Sistem Leveling';
      let newColor = interaction.fields.getTextInputValue('level_color_input')?.trim() || '#2B2D31';

      if (newColor && !newColor.startsWith('#') && /^[0-9A-Fa-f]{6}$/.test(newColor)) {
        newColor = `#${newColor}`;
      }
      if (!/^#[0-9A-Fa-f]{6}$/.test(newColor)) {
        newColor = '#2B2D31';
      }

      updateServerConfig(interaction.guildId, {
        levelingTitle: newTitle,
        levelingMessage: newMsg,
        levelingFooter: newFooter,
        levelingColor: newColor,
      });

      const dash = buildLevelDashboard(interaction.guildId, interaction.guild, 'Tampilan pesan level-up berhasil diperbarui.');
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'level_reward_modal') {
      const rawLevel = interaction.fields.getTextInputValue('level_reward_target').trim();
      const level = parseInt(rawLevel, 10);
      if (Number.isNaN(level) || level < 1 || level > 250) {
        return interaction.reply({
          embeds: [BotEmbed.error('Input Tidak Valid', 'Target level harus berupa angka antara 1 sampai 250.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      let roleId = customRoleId;
      if (!roleId) {
        try {
          roleId = interaction.fields.getTextInputValue('level_reward_role')?.trim();
        } catch (_) {}
      }

      const role = roleId ? interaction.guild.roles.cache.get(roleId) : null;
      if (!role) {
        return interaction.reply({
          embeds: [BotEmbed.error('Role Tidak Ditemukan', 'Role yang dipilih tidak valid atau sudah dihapus.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const botMember = interaction.guild.members.me;
      if (botMember.roles.highest.position <= role.position) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Hierarki Role Tidak Cukup',
              `Posisi role bot harus berada di atas ${role} di Server Settings → Roles.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const rewards = { ...(cfg.levelingRoleRewards || {}) };
      rewards[String(level)] = role.id;
      updateServerConfig(interaction.guildId, { levelingRoleRewards: rewards });

      const dash = buildLevelDashboard(
        interaction.guildId,
        interaction.guild,
        `Hadiah role ${role} berhasil ditetapkan untuk Level ${level}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'level_xp_modal') {
      const minXp = parseInt(interaction.fields.getTextInputValue('level_min_xp').trim(), 10) || 15;
      const maxXp = parseInt(interaction.fields.getTextInputValue('level_max_xp').trim(), 10) || 25;
      const cdSec = parseInt(interaction.fields.getTextInputValue('level_cooldown').trim(), 10) || 60;
      const voiceXp = parseInt(interaction.fields.getTextInputValue('level_voice_xp').trim(), 10) || 10;

      let coinBase = cfg.levelingCoinBonusBase ?? 100;
      try {
        const rawBonus = parseInt(interaction.fields.getTextInputValue('level_coin_bonus').trim(), 10);
        if (!Number.isNaN(rawBonus)) coinBase = Math.max(0, Math.min(2000, rawBonus));
      } catch (_) {}

      const validMin = Math.max(1, Math.min(100, minXp));
      const validMax = Math.max(validMin, Math.min(200, maxXp));
      const validCd = Math.max(5, Math.min(3600, cdSec));
      const validVoice = Math.max(1, Math.min(100, voiceXp));

      updateServerConfig(interaction.guildId, {
        levelingMinXp: validMin,
        levelingMaxXp: validMax,
        levelingCooldownSec: validCd,
        levelingVoiceXpPerMin: validVoice,
        levelingCoinBonusBase: coinBase,
      });

      const dash = buildLevelDashboard(
        interaction.guildId,
        interaction.guild,
        `Parameter disimpan (${validMin}–${validMax} XP, cooldown ${validCd}d, voice ${validVoice}/mnt, bonus koin ${coinBase}×Lv).`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (customId === 'level_mult_modal') {
      const rawVal = interaction.fields.getTextInputValue('level_mult_val').trim();
      let roleId = customRoleId;
      if (!roleId) {
        try {
          roleId = interaction.fields.getTextInputValue('level_mult_role')?.trim();
        } catch (_) {}
      }

      const role = roleId ? interaction.guild.roles.cache.get(roleId) : null;
      if (!role) {
        return interaction.reply({
          embeds: [BotEmbed.error('Role Tidak Ditemukan', 'Role yang dipilih tidak ditemukan di server.')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const val = parseFloat(rawVal);
      if (Number.isNaN(val) || val < 1.1 || val > 10.0) {
        return interaction.reply({
          embeds: [BotEmbed.error('Multiplier Tidak Valid', 'Masukkan angka antara 1.1 sampai 10.0 (contoh: 1.5 atau 2.0).')],
          flags: MessageFlags.Ephemeral,
        });
      }

      const multipliers = { ...(cfg.levelingMultipliers || {}) };
      multipliers[role.id] = val;
      updateServerConfig(interaction.guildId, { levelingMultipliers: multipliers });

      const dash = buildLevelDashboard(
        interaction.guildId,
        interaction.guild,
        `Multiplier ${val}x XP ditetapkan untuk ${role}.`
      );
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }
  },
};
