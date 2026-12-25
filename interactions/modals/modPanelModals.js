const { MessageFlags } = require('discord.js');
const { parseDuration, sanitizeReason } = require('../../utils/security/modSecurity.js');
const { LogManager } = require('../../utils/logManager.js');
const moderationCaseManager = require('../../utils/moderationCaseManager.js');
const BotEmbed = require('../../utils/embedBuilder.js');

module.exports = {
  customId: [
    'mod_modal_warn',
    'mod_modal_timeout',
    'mod_modal_kick',
    'mod_modal_ban',
    'mod_modal_clear',
    'mod_modal_slowmode',
    'mod_modal_unban',
  ],

  async execute(interaction) {
    const [baseId, targetId] = interaction.customId.split('|');
    const guild = interaction.guild;
    const channel = interaction.channel;

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // 1. Clear Chat
    if (baseId === 'mod_modal_clear') {
      const amount = parseInt(interaction.fields.getTextInputValue('clear_amount').trim(), 10);
      if (Number.isNaN(amount) || amount < 1 || amount > 100) {
        return interaction.editReply({ embeds: [BotEmbed.error('Jumlah Tidak Valid', 'Masukkan angka antara **1** sampai **100**.')] });
      }
      const deleted = await channel.bulkDelete(amount, true).catch(() => null);
      if (!deleted) {
        return interaction.editReply({ embeds: [BotEmbed.error('Gagal Menghapus', 'Bot tidak memiliki izin Manage Messages atau pesan sudah lebih dari 14 hari.')] });
      }
      return interaction.editReply({
        embeds: [BotEmbed.success('🧹 Chat Dibersihkan', `Berhasil menghapus **${deleted.size} pesan** di ${channel}.`)],
      });
    }

    // 2. Slowmode
    if (baseId === 'mod_modal_slowmode') {
      const sec = parseInt(interaction.fields.getTextInputValue('slowmode_sec').trim(), 10);
      if (Number.isNaN(sec) || sec < 0 || sec > 21600) {
        return interaction.editReply({ embeds: [BotEmbed.error('Durasi Tidak Valid', 'Masukkan angka antara **0** (matikan) sampai **21600** detik (6 jam).')] });
      }
      await channel.setRateLimitPerUser(sec).catch(() => {});
      return interaction.editReply({
        embeds: [
          BotEmbed.success(
            '🐢 Slowmode Diperbarui',
            sec === 0 ? `Slowmode di ${channel} telah **dimatikan**.` : `Slowmode di ${channel} diatur ke **${sec} detik**.`
          ),
        ],
      });
    }

    // 3. Unban ID
    if (baseId === 'mod_modal_unban') {
      const userId = interaction.fields.getTextInputValue('unban_user_id').trim();
      const reason = sanitizeReason(interaction.fields.getTextInputValue('unban_reason') || 'Unban via Panel Moderasi');
      const unbanned = await guild.members.unban(userId, reason).catch(() => null);
      if (!unbanned) {
        return interaction.editReply({ embeds: [BotEmbed.error('Gagal Unban', `User ID \`${userId}\` tidak ditemukan di daftar ban server.`)] });
      }
      return interaction.editReply({
        embeds: [BotEmbed.success('🔓 Unban Berhasil', `**${unbanned.tag}** (\`${unbanned.id}\`) telah dibuka blokirnya.`)],
      });
    }

    // Target member actions
    const target = guild.members.cache.get(targetId) || (await guild.members.fetch(targetId).catch(() => null));
    if (!target) {
      return interaction.editReply({ embeds: [BotEmbed.error('Member Tidak Ditemukan', 'Target sudah meninggalkan server.')] });
    }

    const reason = sanitizeReason(interaction.fields.getTextInputValue('mod_reason') || 'Tidak ada alasan dicantumkan');

    // 4. Warn
    if (baseId === 'mod_modal_warn') {
      await moderationCaseManager.createCase({
        guildId: guild.id,
        action: 'WARN',
        userId: target.id,
        userTag: target.user.tag,
        moderatorId: interaction.user.id,
        moderatorTag: interaction.user.tag,
        reason,
      }).catch(() => {});

      await target.send({
        embeds: [BotEmbed.warning(`⚠️ Peringatan dari ${guild.name}`, `Anda menerima peringatan resmi dari staf.\n**Alasan:** ${reason}`)],
      }).catch(() => {});

      LogManager.logModeration(guild, {
        action: 'WARN',
        moderator: interaction.user,
        target: target.user,
        reason,
        color: '#F59E0B',
      }).catch(() => {});

      return interaction.editReply({
        embeds: [BotEmbed.success('⚠️ Peringatan Diberikan', `${target.user} (\`${target.user.tag}\`) telah diberikan peringatan.\n**Alasan:** ${reason}`)],
      });
    }

    // 5. Timeout
    if (baseId === 'mod_modal_timeout') {
      const rawDur = interaction.fields.getTextInputValue('mod_duration').trim();
      const ms = parseDuration(rawDur);
      if (!ms || ms < 10000 || ms > 28 * 24 * 60 * 60 * 1000) {
        return interaction.editReply({ embeds: [BotEmbed.error('Durasi Tidak Valid', 'Gunakan format seperti `10m`, `1h`, `6h`, `1d` (maks 28 hari).')] });
      }

      const ok = await target.timeout(ms, reason).catch(() => null);
      if (!ok) {
        return interaction.editReply({ embeds: [BotEmbed.error('Gagal Timeout', 'Bot tidak memiliki izin cukup atau role target lebih tinggi.')] });
      }

      await moderationCaseManager.createCase({
        guildId: guild.id,
        action: 'TIMEOUT',
        userId: target.id,
        userTag: target.user.tag,
        moderatorId: interaction.user.id,
        moderatorTag: interaction.user.tag,
        reason: `[${rawDur}] ${reason}`,
      }).catch(() => {});

      LogManager.logModeration(guild, {
        action: `TIMEOUT (${rawDur})`,
        moderator: interaction.user,
        target: target.user,
        reason,
        color: '#F97316',
      }).catch(() => {});

      return interaction.editReply({
        embeds: [BotEmbed.success('⏳ Timeout Diterapkan', `${target.user} diberi timeout selama **${rawDur}**.\n**Alasan:** ${reason}`)],
      });
    }

    // 6. Kick
    if (baseId === 'mod_modal_kick') {
      await target.send({
        embeds: [BotEmbed.error(`👢 Anda Dikeluarkan dari ${guild.name}`, `**Alasan:** ${reason}`)],
      }).catch(() => {});

      const ok = await target.kick(reason).catch(() => null);
      if (!ok) {
        return interaction.editReply({ embeds: [BotEmbed.error('Gagal Kick', 'Bot tidak memiliki izin Kick Members atau role target lebih tinggi.')] });
      }

      await moderationCaseManager.createCase({
        guildId: guild.id,
        action: 'KICK',
        userId: target.id,
        userTag: target.user.tag,
        moderatorId: interaction.user.id,
        moderatorTag: interaction.user.tag,
        reason,
      }).catch(() => {});

      LogManager.logModeration(guild, {
        action: 'KICK',
        moderator: interaction.user,
        target: target.user,
        reason,
        color: '#EA580C',
      }).catch(() => {});

      return interaction.editReply({
        embeds: [BotEmbed.success('👢 Member Dikeluarkan', `**${target.user.tag}** telah di-kick dari server.\n**Alasan:** ${reason}`)],
      });
    }

    // 7. Ban
    if (baseId === 'mod_modal_ban') {
      await target.send({
        embeds: [BotEmbed.error(`🔨 Anda Diblokir dari ${guild.name}`, `**Alasan:** ${reason}`)],
      }).catch(() => {});

      const ok = await target.ban({ reason, deleteMessageSeconds: 86400 }).catch(() => null);
      if (!ok) {
        return interaction.editReply({ embeds: [BotEmbed.error('Gagal Ban', 'Bot tidak memiliki izin Ban Members atau role target lebih tinggi.')] });
      }

      await moderationCaseManager.createCase({
        guildId: guild.id,
        action: 'BAN',
        userId: target.id,
        userTag: target.user.tag,
        moderatorId: interaction.user.id,
        moderatorTag: interaction.user.tag,
        reason,
      }).catch(() => {});

      LogManager.logModeration(guild, {
        action: 'BAN',
        moderator: interaction.user,
        target: target.user,
        reason,
        color: '#DC2626',
      }).catch(() => {});

      return interaction.editReply({
        embeds: [BotEmbed.success('🔨 Member Diblokir (Ban)', `**${target.user.tag}** telah di-ban dari server.\n**Alasan:** ${reason}`)],
      });
    }
  },
};
