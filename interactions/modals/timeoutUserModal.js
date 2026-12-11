const { MessageFlags, EmbedBuilder } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');
const config = require('../../config.json');

/**
 * Parsing string durasi waktu ke milidetik
 * Contoh: 60s, 5m, 1h, 1d, 1w
 */
function parseDuration(str) {
  if (!str) return null;
  const cleaned = str.trim().toLowerCase();
  const match = cleaned.match(/^(\d+)\s*(s|m|h|d|w)?$/);
  if (!match) return null;

  const value = parseInt(match[1], 10);
  const unit = match[2] || 'm'; // default ke menit jika hanya angka

  switch (unit) {
    case 's': return value * 1000;
    case 'm': return value * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'd': return value * 24 * 60 * 60 * 1000;
    case 'w': return value * 7 * 24 * 60 * 60 * 1000;
    default: return value * 60 * 1000;
  }
}

function formatDuration(ms) {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return `${seconds} Detik`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} Menit`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} Jam`;
  const days = Math.floor(hours / 24);
  return `${days} Hari`;
}

module.exports = {
  customId: 'timeout_user_modal',

  async execute(interaction) {
    try {
      const targetUserId = interaction.customId.split('|')[1];
      const rawDuration = interaction.fields.getTextInputValue('timeout_duration')?.trim();
      const reason = interaction.fields.getTextInputValue('timeout_reason')?.trim() || 'Tidak ada alasan khusus dicantumkan.';

      const durationMs = parseDuration(rawDuration);
      const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000; // Batas Discord API: 28 hari

      if (!durationMs || durationMs < 5000 || durationMs > MAX_TIMEOUT_MS) {
        return interaction.reply({
          embeds: [
            BotEmbed.error(
              'Format Durasi Tidak Valid',
              'Gunakan format angka + satuan waktu:\n• `60s` (60 detik)\n• `5m` (5 menit)\n• `1h` (1 jam)\n• `1d` (1 hari)\n• `1w` (1 minggu)\n*(Maksimal 28 hari)*'
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const member = interaction.guild.members.cache.get(targetUserId) || (await interaction.guild.members.fetch(targetUserId).catch(() => null));
      if (!member) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Target Tidak Ditemukan', 'Member tidak ditemukan di server ini!')],
        });
      }

      if (!member.moderatable) {
        return interaction.editReply({
          embeds: [
            BotEmbed.error(
              'Hierarki Tidak Cukup',
              'Bot tidak memiliki izin hierarki yang cukup untuk melakukan timeout pada member ini!'
            ),
          ],
        });
      }

      // Terapkan Timeout
      await member.timeout(durationMs, `[Context Menu Mod] ${interaction.user.tag}: ${reason}`);

      // Kirim pemberitahuan DM ke member jika memungkinkan
      let dmSent = false;
      try {
        await member.send({
          embeds: [
            BotEmbed.warning(
              'Anda Dikenakan Timeout Sementara',
              `Anda telah di-timeout di server **${interaction.guild.name}**.\n\n**Durasi:** ${formatDuration(durationMs)}\n**Alasan:** ${reason}`
            ),
          ],
        });
        dmSent = true;
      } catch {}

      // Log ke saluran log moderasi via LogManager
      const { LogManager } = require('../../utils/logManager.js');
      await LogManager.logModeration(interaction.guild, {
        action: 'TIMEOUT',
        moderator: interaction.user,
        target: member.user,
        reason,
        fields: [{ name: 'Durasi', value: formatDuration(durationMs), inline: true }],
      });

      await interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Timeout Berhasil Diterapkan',
            `Member **${member.user.tag}** berhasil di-timeout selama **${formatDuration(durationMs)}**.\n\n**Alasan:** ${reason}\n**Notifikasi DM:** ${dmSent ? '✅ Terkirim' : '⚠️ Gagal (DM Tertutup)'}`
          ),
        ],
      });
    } catch (error) {
      console.error('[TIMEOUT MODAL ERROR]', error);
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply({
          content: '❌ Terjadi kesalahan saat menerapkan timeout pada member.',
        });
      } else {
        await interaction.reply({
          content: '❌ Terjadi kesalahan saat menerapkan timeout pada member.',
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  },
};
