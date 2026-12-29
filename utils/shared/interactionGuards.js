const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { getServerConfig } = require('../../config/database.js');
const BotEmbed = require('../embedBuilder.js');

/**
 * Memeriksa apakah member adalah Owner, Administrator, atau memiliki izin spesifik.
 */
function hasGuildPermission(interaction, requiredPerm = PermissionFlagsBits.Administrator) {
  if (!interaction?.guild || !interaction?.member) return false;
  if (interaction.guild.ownerId === interaction.user?.id) return true;
  if (interaction.member.permissions?.has(PermissionFlagsBits.Administrator)) return true;
  return Boolean(requiredPerm && interaction.member.permissions?.has(requiredPerm));
}

/**
 * Guard standar untuk interaksi admin/moderator; langsung membalas ephemeral bila tidak berizin.
 */
async function requireGuildPermission(
  interaction,
  requiredPerm = PermissionFlagsBits.Administrator,
  label = 'Administrator'
) {
  if (hasGuildPermission(interaction, requiredPerm)) return true;
  await interaction.reply({
    content: `Anda membutuhkan izin **${label}** atau **Administrator** untuk melakukan tindakan ini.`,
    flags: MessageFlags.Ephemeral,
  });
  return false;
}

/**
 * Guard standar untuk memeriksa izin akun bot sebelum mengeksekusi operasi Discord API.
 */
async function requireBotPermission(interaction, requiredPerm, label) {
  const me = interaction.guild?.members?.me;
  if (me?.permissions?.has(requiredPerm)) return true;
  await interaction.reply({
    content: `Bot membutuhkan izin **${label}** untuk menjalankan tindakan ini.`,
    flags: MessageFlags.Ephemeral,
  });
  return false;
}

/**
 * Mengirim log moderasi/konfigurasi ke saluran log audit server tanpa memblokir alur utama.
 */
function sendModAuditLog(interaction, title, target, reason, fields = []) {
  try {
    const cfg = getServerConfig(interaction.guildId);
    const logChannelId = cfg.logModChannel || cfg.logChannel;
    if (!logChannelId) return;

    const logChan = interaction.guild?.channels?.cache?.get(logChannelId);
    if (!logChan) return;

    logChan
      .send({
        embeds: [BotEmbed.modLog(title, interaction.user, target, reason, fields, interaction.guild)],
      })
      .catch(() => {});
  } catch (_) {}
}

module.exports = {
  hasGuildPermission,
  requireGuildPermission,
  requireBotPermission,
  sendModAuditLog,
};
