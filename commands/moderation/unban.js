const { MessageFlags, SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const BotEmbed = require('../../utils/embedBuilder.js');
const { getServerConfig } = require('../../config/database.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Membatalkan pemblokiran (unban) member berdasarkan ID Pengguna')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption((opt) =>
      opt
        .setName('user_id')
        .setDescription('ID Pengguna Discord yang ingin di-unban (17-20 digit angka)')
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName('alasan')
        .setDescription('Alasan pembatalan ban')
        .setRequired(false)
    ),

  async execute(interaction) {
    const userId = interaction.options.getString('user_id').trim();
    const reason = interaction.options.getString('alasan') || 'Tidak ada alasan yang dicantumkan';

    if (!/^\d{17,20}$/.test(userId)) {
      return interaction.reply({
        embeds: [BotEmbed.error('Format ID Tidak Valid', 'ID pengguna Discord harus berupa 17-20 digit angka!')],
        flags: MessageFlags.Ephemeral,
      });
    }

    try {
      // Periksa apakah pengguna memang ada di daftar ban server
      const banInfo = await interaction.guild.bans.fetch(userId).catch(() => null);
      if (!banInfo) {
        return interaction.reply({
          embeds: [
            BotEmbed.warning(
              'Pengguna Tidak Diblokir',
              `Pengguna dengan ID \`${userId}\` tidak ditemukan di daftar pemblokiran (ban) server ini.`
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const bannedUser = banInfo.user;

      // Eksekusi Unban
      await interaction.guild.members.unban(userId, `${reason} | Moderator: ${interaction.user.tag}`);

      await interaction.reply({
        embeds: [
          BotEmbed.success(
            'Pemblokiran Dibatalkan (Unban)',
            `**Target:** ${bannedUser.tag} (\`${bannedUser.id}\`)\n` +
            `**Moderator:** ${interaction.user}\n` +
            `**Alasan:** ${reason}`
          ),
        ],
      });

      // Kirim Log Moderasi Terpadu
      const { LogManager } = require('../../utils/logManager.js');
      await LogManager.logModeration(interaction.guild, {
        action: 'UNBAN',
        moderator: interaction.user,
        target: bannedUser,
        reason,
        fields: [{ name: 'Alasan Ban Sebelumnya', value: banInfo.reason || 'Tidak tercatat', inline: false }],
      });
    } catch (err) {
      console.error('[UNBAN ERROR]', err);
      return interaction.reply({
        embeds: [
          BotEmbed.error(
            'Gagal Melakukan Unban',
            `Terjadi kesalahan saat membatalkan ban: ${err.message}`
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
