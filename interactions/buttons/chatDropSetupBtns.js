const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const { getServerConfig, updateServerConfig } = require('../../config/database.js');
const { buildChatDropDashboard, MODE_LABELS } = require('../../utils/chatDropDashboard.js');
const { spawnChatDrop } = require('../../utils/chatDropManager.js');

const MODE_ORDER = ['all', 'fastest', 'party', 'challenge'];
const MULT_ORDER = [1, 1.5, 2];

module.exports = {
  customId: [
    'chatdrop_btn_toggle',
    'chatdrop_btn_cycle_mode',
    'chatdrop_btn_cycle_mult',
    'chatdrop_btn_toggle_autoclean',
    'chatdrop_btn_timing',
    'chatdrop_btn_allchan',
    'chatdrop_btn_spawn',
    'chatdrop_preset',
  ],

  async execute(interaction) {
    const [baseId, param] = interaction.customId.split('|');
    const guildId = interaction.guildId;
    const cfg = getServerConfig(guildId);

    if (baseId === 'chatdrop_btn_toggle') {
      const next = !cfg.chatDropEnabled;
      updateServerConfig(guildId, { chatDropEnabled: next });
      const dash = buildChatDropDashboard(guildId, interaction.guild, `Chat Drop diubah menjadi ${next ? 'Aktif' : 'Nonaktif'}.`);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'chatdrop_btn_cycle_mode') {
      const curIdx = MODE_ORDER.indexOf(cfg.chatDropMode || 'all');
      const nextMode = MODE_ORDER[(curIdx + 1) % MODE_ORDER.length];
      updateServerConfig(guildId, { chatDropMode: nextMode });
      const dash = buildChatDropDashboard(guildId, interaction.guild, `Mode event diubah ke: ${MODE_LABELS[nextMode]}.`);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'chatdrop_btn_cycle_mult') {
      const curIdx = MULT_ORDER.indexOf(Number(cfg.chatDropMultiplier) || 1);
      const nextMult = MULT_ORDER[(curIdx + 1) % MULT_ORDER.length];
      updateServerConfig(guildId, { chatDropMultiplier: nextMult });
      const dash = buildChatDropDashboard(guildId, interaction.guild, `Multiplier hadiah diubah menjadi ${nextMult}x Koin & XP.`);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'chatdrop_btn_toggle_autoclean') {
      const next = cfg.chatDropAutoClean === false;
      updateServerConfig(guildId, { chatDropAutoClean: next });
      const dash = buildChatDropDashboard(guildId, interaction.guild, `Auto-hapus peti kedaluwarsa diubah menjadi ${next ? 'ON' : 'OFF'}.`);
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'chatdrop_btn_allchan') {
      updateServerConfig(guildId, { chatDropChannels: [] });
      const dash = buildChatDropDashboard(guildId, interaction.guild, 'Target saluran direset ke semua channel teks aktif.');
      return interaction.update({ embeds: [dash.embed], components: dash.components });
    }

    if (baseId === 'chatdrop_preset') {
      if (param === 'chill') {
        updateServerConfig(guildId, {
          chatDropEnabled: true,
          chatDropInterval: 20,
          chatDropCooldownSec: 180,
          chatDropDurationSec: 60,
          chatDropMinUsers: 1,
        });
        const dash = buildChatDropDashboard(guildId, interaction.guild, 'Preset Santai diterapkan (20 pesan, cooldown 3 menit, min 1 speaker).', interaction.channelId);
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      }

      if (param === 'active') {
        updateServerConfig(guildId, {
          chatDropEnabled: true,
          chatDropInterval: 50,
          chatDropCooldownSec: 600,
          chatDropDurationSec: 45,
          chatDropMinUsers: 2,
        });
        const dash = buildChatDropDashboard(guildId, interaction.guild, 'Preset Server Ramai diterapkan (50 pesan, cooldown 10 menit, min 2 speaker).', interaction.channelId);
        return interaction.update({ embeds: [dash.embed], components: dash.components });
      }
    }

    if (baseId === 'chatdrop_btn_timing') {
      const modal = new ModalBuilder()
        .setCustomId('chatdrop_modal_timing')
        .setTitle('Atur Timing & Pemicu Chat Drop');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('cd_interval')
            .setLabel('Interval Pesan Sebelum Drop (5 - 500)')
            .setStyle(TextInputStyle.Short)
            .setValue(String(cfg.chatDropInterval || 35))
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('cd_cooldown_min')
            .setLabel('Cooldown Antar Drop (1 - 120 menit)')
            .setStyle(TextInputStyle.Short)
            .setValue(String(Math.max(1, Math.round((cfg.chatDropCooldownSec || 600) / 60))))
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('cd_duration_sec')
            .setLabel('Durasi Klaim Peti (15 - 300 detik)')
            .setStyle(TextInputStyle.Short)
            .setValue(String(cfg.chatDropDurationSec || 60))
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('cd_min_users')
            .setLabel('Minimal Speaker Aktif (1 - 10 orang)')
            .setStyle(TextInputStyle.Short)
            .setValue(String(cfg.chatDropMinUsers || 1))
            .setRequired(true)
        )
      );

      return interaction.showModal(modal);
    }

    if (baseId === 'chatdrop_btn_spawn') {
      await interaction.deferUpdate().catch(() => {});

      const targetChannel =
        interaction.channel ||
        interaction.guild.channels.cache.get(interaction.channelId) ||
        (await interaction.guild.channels.fetch(interaction.channelId).catch(() => null));

      const result = await spawnChatDrop(targetChannel, guildId, null, null, { isManualTest: true });
      const notice =
        result && !result.error
          ? `Peti uji coba berhasil dijatuhkan di <#${targetChannel.id}>.`
          : `Gagal menjatuhkan peti di <#${interaction.channelId}>: ${result?.error || 'Pastikan bot memiliki izin Send Messages & Embed Links.'}`;

      const dash = buildChatDropDashboard(guildId, interaction.guild, notice, interaction.channelId);
      return interaction.editReply({ embeds: [dash.embed], components: dash.components }).catch(() => {});
    }
  },
};
