const { MessageFlags, EmbedBuilder } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { addWarning, getServerConfig } = require('../../config/database.js');
const config = require('../../config.json');

module.exports = {
  customId: 'warn_user_modal',

  async execute(interaction) {
    try {
      const targetUserId = interaction.customId.split('|')[1];
      const reason = interaction.fields.getTextInputValue('warn_reason')?.trim();

      if (!targetUserId || !reason) {
        return interaction.reply({
          embeds: [BotEmbed.error('Input Tidak Valid', 'Alasan peringatan tidak boleh kosong!')],
          flags: MessageFlags.Ephemeral,
        });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const targetUser = interaction.client.users.cache.get(targetUserId) || (await interaction.client.users.fetch(targetUserId).catch(() => null));
      if (!targetUser) {
        return interaction.editReply({
          embeds: [BotEmbed.error('Target Tidak Ditemukan', 'User tidak ditemukan di Discord!')],
        });
      }

      // Simpan peringatan ke database
      const newWarn = addWarning(interaction.guildId, targetUserId, {
        moderatorId: interaction.user.id,
        moderatorTag: interaction.user.tag,
        reason,
      });

      // Kirim DM ke user jika memungkinkan
      const member = interaction.guild.members.cache.get(targetUserId) || (await interaction.guild.members.fetch(targetUserId).catch(() => null));
      let dmSent = false;
      if (member) {
        try {
          await member.send({
            embeds: [
              BotEmbed.warning(
                'Peringatan Resmi Diterima',
                `Anda menerima peringatan resmi di **${interaction.guild.name}**.\n\n**Alasan:**\n${reason}\n\n**ID Peringatan:** \`${newWarn.id}\``
              ),
            ],
          });
          dmSent = true;
        } catch {}
      }

      // Log ke saluran log moderasi jika dikonfigurasi
      const serverConf = getServerConfig(interaction.guildId);
      const logChannelId = serverConf.logChannel || serverConf.logCategories?.moderation;
      if (logChannelId) {
        const logChannel = interaction.guild.channels.cache.get(logChannelId);
        if (logChannel) {
          const logEmbed = new EmbedBuilder()
            .setColor(config.colors.warning || '#FEE75C')
            .setTitle('⚠️ Log Moderasi: Peringatan (Warn)')
            .addFields(
              { name: 'Target', value: `${targetUser.tag} (${targetUser.id})`, inline: true },
              { name: 'Moderator', value: `${interaction.user.tag}`, inline: true },
              { name: 'Alasan', value: reason, inline: false },
              { name: 'ID Warn', value: `\`${newWarn.id}\``, inline: true }
            )
            .setTimestamp();
          await logChannel.send({ embeds: [logEmbed] }).catch(() => null);
        }
      }

      await interaction.editReply({
        embeds: [
          BotEmbed.success(
            'Peringatan Berhasil Diberikan',
            `Member **${targetUser.tag}** telah resmi diperingatkan.\n\n**Alasan:** ${reason}\n**Notifikasi DM:** ${dmSent ? '✅ Terkirim' : '⚠️ Gagal (DM Tertutup)'}`
          ),
        ],
      });
    } catch (error) {
      console.error('[WARN MODAL ERROR]', error);
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply({
          content: '❌ Terjadi kesalahan saat memproses peringatan member.',
        });
      } else {
        await interaction.reply({
          content: '❌ Terjadi kesalahan saat memproses peringatan member.',
          flags: MessageFlags.Ephemeral,
        });
      }
    }
  },
};
